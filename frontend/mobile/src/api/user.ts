import { LOGO } from '../config';
import type { BadgeStatus, Notice, SocietyEvent } from '../types';
import { formatDate, formatTime, fromIsoDay, isoDayCount } from '../utils/date';
import { t } from '../i18n';
import type { IoniconName } from '../icons';
import type { Language } from '../theme';
import { mediaUrl, request } from './client';

/** "garba prasad" → "Garba Prasad" (services/appInfo has the same for screens) */
const noticeTagLabel = (tag: string) => tag.replace(/(^|\s)\S/g, (c) => c.toUpperCase());

/** An event as the backend sends it (`listEvents` in backend/modules/v1/module/userModule.js). */
export type ApiEvent = {
  id: number;
  title: string;
  description: string | null;
  /** yyyy-mm-dd */
  event_date: string;
  end_date: string | null;
  /** HH:mm:ss */
  start_time: string;
  end_time: string | null;
  venue_name: string;
  venue_address: string | null;
  map_link: string | null;
  poster_url: string | null;
  organizer_name: string | null;
  contact_number: string | null;
  /** The venue pin; both null when the creator didn't set it. */
  latitude: number | null;
  longitude: number | null;
  /** Every image of the event (Cloudinary links), in display order. */
  images: string[];
  event_status: 'upcoming' | 'ongoing' | 'completed';
  category: { id: number; code: string; name: string; color: string };
};

export type ApiNotice = {
  id: number;
  title: string;
  body: string;
  /** One of App Settings' notice categories, lowercase: important, general, event or the society's own */
  tag: string;
  event_id: number | null;
  /** ISO date-time */
  published_at: string;
} & ApiPlace;

/**
 * Where a notice is: none, the society (the backend fills App Settings' address and pin) or its own place.
 * Older backends leave it out (= none)
 */
export type ApiPlace = {
  location_type?: 'none' | 'society' | 'custom';
  venue_address?: string | null;
  map_link?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type HomeData = {
  hero_events: ApiEvent[];
  upcoming_events: ApiEvent[];
  latest_notices: ApiNotice[];
};

export type ApiCategory = { id: number; code: string; name: string; color: string };

export type Pagination = { page: number; limit: number; total: number; total_pages: number; has_more: boolean };

/** Shared by both lists. Dates are yyyy-mm-dd. */
type DateFilters = { search?: string; from_date?: string; to_date?: string; limit?: number };
/** upcoming leaves out finished events. */
export type EventFilters = DateFilters & { category_id?: number; upcoming?: boolean };
export type NoticeFilters = DateFilters & { tag?: ApiNotice['tag'] };

/** "?page=2&search=diwali", leaving out empty values. */
const toQuery = (params: Record<string, string | number | boolean | undefined>) =>
  '?' +
  Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');

/** Hero slider, upcoming events and latest notices for the home screen, in one call. */
export const getHome = () => request<HomeData>('GET', '/user/home');

export const getEvents = (page: number, filters: EventFilters) =>
  request<{ events: ApiEvent[]; pagination: Pagination }>('GET', `/user/events${toQuery({ page, ...filters })}`);

export const getEvent = (id: string) => request<{ event: ApiEvent }>('GET', `/user/events/${id}`);

export const getNotices = (page: number, filters: NoticeFilters) =>
  request<{ notices: ApiNotice[]; pagination: Pagination }>('GET', `/user/notices${toQuery({ page, ...filters })}`);

/** For the Notice Details screen: in the app language, also for its creator (`translated`; Post Notice's edit loads the original) */
export const getNotice = (id: string) => request<{ notice: ApiNotice }>('GET', `/user/notices/${id}?translated=true`);

export type SocialNetwork = 'facebook' | 'instagram' | 'x' | 'youtube' | 'whatsapp';
export type ApiAppInfo = {
  society_name: string;
  /** The name in Gujarati script, and whether the header shows it (App Settings) */
  society_name_gu: string;
  show_gujarati_name: boolean;
  /** Notice categories, lowercase (Post Notice, notice board filter) */
  notice_tags: string[];
  contact_email: string;
  phone: string;
  address: string;
  /** The society's Google Maps link: the default location in shared events (App Settings; "" = none) */
  map_link?: string;
  /** The society's (temple's) pin on the map (App Settings), null when not set */
  society_latitude?: number | null;
  society_longitude?: number | null;
  /** The app's download link (Play Store), sent by Share App and the family invitations (App Settings) */
  app_share_link?: string;
  /** Gujarati / Hindi names typed in App Settings for the society's categories (event ones arrive translated) */
  category_translations?: Partial<Record<'event' | 'notice' | 'donation' | 'expense', Record<string, { gu?: string; hi?: string }>>>;
  logo_url: string | null;
  /** Only the networks the admin filled in (App Settings → Social Networking), in display order */
  social_links: { network: SocialNetwork; url: string }[];
};

/** The Settings → Notifications switches, saved per user (a type switched off is no longer delivered) */
export type NotificationSettings = { events: boolean; notices: boolean; payments: boolean };
export const getNotificationSettings = () => request<{ settings: NotificationSettings }>('GET', '/user/notification-settings');
export const saveNotificationSettings = (changes: Partial<NotificationSettings>) =>
  request<{ settings: NotificationSettings }>('PUT', '/user/notification-settings', { body: changes });

/** The society's details and social pages, as set in the admin panel. */
export const getAppInfo = () => request<ApiAppInfo>('GET', '/user/app-info');

/** For the category chips on the events screen, named in the app's language. */
/** lang: names in that language instead of the app's (the English-only Create Event form) */
export const getEventCategories = (lang?: Language) => request<{ categories: ApiCategory[] }>('GET', '/user/event-categories', { lang });

// --- Shapes used by the existing event and notice cards

const EVENT_BADGE: Record<ApiEvent['event_status'], BadgeStatus> = {
  upcoming: 'Upcoming',
  ongoing: 'Ongoing',
  completed: 'Completed',
};

const NOTICE_TAG: Record<string, { tag: BadgeStatus; icon: IoniconName }> = {
  important: { tag: 'Important', icon: 'alert-circle-outline' },
  general: { tag: 'General', icon: 'megaphone-outline' },
  event: { tag: 'Event', icon: 'calendar-outline' },
};

/** "19:00:00" → "7:00 PM" */
const timeLabel = (time: string | null) => {
  if (!time) return null;
  const [h, m] = time.split(':').map(Number);
  return formatTime(new Date(2000, 0, 1, h, m));
};

export const toSocietyEvent = (e: ApiEvent): SocietyEvent => {
  const start = formatDate(fromIsoDay(e.event_date));
  const end = e.end_date && e.end_date !== e.event_date ? formatDate(fromIsoDay(e.end_date)) : null;
  const from = timeLabel(e.start_time);
  const to = timeLabel(e.end_time);
  const days = end && e.end_date ? isoDayCount(e.event_date, e.end_date) : null;
  const poster = mediaUrl(e.poster_url);

  return {
    id: String(e.id),
    title: e.title,
    // Same style as before: a range for multi-day events, otherwise the date with its start time
    date: end ? `${start} - ${end}` : `${start}, ${from}`,
    days: days ? t('{n} Days', { n: days }) : undefined,
    time: to ? `${from} - ${to}` : (from ?? undefined),
    venue: e.venue_address ? `${e.venue_name}, ${e.venue_address}` : e.venue_name,
    startDay: e.event_date,
    endDay: e.end_date ?? e.event_date,
    category: e.category.name,
    categoryColor: e.category.color,
    status: EVENT_BADGE[e.event_status],
    image: poster ? { uri: poster } : LOGO,
    description: e.description ?? '',
    mapLink: e.map_link,
    organizer: e.organizer_name,
    contact: e.contact_number,
    // The poster alone when the event has no image list (older events)
    images: e.images?.length ? e.images.map((url) => mediaUrl(url)).filter((url): url is string => !!url) : poster ? [poster] : [],
    coords: e.latitude != null && e.longitude != null ? { latitude: e.latitude, longitude: e.longitude } : null,
    address: e.venue_address,
    venueName: e.venue_name,
  };
};

export const toNotice = (n: ApiNotice): Notice => ({
  id: String(n.id),
  title: n.title,
  date: formatDate(new Date(n.published_at)),
  description: n.body,
  eventId: n.event_id ? String(n.event_id) : null,
  place:
    n.location_type && n.location_type !== 'none'
      ? {
          address: n.venue_address ?? null,
          mapLink: n.map_link ?? null,
          coords: n.latitude != null && n.longitude != null ? { latitude: n.latitude, longitude: n.longitude } : null,
        }
      : null,
  // A category the society added in App Settings: its name as typed, with a tag icon
  ...(NOTICE_TAG[n.tag] ?? { tag: noticeTagLabel(n.tag), icon: 'pricetag-outline' }),
});

// ---------- My Family (RFP 5A) ----------

export type FamilyRelation = 'spouse' | 'son' | 'daughter' | 'father' | 'mother' | 'brother' | 'sister' | 'grandparent' | 'grandchild' | 'other';

export type ApiFamilyMember = {
  id: number;
  name: string;
  relation: FamilyRelation;
  /** yyyy-mm-dd */
  date_of_birth: string | null;
  country_code: string | null;
  mobile_number: string | null;
  /** When "Send Request" was last used for them */
  invited_at: string | null;
  /** Someone with this mobile already uses the app */
  on_app: boolean;
};

/** The invitation / Share App text (in the app language) and the download link from App Settings */
export type ShareText = { message: string; link: string };

export type FamilyMemberBody = {
  name: string;
  relation: FamilyRelation;
  date_of_birth: string | null;
  country_code?: string;
  mobile_number: string | null;
};

export const getFamilyMembers = () =>
  request<{ family_members: ApiFamilyMember[]; max: number; share: ShareText }>('GET', '/user/family-members');
export const saveFamilyMember = (body: FamilyMemberBody, id?: number) =>
  request<{ family_member: ApiFamilyMember }>(id ? 'PUT' : 'POST', id ? `/user/family-members/${id}` : '/user/family-members', { body });
export const deleteFamilyMember = (id: number) => request('DELETE', `/user/family-members/${id}`);
/** "Send Request": records the invitation and returns its text; the app then opens WhatsApp / the share sheet */
export const inviteFamilyMember = (id: number) =>
  request<{ family_member: ApiFamilyMember; share: ShareText }>('PUT', `/user/family-members/${id}/invite`);

// ---------- Ads (panel → Ads Campaigns; the Home banner) ----------

export type ApiAd = { id: number; title: string; sponsor_name: string | null; image_url: string; link_url: string | null };
/** The ads running today (each one sent counts as a view) */
export const getAds = () => request<{ ads: ApiAd[] }>('GET', '/user/ads');
export const clickAd = (id: number) => request('POST', `/user/ads/${id}/click`);
