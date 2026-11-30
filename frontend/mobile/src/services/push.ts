import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { saveDeviceToken } from '../api/auth';
import { navigationRef } from '../navigation/navigationRef';
import { colors } from '../theme';

/**
 * Push notifications. The backend sends every in-app notification (new event / notice, donation verified, role
 * change …) to the user's logged-in phones through Expo's push service (common.sendPush), which passes it on to
 * FCM (Android) / APNs (iOS). This file asks for permission, sends the phone's Expo push token to the backend
 * (PUT /auth/device-token) and opens the right screen when a notification is tapped.
 *
 * Push needs a real build (EAS), not Expo Go on Android, and on Android the Firebase project's
 * google-services.json in app.json + its FCM V1 key uploaded to EAS (see CLAUDE.md → Push notifications).
 * Without them getting the token fails quietly: the in-app list still works.
 */

/** Must match constant.PUSH_CHANNEL_ID in the backend */
const CHANNEL_ID = 'default';
/** How long a tap waits for the app to reach its main screens (cold start: splash, login check) */
const OPEN_WAIT_MS = 10000;
const OPEN_POLL_MS = 400;

type PushData = { notification_id?: number; type?: string; ref_type?: string | null; ref_id?: number | null };

let configured = false;
let sentToken: string | null = null;

/** Once, on start: show notifications while the app is open, and the Android channel they use */
export function configurePush() {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Society updates',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: colors.primary,
    }).catch(() => {});
  }
}

/**
 * After login and on every start with a saved login: asks for permission (only the first time), then sends this
 * phone's token to the backend. Never throws; does nothing when permission is refused or push isn't set up
 */
export async function registerForPush() {
  try {
    configurePush();
    const current = await Notifications.getPermissionsAsync();
    const permission = current.granted || !current.canAskAgain ? current : await Notifications.requestPermissionsAsync();
    if (!permission.granted) return;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!token || token === sentToken) return;
    await saveDeviceToken(token);
    sentToken = token;
  } catch (error) {
    // Expo Go on Android, no Firebase setup yet, or offline: the in-app notifications still work
    if (__DEV__) console.warn('[push] not registered:', error instanceof Error ? error.message : error);
  }
}

/** On logout the backend drops the token with the session; the next login sends it again */
export const forgetPushToken = () => {
  sentToken = null;
};

/** The screen a tapped notification opens: its event / notice / the gallery, else the notifications list */
function openTarget(data: PushData) {
  const id = data.ref_id ? String(data.ref_id) : null;
  if (data.ref_type === 'event' && id) {
    navigationRef.navigate('Main', { screen: 'Home', params: { screen: 'EventDetails', params: { eventId: id }, initial: false } });
  } else if (data.ref_type === 'notice' && id) {
    navigationRef.navigate('Main', { screen: 'Home', params: { screen: 'NoticeDetails', params: { noticeId: id }, initial: false } });
  } else if (data.ref_type === 'media') {
    navigationRef.navigate('Main', { screen: 'Gallery' });
  } else {
    navigationRef.navigate('Main', { screen: 'Home', params: { screen: 'Notifications', initial: false } });
  }
}

/** Waits until the logged-in screens are on (a tap can start the app), then opens the notification's screen */
function openWhenReady(data: PushData) {
  const started = Date.now();
  const tryOpen = () => {
    const onMain = navigationRef.isReady() && navigationRef.getRootState()?.routes.some((r) => r.name === 'Main');
    if (onMain) openTarget(data);
    else if (Date.now() - started < OPEN_WAIT_MS) setTimeout(tryOpen, OPEN_POLL_MS);
  };
  tryOpen();
}

/** Listens for taps (also the tap that started the app). Returns the clean-up */
export function listenForPushTaps() {
  const handled = new Set<string>();
  const onResponse = (response: Notifications.NotificationResponse | null) => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const key = response.notification.request.identifier;
    if (handled.has(key)) return;
    handled.add(key);
    openWhenReady((response.notification.request.content.data ?? {}) as PushData);
  };
  Notifications.getLastNotificationResponseAsync().then(onResponse).catch(() => {});
  const subscription = Notifications.addNotificationResponseReceivedListener(onResponse);
  return () => subscription.remove();
}
