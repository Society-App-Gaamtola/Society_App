import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { HomeStackParamList, MainTabParamList } from '../navigation/types';
import { common, surface } from '../styles/common';
import { colors, fonts, themedStyles } from '../theme';
import { hasPermission, useAuth } from '../context/AuthContext';
import { getMyEvents, type ApiEventStatus, type ApiExecEvent } from '../api/executive';
import { getHome, toSocietyEvent } from '../api/user';
import { Ionicons, MaterialCommunityIcons, type McIconName } from '../icons';
import type { Permission, SocietyEvent } from '../types';
import { timeAgo } from '../utils/date';
import { AppHeader, EventListCard, FeaturedCarousel, IconCircle, SectionHeader } from '../components';
import { useLanguage } from '../i18n';
import AdBanner from '../components/home/AdBanner';

type Nav = CompositeNavigationProp<
  NativeStackNavigationProp<HomeStackParamList, 'HomeMain'>,
  BottomTabNavigationProp<MainTabParamList>
>;

type Action = {
  label: string;
  icon: McIconName;
  /** Permission needed; undefined means every executive can use it. */
  permission?: Permission;
  onPress: () => void;
};

const PADDING = 16;
// Recent Activity shows this many of the user's latest events (one page of GET /user/events?mine=true holds 10)
const RECENT_ACTIVITY_COUNT = 10;

// What the latest change to one of the user's events was, from its status
const activityLabel: Record<ApiEventStatus, string> = {
  draft: 'Event draft saved',
  posted: 'Event posted',
  scheduled: 'Event scheduled',
  cancelled: 'Event cancelled',
};


export default function ExecutiveDashboardScreen() {
  // Reloaded in the new language when the user switches it (category names, dates and server messages)
  const language = useLanguage();
  const navigation = useNavigation<Nav>();
  const { user, refreshUser } = useAuth();
  // The user's latest events (Recent Activity), when they may manage events
  const [recent, setRecent] = useState<ApiExecEvent[]>([]);
  const [hero, setHero] = useState<SocietyEvent[]>([]);
  const [upcomingEvent, setUpcomingEvent] = useState<SocietyEvent | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Reloads the sponsor banner with the page
  const [adKey, setAdKey] = useState(0);
  // Read inside openEvent, so the carousel's memoised slides don't re-render on every reload
  const heroRef = useRef<SocietyEvent[]>([]);

  // Same data as the member home page: hero slider and the next upcoming event
  const load = useCallback(async () => {
    setAdKey((k) => k + 1);
    try {
      const { data } = await getHome();
      const slides = data.hero_events.map(toSocietyEvent);
      heroRef.current = slides;
      setHero(slides);
      setUpcomingEvent(data.upcoming_events[0] ? toSocietyEvent(data.upcoming_events[0]) : null);
      if (hasPermission(user, 'events')) {
        const mine = await getMyEvents(1);
        setRecent(mine.data.events.slice(0, RECENT_ACTIVITY_COUNT));
      }
    } catch {
      // What was loaded before stays on screen; the API client already handles expired logins.
    }
  }, [language]); // eslint-disable-line react-hooks/exhaustive-deps

  // The permissions are reloaded too (GET /auth/profile), so a section the Super Admin turns on or off in the panel
  // locks / unlocks its tiles as soon as this screen is opened or pulled down, without leaving the app
  useFocusEffect(
    useCallback(() => {
      load();
      refreshUser().catch(() => {});
    }, [load, refreshUser]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), refreshUser().catch(() => {})]);
    setRefreshing(false);
  };

  const openEvent = useCallback(
    (eventId: string) =>
      navigation.navigate('EventDetails', { eventId, event: heroRef.current.find((e) => e.id === eventId) }),
    [navigation],
  );

  const actions: Action[] = [
    { label: 'Create Event', icon: 'calendar-plus', permission: 'events', onPress: () => navigation.navigate('CreateEvent') },
    { label: 'Post Notice', icon: 'file-document-outline', permission: 'notices', onPress: () => navigation.navigate('PostNotice') },
    { label: 'My Notices', icon: 'file-document-multiple-outline', permission: 'notices', onPress: () => navigation.navigate('MyNotices') },
    { label: 'My Events', icon: 'calendar-check-outline', permission: 'events', onPress: () => navigation.navigate('MyEvents') },
    { label: 'Event Planning', icon: 'clipboard-list-outline', permission: 'events', onPress: () => navigation.navigate('EventPlanning') },
    { label: 'Upload Media', icon: 'image-plus', onPress: () => navigation.navigate('Gallery') },
    { label: 'Media Approval', icon: 'image-check-outline', permission: 'media', onPress: () => navigation.navigate('MediaApproval') },
    { label: 'Expenses', icon: 'wallet-outline', permission: 'expenses', onPress: () => navigation.navigate('SocietyExpenses') },
    { label: 'Member Directory', icon: 'account-group-outline', onPress: () => navigation.navigate('MemberDirectory') },
  ];

  return (
    <View style={common.screen}>
      <AppHeader leftType="menu" rightIcons={['bell', 'avatar']} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} tintColor={colors.primary} />
        }
      >
        <View style={styles.greetingRow}>
          <View style={common.flex}>
            <Text style={styles.greeting}>Hello, {user?.name} 👋</Text>
            <Text style={styles.welcome}>Welcome to Executive Panel</Text>
          </View>
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>👑 Executive Role</Text>
          </View>
        </View>

        {hero.length > 0 ? <FeaturedCarousel items={hero} onOpen={openEvent} horizontalPadding={PADDING} /> : null}

        {/* Sponsor banners (panel → Ads Campaigns) */}
        <AdBanner horizontalPadding={PADDING} reloadKey={adKey} />

        <View style={styles.grid}>
          {actions.map((action) => {
            const allowed = !action.permission || hasPermission(user, action.permission);
            return (
              <Pressable
                key={action.label}
                style={[styles.tile, !allowed && styles.tileLocked]}
                onPress={
                  allowed
                    ? action.onPress
                    : () => Alert.alert('Permission Required', "You don't have permission for this. Contact Super Admin.")
                }
                accessibilityRole="button"
                accessibilityState={{ disabled: !allowed }}
              >
                <MaterialCommunityIcons name={action.icon} size={24} color={colors.primary} />
                <Text style={styles.tileLabel} numberOfLines={1}>
                  {action.label}
                </Text>
                {!allowed ? <Ionicons name="lock-closed" size={12} color={colors.textMuted} style={styles.tileLock} /> : null}
              </Pressable>
            );
          })}
        </View>

        <SectionHeader title="Upcoming Event" onViewAll={() => navigation.navigate('Events', { screen: 'EventsMain' })} />
        {upcomingEvent ? (
          <EventListCard
            event={upcomingEvent}
            onPress={() => navigation.navigate('EventDetails', { eventId: upcomingEvent.id, event: upcomingEvent })}
          />
        ) : (
          <Text style={styles.empty}>No upcoming events right now.</Text>
        )}

        <SectionHeader title="Recent Activity" />
        <View style={styles.activityCard}>
          {recent.length ? (
            recent.map((e, i) => (
              <View key={e.id} style={[styles.activityRow, i > 0 && styles.activityDivider]}>
                <IconCircle size={36} radius={8}>
                  <Ionicons name="document-text-outline" size={18} color={colors.primary} />
                </IconCircle>
                <View style={common.flex}>
                  <Text style={styles.activityTitle}>{activityLabel[e.status]}</Text>
                  <Text style={styles.activitySub} numberOfLines={1}>
                    {e.title}
                  </Text>
                </View>
                <Text style={styles.activityTime}>{timeAgo(Date.parse(e.updated_at))}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.empty}>No recent activity yet.</Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = themedStyles(() => ({
  scroll: { padding: PADDING, paddingBottom: 32 },

  greetingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  greeting: { fontFamily: fonts.bold, fontSize: 20, color: colors.textDark },
  welcome: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  rolePill: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.goldTint,
    marginTop: 4,
  },
  roleText: { fontFamily: fonts.semiBold, fontSize: 11, color: colors.goldText },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20 },
  tile: {
    ...surface,
    width: '31%',
    flexGrow: 1,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  tileLocked: { opacity: 0.45 },
  tileLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.textDark },
  tileLock: { position: 'absolute', top: 8, right: 8 },


  activityCard: { ...surface, paddingHorizontal: 12 },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  activityDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  activityTitle: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.textDark },
  activitySub: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  activityTime: { fontFamily: fonts.regular, fontSize: 10, color: colors.textMuted },
  empty: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: 'center', paddingVertical: 16 },
}));
