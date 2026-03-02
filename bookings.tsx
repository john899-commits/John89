import React, { useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, Pressable, Platform
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors } from '@/constants/colors';
import { useData, Booking } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';

const TABS = ['Upcoming', 'Past'];

function statusColor(status: Booking['status']) {
  switch (status) {
    case 'confirmed': return Colors.success;
    case 'pending': return Colors.warning;
    case 'cancelled': return Colors.error;
    case 'completed': return Colors.textTertiary;
    default: return Colors.textTertiary;
  }
}

function statusLabel(status: Booking['status']) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export default function CustomerBookingsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { getCustomerBookings } = useData();
  const [activeTab, setActiveTab] = useState(0);

  if (!user) return null;

  const allBookings = getCustomerBookings(user.id);
  const now = new Date();

  const upcoming = allBookings.filter(b => {
    const d = new Date(b.date);
    return d >= now && b.status !== 'cancelled' && b.status !== 'completed';
  });
  const past = allBookings.filter(b => {
    const d = new Date(b.date);
    return d < now || b.status === 'cancelled' || b.status === 'completed';
  });

  const data = activeTab === 0 ? upcoming : past;
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Bookings</Text>
      </View>

      <View style={styles.tabBar}>
        {TABS.map((tab, i) => (
          <Pressable key={tab} style={[styles.tab, activeTab === i && styles.tabActive]} onPress={() => setActiveTab(i)}>
            <Text style={[styles.tabText, activeTab === i && styles.tabTextActive]}>{tab}</Text>
            <View style={[styles.tabBadge, activeTab === i && styles.tabBadgeActive]}>
              <Text style={[styles.tabBadgeText, activeTab === i && styles.tabBadgeTextActive]}>
                {i === 0 ? upcoming.length : past.length}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={data}
        keyExtractor={b => b.id}
        renderItem={({ item }) => <BookingCard booking={item} />}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        ListEmptyComponent={
          <View style={styles.empty}>
            <Feather name="calendar" size={48} color={Colors.textTertiary} />
            <Text style={styles.emptyTitle}>{activeTab === 0 ? 'No upcoming bookings' : 'No past bookings'}</Text>
            <Text style={styles.emptyText}>
              {activeTab === 0 ? 'Discover merchants and book a service' : 'Your completed bookings will appear here'}
            </Text>
          </View>
        }
      />
    </View>
  );
}

function BookingCard({ booking }: { booking: Booking }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardLeft}>
        <View style={[styles.statusDot, { backgroundColor: statusColor(booking.status) }]} />
      </View>
      <View style={styles.cardContent}>
        <View style={styles.cardHeader}>
          <Text style={styles.serviceName} numberOfLines={1}>{booking.serviceName}</Text>
          <View style={[styles.statusBadge, { backgroundColor: statusColor(booking.status) + '1A' }]}>
            <Text style={[styles.statusBadgeText, { color: statusColor(booking.status) }]}>
              {statusLabel(booking.status)}
            </Text>
          </View>
        </View>
        <Text style={styles.merchantName}>{booking.merchantName}</Text>
        <View style={styles.cardMeta}>
          <Feather name="calendar" size={13} color={Colors.textTertiary} />
          <Text style={styles.metaText}>{formatDate(booking.date)}</Text>
          <Feather name="clock" size={13} color={Colors.textTertiary} />
          <Text style={styles.metaText}>{booking.timeSlot}</Text>
        </View>
        <View style={styles.cardFooter}>
          <Text style={styles.price}>{booking.price} CZK</Text>
          {booking.requireDeposit && (
            <View style={styles.depositBadge}>
              <Feather name="shield" size={11} color={Colors.accent} />
              <Text style={styles.depositText}>Deposit: {booking.depositAmount} CZK</Text>
            </View>
          )}
        </View>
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
    paddingBottom: 20,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: 'Poppins_700Bold',
    color: Colors.textPrimary,
  },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 24,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 8,
  },
  tabActive: {
    backgroundColor: Colors.white,
  },
  tabText: {
    fontSize: 14,
    fontFamily: 'Poppins_500Medium',
    color: Colors.textSecondary,
  },
  tabTextActive: {
    color: Colors.textPrimary,
    fontFamily: 'Poppins_600SemiBold',
  },
  tabBadge: {
    backgroundColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  tabBadgeActive: {
    backgroundColor: Colors.accent,
  },
  tabBadgeText: {
    fontSize: 11,
    fontFamily: 'Poppins_600SemiBold',
    color: Colors.textTertiary,
  },
  tabBadgeTextActive: {
    color: Colors.white,
  },
  list: {
    paddingHorizontal: 24,
    paddingBottom: 100,
    gap: 12,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    gap: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  cardLeft: {
    paddingTop: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  cardContent: {
    flex: 1,
    gap: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  serviceName: {
    fontSize: 15,
    fontFamily: 'Poppins_600SemiBold',
    color: Colors.textPrimary,
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 11,
    fontFamily: 'Poppins_600SemiBold',
  },
  merchantName: {
    fontSize: 13,
    fontFamily: 'Poppins_500Medium',
    color: Colors.textSecondary,
  },
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  metaText: {
    fontSize: 12,
    fontFamily: 'Poppins_400Regular',
    color: Colors.textTertiary,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  price: {
    fontSize: 16,
    fontFamily: 'Poppins_700Bold',
    color: Colors.textPrimary,
  },
  depositBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.accentLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  depositText: {
    fontSize: 11,
    fontFamily: 'Poppins_500Medium',
    color: Colors.accent,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: 'Poppins_600SemiBold',
    color: Colors.textPrimary,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: 'Poppins_400Regular',
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
});
