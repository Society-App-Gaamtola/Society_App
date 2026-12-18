import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setAuthToken } from '../api/client';
import type { AuthUser } from '../types';

// Encrypted on the device: holds a long-lived login token and personal details.
const SESSION_KEY = 'auth_session';

// Secure Store has no browser version: in the browser (expo start --web, testing only) the login is kept in the
// browser's storage instead.
const store =
  Platform.OS === 'web'
    ? { get: AsyncStorage.getItem, set: AsyncStorage.setItem, remove: AsyncStorage.removeItem }
    : { get: SecureStore.getItemAsync, set: SecureStore.setItemAsync, remove: SecureStore.deleteItemAsync };

/** Loads the saved login on app start. */
export async function restoreSession(): Promise<AuthUser | null> {
  try {
    const raw = await store.get(SESSION_KEY);
    if (!raw) return null;
    const { token, user } = JSON.parse(raw) as { token: string; user: AuthUser };
    setAuthToken(token);
    return user;
  } catch {
    return null;
  }
}

/** With `remember` off the login lasts until the app is closed. */
export async function startSession(token: string, user: AuthUser, remember: boolean) {
  setAuthToken(token);
  if (remember) await store.set(SESSION_KEY, JSON.stringify({ token, user }));
  else await store.remove(SESSION_KEY);
}

/** Keeps the saved copy of the user current, if the login is saved. */
export async function updateSessionUser(user: AuthUser) {
  const raw = await store.get(SESSION_KEY);
  if (!raw) return;
  const { token } = JSON.parse(raw) as { token: string };
  await store.set(SESSION_KEY, JSON.stringify({ token, user }));
}

export async function endSession() {
  setAuthToken(null);
  await store.remove(SESSION_KEY);
}
