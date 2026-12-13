import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ProfileVisit } from '../types/profile';

const APPOINTMENTS_KEY = 'mydock.appointments.v1';

function displayDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : date;
}

export async function getSavedAppointments(): Promise<ProfileVisit[]> {
  const raw = await AsyncStorage.getItem(APPOINTMENTS_KEY);
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  return Array.isArray(value)
    ? value.filter((item): item is ProfileVisit =>
      Boolean(item && typeof item === 'object' && typeof (item as ProfileVisit).id === 'string')
    )
    : [];
}

export async function saveAppointment(appointment: ProfileVisit): Promise<void> {
  const current = await getSavedAppointments();
  const withoutDuplicate = current.filter((item) => item.id !== appointment.id);
  await AsyncStorage.setItem(
    APPOINTMENTS_KEY,
    JSON.stringify([appointment, ...withoutDuplicate])
  );
}

export async function updateSavedAppointment(
  appointmentId: string,
  updates: Partial<ProfileVisit>
): Promise<void> {
  const current = await getSavedAppointments();
  await AsyncStorage.setItem(
    APPOINTMENTS_KEY,
    JSON.stringify(
      current.map((item) =>
        item.id === appointmentId ? { ...item, ...updates } : item
      )
    )
  );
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
