import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'customer' | 'merchant';
  createdAt: string;
  isSubscribed?: boolean;
}

// Internal record stored in AsyncStorage — never exposed through the User interface
interface UserRecord extends User {
  passwordHash: string;
  salt: string;
}

interface Session {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: number;
  refreshTokenExpiresAt: number;
  userId: string;
}

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, role: 'customer' | 'merchant') => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<Pick<User, 'name' | 'email' | 'role' | 'isSubscribed'>>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const USERS_KEY = 'showup_users';
const SESSION_KEY = 'showup_session';

const ACCESS_TOKEN_TTL = 15 * 60 * 1000;          // 15 minutes
const REFRESH_TOKEN_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days

// ─── Input validation ────────────────────────────────────────────────────────

// RFC 5322-inspired pattern: no leading/trailing/consecutive dots in local part,
// and requires at least one dot in the domain.
const EMAIL_REGEX = /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

function validateEmail(email: string): void {
  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Please enter a valid email address');
  }
}

function validatePassword(password: string): void {
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters');
  }
  if (!/[A-Z]/.test(password)) {
    throw new Error('Password must contain at least one uppercase letter');
  }
  if (!/[a-z]/.test(password)) {
    throw new Error('Password must contain at least one lowercase letter');
  }
  if (!/[0-9]/.test(password)) {
    throw new Error('Password must contain at least one number');
  }
}

// ─── Crypto helpers (Web Crypto API — available in Hermes / RN 0.71+) ────────

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateRandomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/** PBKDF2-SHA256, 100 000 iterations — suitable for password storage */
async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100_000, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(derived));
}

function generateSalt(): string {
  return generateRandomHex(16); // 128-bit salt
}

function generateToken(): string {
  return generateRandomHex(32); // 256-bit token
}

// ─── Session helpers ─────────────────────────────────────────────────────────

function createSession(userId: string): Session {
  const now = Date.now();
  return {
    accessToken: generateToken(),
    refreshToken: generateToken(),
    accessTokenExpiresAt: now + ACCESS_TOKEN_TTL,
    refreshTokenExpiresAt: now + REFRESH_TOKEN_TTL,
    userId,
  };
}

function isAccessTokenValid(session: Session): boolean {
  return Date.now() < session.accessTokenExpiresAt;
}

function isRefreshTokenValid(session: Session): boolean {
  return Date.now() < session.refreshTokenExpiresAt;
}

// ─── AsyncStorage helpers ────────────────────────────────────────────────────

async function getUserRecords(): Promise<UserRecord[]> {
  const stored = await AsyncStorage.getItem(USERS_KEY);
  return stored ? JSON.parse(stored) : [];
}

async function saveUserRecords(records: UserRecord[]): Promise<void> {
  await AsyncStorage.setItem(USERS_KEY, JSON.stringify(records));
}

function toPublicUser(record: UserRecord): User {
  const { passwordHash: _ph, salt: _s, ...publicUser } = record;
  return publicUser;
}

// ─── Provider ────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    restoreSession();
  }, []);

  async function restoreSession() {
    try {
      const stored = await AsyncStorage.getItem(SESSION_KEY);
      if (!stored) return;

      const session: Session = JSON.parse(stored);

      if (isAccessTokenValid(session)) {
        await loadUserFromSession(session);
      } else if (isRefreshTokenValid(session)) {
        await refreshSession(session);
      } else {
        // Both tokens expired — clear session and force re-login
        await AsyncStorage.removeItem(SESSION_KEY);
      }
    } catch (e) {
      console.error('Session restore error:', e);
      await AsyncStorage.removeItem(SESSION_KEY);
    } finally {
      setIsLoading(false);
    }
  }

  async function loadUserFromSession(session: Session) {
    const records = await getUserRecords();
    const record = records.find(r => r.id === session.userId);
    if (record) {
      setUser(toPublicUser(record));
    } else {
      await AsyncStorage.removeItem(SESSION_KEY);
    }
  }

  async function refreshSession(oldSession: Session) {
    const records = await getUserRecords();
    const record = records.find(r => r.id === oldSession.userId);
    if (!record) {
      await AsyncStorage.removeItem(SESSION_KEY);
      return;
    }
    // Rotate the refresh token on each use; preserve the original expiry
    const newSession: Session = {
      accessToken: generateToken(),
      refreshToken: generateToken(),
      accessTokenExpiresAt: Date.now() + ACCESS_TOKEN_TTL,
      refreshTokenExpiresAt: oldSession.refreshTokenExpiresAt,
      userId: record.id,
    };
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
    setUser(toPublicUser(record));
  }

  async function login(email: string, password: string) {
    validateEmail(email.trim());
    if (!password) throw new Error('Password is required');

    const records = await getUserRecords();
    const record = records.find(r => r.email.toLowerCase() === email.trim().toLowerCase());

    // Always compute the hash (using a fresh dummy salt when user not found) to
    // prevent timing-based user enumeration.
    const candidateHash = await hashPassword(password, record ? record.salt : generateSalt());

    if (!record || record.passwordHash !== candidateHash) {
      throw new Error('Invalid email or password');
    }

    const session = createSession(record.id);
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
    setUser(toPublicUser(record));
  }

  async function register(name: string, email: string, password: string, role: 'customer' | 'merchant') {
    validateEmail(email.trim());
    validatePassword(password);

    const records = await getUserRecords();
    if (records.find(r => r.email.toLowerCase() === email.trim().toLowerCase())) {
      throw new Error('An account with this email already exists');
    }

    const salt = generateSalt();
    const newRecord: UserRecord = {
      id: generateRandomHex(16),
      email: email.trim(),
      name: name.trim(),
      role,
      createdAt: new Date().toISOString(),
      isSubscribed: role === 'customer',
      passwordHash: await hashPassword(password, salt),
      salt,
    };

    await saveUserRecords([...records, newRecord]);

    const session = createSession(newRecord.id);
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
    setUser(toPublicUser(newRecord));
  }

  async function logout() {
    await AsyncStorage.removeItem(SESSION_KEY);
    setUser(null);
  }

  async function updateUser(updates: Partial<Pick<User, 'name' | 'email' | 'role' | 'isSubscribed'>>) {
    if (!user) return;
    const records = await getUserRecords();
    const record = records.find(r => r.id === user.id);
    if (!record) return;

    // Validate and check uniqueness if email is being updated
    if (updates.email !== undefined) {
      const newEmail = updates.email.trim();
      validateEmail(newEmail);
      if (records.find(r => r.id !== user.id && r.email.toLowerCase() === newEmail.toLowerCase())) {
        throw new Error('An account with this email already exists');
      }
      updates = { ...updates, email: newEmail };
    }

    // Only allow whitelisted fields; security-sensitive fields are never touched
    const { name, email, role, isSubscribed } = updates;
    const updatedRecord: UserRecord = {
      ...record,
      ...(name !== undefined && { name: name.trim() }),
      ...(email !== undefined && { email }),
      ...(role !== undefined && { role }),
      ...(isSubscribed !== undefined && { isSubscribed }),
    };
    const newRecords = records.map(r => r.id === user.id ? updatedRecord : r);
    await saveUserRecords(newRecords);
    setUser(toPublicUser(updatedRecord));
  }

  const value = useMemo(() => ({
    user,
    isLoading,
    login,
    register,
    logout,
    updateUser,
  }), [user, isLoading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
