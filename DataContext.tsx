import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode, useCallback } from 'react';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export interface MerchantProfile {
  userId: string;
  businessName: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  category: string;
  requireDeposit: boolean;
  depositAmount: number;
  avatarColor: string;
}

export interface Service {
  id: string;
  merchantId: string;
  name: string;
  description: string;
  duration: number;
  price: number;
  isActive: boolean;
}

export interface Booking {
  id: string;
  customerId: string;
  customerName: string;
  merchantId: string;
  serviceId: string;
  serviceName: string;
  merchantName: string;
  date: string;
  timeSlot: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  notes: string;
  price: number;
  requireDeposit: boolean;
  depositAmount: number;
  notificationId?: string;
  createdAt: string;
}

interface DataContextValue {
  merchants: MerchantProfile[];
  services: Service[];
  bookings: Booking[];
  getMerchantProfile: (userId: string) => MerchantProfile | undefined;
  getMerchantServices: (merchantId: string) => Service[];
  saveMerchantProfile: (profile: MerchantProfile) => Promise<void>;
  addService: (service: Service) => Promise<void>;
  updateService: (service: Service) => Promise<void>;
  deleteService: (serviceId: string) => Promise<void>;
  createBooking: (booking: Booking) => Promise<void>;
  updateBookingStatus: (bookingId: string, status: Booking['status']) => Promise<void>;
  getCustomerBookings: (customerId: string) => Booking[];
  getMerchantBookings: (merchantId: string) => Booking[];
  refreshData: () => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

const MERCHANTS_KEY = 'showup_merchants';
const SERVICES_KEY = 'showup_services';
const BOOKINGS_KEY = 'showup_bookings';

const AVATAR_COLORS = ['#FF5C35', '#4A90E2', '#7B68EE', '#00C17C', '#F5A623', '#E91E8C', '#00BCD4'];

export function DataProvider({ children }: { children: ReactNode }) {
  const [merchants, setMerchants] = useState<MerchantProfile[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);

  useEffect(() => {
    loadAll();
    setupNotifications();
  }, []);

  async function setupNotifications() {
    if (Platform.OS === 'web') return;
    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') return;
    } catch (e) {
      console.error('Notification setup error:', e);
    }
  }

  async function loadAll() {
    try {
      const [m, s, b] = await Promise.all([
        AsyncStorage.getItem(MERCHANTS_KEY),
        AsyncStorage.getItem(SERVICES_KEY),
        AsyncStorage.getItem(BOOKINGS_KEY),
      ]);
      if (m) setMerchants(JSON.parse(m));
      if (s) setServices(JSON.parse(s));
      if (b) setBookings(JSON.parse(b));
    } catch (e) {
      console.error('Error loading data:', e);
    }
  }

  const refreshData = useCallback(async () => {
    await loadAll();
  }, []);

  function getMerchantProfile(userId: string) {
    return merchants.find(m => m.userId === userId);
  }

  function getMerchantServices(merchantId: string) {
    return services.filter(s => s.merchantId === merchantId && s.isActive);
  }

  async function saveMerchantProfile(profile: MerchantProfile) {
    const existing = merchants.find(m => m.userId === profile.userId);
    let updated: MerchantProfile[];
    if (existing) {
      updated = merchants.map(m => m.userId === profile.userId ? profile : m);
    } else {
      const color = AVATAR_COLORS[merchants.length % AVATAR_COLORS.length];
      updated = [...merchants, { ...profile, avatarColor: color }];
    }
    setMerchants(updated);
    await AsyncStorage.setItem(MERCHANTS_KEY, JSON.stringify(updated));
  }

  async function addService(service: Service) {
    const updated = [...services, service];
    setServices(updated);
    await AsyncStorage.setItem(SERVICES_KEY, JSON.stringify(updated));
  }

  async function updateService(service: Service) {
    const updated = services.map(s => s.id === service.id ? service : s);
    setServices(updated);
    await AsyncStorage.setItem(SERVICES_KEY, JSON.stringify(updated));
  }

  async function deleteService(serviceId: string) {
    const updated = services.filter(s => s.id !== serviceId);
    setServices(updated);
    await AsyncStorage.setItem(SERVICES_KEY, JSON.stringify(updated));
  }

  async function scheduleReminder(booking: Booking) {
    if (Platform.OS === 'web') return undefined;
    try {
      const bookingDateTime = new Date(`${booking.date}T${booking.timeSlot.split(' ')[0]}:00`);
      const reminderTime = new Date(bookingDateTime.getTime() - 2 * 60 * 60 * 1000);
      if (reminderTime <= new Date()) return undefined;
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Upcoming Appointment',
          body: `Your ${booking.serviceName} with ${booking.merchantName} is in 2 hours`,
          data: { bookingId: booking.id },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminderTime },
      });
      return id;
    } catch (e) {
      console.error('Schedule notification error:', e);
      return undefined;
    }
  }

  async function createBooking(booking: Booking) {
    const notificationId = await scheduleReminder(booking);
    const withNotif = notificationId ? { ...booking, notificationId } : booking;
    const updated = [...bookings, withNotif];
    setBookings(updated);
    await AsyncStorage.setItem(BOOKINGS_KEY, JSON.stringify(updated));
  }

  async function updateBookingStatus(bookingId: string, status: Booking['status']) {
    const booking = bookings.find(b => b.id === bookingId);
    if (booking?.notificationId && (status === 'cancelled')) {
      try {
        if (Platform.OS !== 'web') {
          await Notifications.cancelScheduledNotificationAsync(booking.notificationId);
        }
      } catch (e) {}
    }
    const updated = bookings.map(b => b.id === bookingId ? { ...b, status } : b);
    setBookings(updated);
    await AsyncStorage.setItem(BOOKINGS_KEY, JSON.stringify(updated));
  }

  function getCustomerBookings(customerId: string) {
    return bookings
      .filter(b => b.customerId === customerId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  function getMerchantBookings(merchantId: string) {
    return bookings
      .filter(b => b.merchantId === merchantId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  const value = useMemo(() => ({
    merchants,
    services,
    bookings,
    getMerchantProfile,
    getMerchantServices,
    saveMerchantProfile,
    addService,
    updateService,
    deleteService,
    createBooking,
    updateBookingStatus,
    getCustomerBookings,
    getMerchantBookings,
    refreshData,
  }), [merchants, services, bookings]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
