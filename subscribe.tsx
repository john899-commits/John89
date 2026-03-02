import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Alert, Platform } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { getApiUrl } from '@/lib/query-client';

const PERKS = [
  'Unlimited service listings',
  'Accept bookings 24/7',
  'Customer management tools',
  'Deposit collection option',
  'Booking reminder system',
  'Business profile & showcase',
];

function apiUrl(path: string) {
  return new URL(path, getApiUrl()).toString();
}

export default function SubscribeScreen() {
  const insets = useSafeAreaInsets();
  const { user, updateUser } = useAuth();
  const [loading, setLoading] = useState(false);

  async function pollSubscriptionStatus(userId: string, maxAttempts = 6): Promise<boolean> {
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise(r => setTimeout(r, 2000));
      try {
        const res = await fetch(apiUrl(`/api/stripe/subscription-status/${userId}`));
        const data = await res.json();
        if (data.active) return true;
      } catch (_) {}
    }
    return false;
  }

  async function handleSubscribe() {
    if (!user) return;
    setLoading(true);

    try {
      const priceRes = await fetch(apiUrl('/api/stripe/price'));
      if (!priceRes.ok) {
        throw new Error('Could not load subscription price. Please try again.');
      }
      const priceData = await priceRes.json();
      const priceId = priceData.id;

      const checkoutRes = await fetch(apiUrl('/api/stripe/create-checkout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, email: user.email, priceId }),
      });

      if (!checkoutRes.ok) {
        const err = await checkoutRes.json();
        throw new Error(err.error || 'Failed to create checkout session.');
      }

      const { url } = await checkoutRes.json();

      setLoading(false);

      await WebBrowser.openBrowserAsync(url, {
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
        showTitle: false,
      });

      setLoading(true);

      const success = await pollSubscriptionStatus(user.id);

      if (success) {
        await updateUser({ isSubscribed: true });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.dismissAll();
      } else {
        Alert.alert(
          'Payment Processing',
          'Your payment may still be processing. If you completed payment, please wait a moment and try logging in again.',
          [{ text: 'OK' }]
        );
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom + 32 }]}>
      <View style={styles.header}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>MERCHANT PLAN</Text>
        </View>
      </View>

      <View style={styles.content}>
        <LinearGradient
          colors={[Colors.accent, '#FF8A6A']}
          style={styles.priceCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <Feather name="briefcase" size={32} color="#fff" />
          <Text style={styles.price}>159 CZK</Text>
          <Text style={styles.pricePeriod}>per month</Text>
        </LinearGradient>

        <View style={styles.perks}>
          {PERKS.map((perk, i) => (
            <View key={i} style={styles.perkRow}>
              <View style={styles.perkCheck}>
                <Feather name="check" size={14} color={Colors.success} />
              </View>
              <Text style={styles.perkText}>{perk}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.footer}>
        <Pressable
          style={({ pressed }) => [styles.subscribeBtn, loading && styles.disabled, pressed && styles.pressed]}
          onPress={handleSubscribe}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Feather name="credit-card" size={18} color="#fff" />
              <Text style={styles.subscribeBtnText}>Subscribe — 159 CZK/month</Text>
            </>
          )}
        </Pressable>
        <Text style={styles.disclaimer}>Cancel anytime. Secure payment via Stripe.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    alignItems: 'center',
  },
  badge: {
    backgroundColor: Colors.accentLight,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: 'Poppins_700Bold',
    color: Colors.accent,
    letterSpacing: 1.5,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
  },
  priceCard: {
    borderRadius: 24,
    paddingVertical: 40,
    alignItems: 'center',
    gap: 8,
    marginBottom: 32,
  },
  price: {
    fontSize: 52,
    fontFamily: 'Poppins_700Bold',
    color: '#FFFFFF',
    lineHeight: 60,
  },
  pricePeriod: {
    fontSize: 16,
    fontFamily: 'Poppins_400Regular',
    color: 'rgba(255,255,255,0.8)',
  },
  perks: {
    gap: 16,
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  perkCheck: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: Colors.successLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  perkText: {
    fontSize: 15,
    fontFamily: 'Poppins_400Regular',
    color: Colors.textPrimary,
  },
  footer: {
    paddingHorizontal: 24,
    gap: 12,
  },
  subscribeBtn: {
    backgroundColor: Colors.accent,
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  subscribeBtnText: {
    fontSize: 16,
    fontFamily: 'Poppins_600SemiBold',
    color: '#FFFFFF',
  },
  disclaimer: {
    fontSize: 12,
    fontFamily: 'Poppins_400Regular',
    color: Colors.textTertiary,
    textAlign: 'center',
  },
  disabled: { opacity: 0.7 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
});
