import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { setPalette } from './theme';

type Preferences = { language: 'ru' | 'kk' | 'en'; dark: boolean; visits: boolean; documents: boolean };
const key = 'mydock.preferences.v1';
let current: Preferences = { language: 'ru', dark: false, visits: true, documents: true };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const preferences = () => current;
export const usePreferences = () => useSyncExternalStore(subscribe, preferences, preferences);

function apply(next: Preferences) {
  if (current.dark !== next.dark) setPalette(next.dark);
  current = next;
  listeners.forEach(listener => listener());
}

export async function loadPreferences() {
  try {
    const data = JSON.parse(await AsyncStorage.getItem(key) || '{}');
    apply({
      language: ['ru', 'kk', 'en'].includes(data.language) ? data.language : 'ru',
      dark: data.dark === true, visits: data.visits !== false, documents: data.documents !== false,
    });
  } catch { /* Use defaults if storage is unavailable or damaged. */ }
}

let pending = Promise.resolve();
export function updatePreferences(change: Partial<Preferences>) {
  apply({ ...current, ...change });
  const value = JSON.stringify(current);
  pending = pending.catch(() => {}).then(() => AsyncStorage.setItem(key, value));
  return pending;
}
