import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ProfileVisit } from '../types/profile';

import { getAuthToken } from './authService';
import { initialVisits } from './demoCatalog';

const APPOINTMENTS_KEY = 'mydock.demo.visits.v2';
let session: string | null = null;
let remote: ProfileVisit[] = [];

export function clearVisitCache() {
  remote = [];
  session = null;
}

export function isoDate(visit: ProfileVisit) {
  return visit.date.split('.').reverse().join('-');
}

export function visitOrder(a: ProfileVisit, b: ProfileVisit) {
  return (isoDate(a) + a.time).localeCompare(isoDate(b) + b.time);
}

function displayDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : date;
}

export async function getSavedAppointments(): Promise<ProfileVisit[]> {
  const token = getAuthToken();
  if (token) return session === token ? remote : [];
  const raw = await AsyncStorage.getItem(APPOINTMENTS_KEY);
  if (!raw) {
    const seed = initialVisits();
    await AsyncStorage.setItem(APPOINTMENTS_KEY, JSON.stringify(seed));
    return seed;
  }
  const value: unknown = JSON.parse(raw);
  return Array.isArray(value)
    ? value.filter((item): item is ProfileVisit =>
      Boolean(item && typeof item === 'object' && typeof (item as ProfileVisit).id === 'string')
    )
    : [];
}

let pending = Promise.resolve();
export function changeVisits(transform: (items: ProfileVisit[]) => ProfileVisit[]) {
  const token = getAuthToken();
  const operation = pending.then(async () => {
    if (getAuthToken() !== token) throw new Error('Сессия завершена');
    const items = transform(await getSavedAppointments());
    if (token) {
      session = token;
      remote = items;
    } else {
      await AsyncStorage.setItem(APPOINTMENTS_KEY, JSON.stringify(items));
    }
  });
  pending = operation.catch(() => {});
  return operation;
}

export function publishDemoProtocol(visit: ProfileVisit, protocol: NonNullable<ProfileVisit['protocol']>) {
  if (getAuthToken()) throw new Error('Протоколы доступны только в демо');
  if (!protocol.findings.trim() || !protocol.plan.trim()) throw new Error('Заполните оба поля');
  return changeVisits(items => {
    const current = items.find(v => v.id === visit.id && v.branchId === visit.branchId && v.staffId === '222');
    if (!current || current.status === 'cancelled') throw new Error('Приём недоступен');
    const changed = protocol.plan !== current.protocol?.plan;
    return items.map(v => v === current ? { ...v, status: 'completed', protocol,
      completedTasks: changed ? [] : v.completedTasks, reminders: changed ? {} : v.reminders } : v);
  });
}

export function saveAppointment(appointment: ProfileVisit) {
  return changeVisits(items => [appointment, ...items.filter(v => v.id !== appointment.id)]);
}

export function updateSavedAppointment(id: string, updates: Partial<ProfileVisit>) {
  return changeVisits(items => items.map(v => v.id === id ? { ...v, ...updates } : v));
}

export function appointmentToProfileVisit(
  input: {
    branchId: string;
    serviceId: string;
    staffId: string;
    date: string;
    time: string;
    branchName: string;
    serviceTitle: string;
    staffName: string;
  },
  appointmentId: string,
  durationSeconds: number,
  status: ProfileVisit['status'] = 'upcoming'
): ProfileVisit {
  return {
    id: appointmentId,
    status,
    branchId: input.branchId,
    serviceId: input.serviceId,
    staffId: input.staffId,
    durationSeconds,
    date: displayDate(input.date),
    time: input.time,
    doctor: input.staffName,
    service: input.serviceTitle,
    clinic: input.branchName,
    address: '',
  };
}
