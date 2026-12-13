import * as SecureStore from 'expo-secure-store';
import { getSessionUser, isDemo } from './authService';
import { isPastAlmatySlot } from '../utils/almatyTime';

export type BookingTarget = {
  branchId: string;
  serviceId: string;
  staffId: string;
  date: string;
  time?: string;
  uncertain?: boolean;
};

function scope() {
  return isDemo() ? 'demo' : JSON.stringify([
    process.env.EXPO_PUBLIC_API_URL || process.env.EXPO_PUBLIC_BOOKING_API_URL,
    getSessionUser()?.phone,
  ]);
}

const storageKey = () => isDemo() ? 'mydock.demo.draft' : 'mydock.api.draft';
let writing = Promise.resolve();

export function storeDraft(target?: BookingTarget) {
  const key = storageKey();
  const data = JSON.stringify({ owner: scope(), at: Date.now(), target });
  const operation = writing.then(() => target
    ? SecureStore.setItemAsync(key, data)
    : SecureStore.deleteItemAsync(key));
  writing = operation.catch(() => {});
  return operation;
}

export async function readDraft(): Promise<BookingTarget | undefined> {
  await writing;
  const raw = await SecureStore.getItemAsync(storageKey());
  if (!raw) return;
  const { owner, at, target } = JSON.parse(raw);
  if (owner !== scope() || Date.now() - at > 86400000 || !target?.time ||
      isPastAlmatySlot(target.date, target.time)) return;
  return target;
}
