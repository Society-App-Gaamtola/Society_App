import { createContext, createElement, useContext, useSyncExternalStore, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../config';
import type { Language } from '../theme';
import { translations } from './translations';

const SUPPORTED: Language[] = ['gu', 'hi', 'en'];

let currentLanguage: Language = 'gu';
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getAppLanguage = () => currentLanguage;

/** Applies the language saved on a previous launch, if any. */
export async function loadSavedLanguage() {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEYS.language);
    if (saved && SUPPORTED.includes(saved as Language)) currentLanguage = saved as Language;
  } catch {
    // Keep the default language if storage is unavailable.
  }
}

/** Changes the app language at once (every screen using useT re-renders) and remembers it. */
export async function setAppLanguage(lang: Language) {
  currentLanguage = lang;
  listeners.forEach((listener) => listener());
  await AsyncStorage.setItem(STORAGE_KEYS.language, lang);
}

type Vars = Record<string, string | number>;

/**
 * Names typed in App Settings with their Gujarati / Hindi copies (category_translations from GET /user/app-info:
 * notice categories, donation purposes, expense categories). Keyed by the English name, like `translations`, and
 * used first, so a society's own category shows in the user's language wherever t() is used
 */
let typedNames: Record<string, { gu?: string; hi?: string }> = {};
export function setTypedNames(names: Record<string, { gu?: string; hi?: string }>) {
  typedNames = names;
  listeners.forEach((listener) => listener());
}

/**
 * The app's text in the current language. The key is the English text itself:
 *   t('Upload Photos / Videos')               → "ફોટા / વિડિઓ અપલોડ કરો" in Gujarati
 *   t('Uploading {done} of {total}', { done: 1, total: 3 })
 * Text with no translation (names, event titles typed by people) is returned as it is, so t() is safe on any string.
 * Backend messages and category names already arrive translated (the app sends Accept-Language).
 */
export function t(text: string, vars?: Vars): string {
  const lang = currentLanguage as 'gu' | 'hi';
  return fill(currentLanguage === 'en' ? text : typedNames[text]?.[lang] || translations[text]?.[lang] || text, vars);
}

/** t() of a screen kept in English (EnglishOnly): the English text, with its {values} filled in */
const tEnglish = (text: string, vars?: Vars) => fill(text, vars);

function fill(text: string, vars?: Vars) {
  let out = text;
  if (vars) {
    for (const [key, value] of Object.entries(vars)) out = out.split(`{${key}}`).join(String(value));
  }
  return out;
}

/**
 * Keeps a screen in English whatever the app language: useT() inside it (the screen's own text and every shared
 * component's) returns the English text. Used by the Create Event and Post Notice forms, whose own fields are always
 * typed in English (their Gujarati / Hindi copies go in TranslationFields below them)
 */
const EnglishContext = createContext(false);
export function EnglishOnly({ children }: { children: ReactNode }) {
  return createElement(EnglishContext.Provider, { value: true }, children);
}

/** The current language; the component re-renders when it changes. */
export function useLanguage() {
  return useSyncExternalStore(subscribe, getAppLanguage);
}

/** t() for a component: also re-renders the component when the language changes. English inside EnglishOnly */
export function useT() {
  useLanguage();
  return useContext(EnglishContext) ? tEnglish : t;
}
