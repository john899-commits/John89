import React, { useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, Pressable, TextInput, Platform
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors } from '@/constants/colors';
import { useData, MerchantProfile } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';

const CATEGORIES = ['All', 'Beauty', 'Health', 'Fitness', 'Wellness', 'Other'];

export default function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const { merchants, services } = useData();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const filtered = useMemo(() => {
    return merchants.filter(m => {
      const matchSearch = !search || m.businessName.toLowerCase().includes(search.toLowerCase()) || m.description.toLowerCase().includes(search.toLowerCase());
      const matchCat = selectedCategory === 'All' || m.category === selectedCategory;
      return matchSearch && matchCat;
    });
  }, [merchants, search, selectedCategory]);

  const topPadding = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hello, {user?.name?.split(' ')[0]}</Text>
          <Text style={styles.headerTitle}>Find a service</Text>
        </View>
      </View>

      <View style={styles.searchBar}>
        <Feather name="search" size={18} color={Colors.textTertiary} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search merchants..."
          placeholderTextColor={Colors.textTertiary}
          value={search}
          onChangeText={setSearch}
        />
        {!!search && (
          <Pressable onPress={() => setSearch('')}>
            <Feather name="x" size={18} color={Colors.textTertiary} />
          </Pressable>
        )}
      </View>

      <FlatList
        horizontal
        data={CATEGORIES}
        keyExtractor={c => c}
        renderItem={({ item }) => (
          <Pressable
            style={[styles.catChip, selectedCategory === item && styles.catChipActive]}
            onPress={() => setSelectedCategory(item)}
          >
            <Text style={[styles.catChipText, selectedCategory === item && styles.catChipTextActive]}>
              {item}
            </Text>
          </Pressable>
        )}
        contentContainerStyle={styles.catList}
        showsHorizontalScrollIndicator={false}
        style={styles.catContainer}
      />

      <FlatList
        data={filtered}
        keyExtractor={m => m.userId}
        renderItem={({ item }) => (
          <MerchantCard merchant={item} serviceCount={services.filter(s => s.merchantId === item.userId && s.isActive).length} />
        )}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!!filtered.length}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Feather name="search" size={48} color={Colors.textTertiary} />
            <Text style={styles.emptyTitle}>No merchants found</Text>
            <Text style={styles.emptyText}>Try adjusting your search or category</Text>
          </View>
        }
        contentInsetAdjustmentBehavior="automatic"
      />
    </View>
  );
}

function MerchantCard({ merchant, serviceCount }: { merchant: MerchantProfile; serviceCount: number }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push({ pathname: '/merchant/[id]', params: { id: merchant.userId } })}
    >
      <View style={[styles.avatar, { backgroundColor: merchant.avatarColor }]}>
        <Text style={styles.avatarText}>{merchant.businessName.charAt(0).toUpperCase()}</Text>
      </View>
      <View style={styles.cardContent}>
        <View style={styles.cardTop}>
          <Text style={styles.businessName} numberOfLines={1}>{merchant.businessName}</Text>
          {merchant.category ? (
            <View style={styles.categoryBadge}>
              <Text style={styles.categoryBadgeText}>{merchant.category}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.description} numberOfLines={2}>{merchant.description || 'Professional services'}</Text>
        <View style={styles.cardMeta}>
          <Feather name="layers" size={13} color={Colors.textTertiary} />
          <Text style={styles.metaText}>{serviceCount} {serviceCount === 1 ? 'service' : 'services'}</Text>
          {merchant.address ? (
            <>
              <Feather name="map-pin" size={13} color={Colors.textTertiary} />
              <Text style={styles.metaText} numberOfLines={1}>{merchant.address}</Text>
            </>
          ) : null}
        </View>
      </View>
      <Feather name="chevron-right" size={18} color={Colors.textTertiary} />
    </Pressable>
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  greeting: {
    fontSize: 13,
    fontFamily: 'Poppins_400Regular',
    color: Colors.textSecondary,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: 'Poppins_700Bold',
    color: Colors.textPrimary,
    lineHeight: 36,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    marginHorizontal: 24,
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Poppins_400Regular',
    color: Colors.textPrimary,
  },
  catContainer: {
    maxHeight: 48,
    marginBottom: 8,
  },
  catList: {
    paddingHorizontal: 24,
    gap: 8,
    alignItems: 'center',
  },
  catChip: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  catChipText: {
    fontSize: 13,
    fontFamily: 'Poppins_500Medium',
    color: Colors.textSecondary,
  },
  catChipTextActive: {
    color: Colors.white,
  },
  list: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 100,
    gap: 12,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  cardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  avatarText: {
    fontSize: 22,
    fontFamily: 'Poppins_700Bold',
    color: Colors.white,
  },
  cardContent: {
    flex: 1,
    gap: 4,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  businessName: {
    fontSize: 15,
    fontFamily: 'Poppins_600SemiBold',
    color: Colors.textPrimary,
    flex: 1,
  },
  categoryBadge: {
    backgroundColor: Colors.accentLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  categoryBadgeText: {
    fontSize: 10,
    fontFamily: 'Poppins_600SemiBold',
    color: Colors.accent,
  },
  description: {
    fontSize: 13,
    fontFamily: 'Poppins_400Regular',
    color: Colors.textSecondary,
    lineHeight: 19,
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
  },
});
