import { serviceTitle } from './catalog';
import type { ProfileVisit } from '../types/profile';
import { isPastAlmatySlot } from '../utils/almatyTime';
import { testStand } from './apiBase';
import { getAuthToken, getSessionUser } from './authService';
import { getSavedAppointments, appointmentToProfileVisit, visitOrder } from './appointmentStore';
import { getBookingService, request } from './bookingService';

export interface Exam {
  id: string;
  date: string;
  branchId: string;
  sections: { label: string; text: string }[];
}

export interface JournalRow {
  id: string;
  branchId: string;
  serviceId: string;
  staffId: string;
  patientId?: string;
  date: string;
  time: string;
  until: string;
  durationSeconds: number;
  state: string;
  cancelled: boolean;
}

export const states: Record<string, string> = {
  '1': 'Ожидание', '2': 'Пациент пришёл', '3': 'Неявка', '4': 'Подтверждено', '5': 'Предоплата',
};

export async function getExams() {
  const [exams, clinics] = await Promise.all([request('/mobile/exams'), getBookingService().getBranches()]);
  if (!Array.isArray(exams)) throw new Error('Не удалось получить осмотры');
  return (exams as Exam[]).map(exam => ({
    ...exam, clinic: clinics.find(c => c.id === exam.branchId)?.name ?? 'Филиал № ' + exam.branchId,
  })).sort((a,b) => b.date.split('.').reverse().join('').localeCompare(a.date.split('.').reverse().join('')));
}

export async function doctorJournal(branchId: string, day: string) {
  const rows = await request('/mobile/visits?branch_id=' + encodeURIComponent(branchId) + '&day=' + encodeURIComponent(day));
  if (!Array.isArray(rows)) throw new Error('Не удалось загрузить журнал');
  return (rows as JournalRow[]).sort((a,b) => a.time.localeCompare(b.time));
}

// Render the journal before optional catalog lookups complete on a slow network.
export async function loadVisits(onPartial?: (items: ProfileVisit[]) => void): Promise<ProfileVisit[]> {
  const token = getAuthToken();
  const local = await getSavedAppointments();
  if (!testStand || !token || getSessionUser()?.role !== 'patient') return local;
  if (token !== getAuthToken()) throw new Error('Сессия завершена');
  const api = getBookingService();
  const [data, branches] = await Promise.all([request('/mobile/visits'), api.getBranches()]);
  if (!Array.isArray(data)) throw new Error('Не удалось загрузить журнал');
  const items = new Map(local.map(v => [v.id, v]));
  for (const row of data as JournalRow[]) {
    const previous = items.get(row.id);
    const visit = appointmentToProfileVisit({
      ...row, branchName: branches.find(b => b.id === row.branchId)?.name ?? 'Филиал № ' + row.branchId,
      staffName: previous?.doctor || 'Врач № ' + row.staffId,
      serviceTitle: previous?.service || (row.serviceId ? 'Услуга № ' + row.serviceId : 'Приём'),
    }, row.id, row.durationSeconds, row.cancelled ? 'cancelled' : 'upcoming');
    visit.readOnly = !previous || isPastAlmatySlot(row.date, row.time) || ['2', '3'].includes(row.state);
    visit.journalState = row.cancelled ? 'Отменено' : states[row.state] ?? 'В журнале';
    items.set(row.id, visit);
  }
  const visits = Array.from(items.values()).sort(visitOrder);
  if (token !== getAuthToken()) throw new Error('Сессия завершена');
  onPartial?.(visits);
  const catalogs = await Promise.all([...new Set(visits.map(v => v.branchId))].map(async id => ({
    id, services: await api.getServices(id).catch(() => []), staff: await api.getStaff(id).catch(() => []),
  })));
  if (token !== getAuthToken()) throw new Error('Сессия завершена');
  return visits.map(v => {
    const catalog = catalogs.find(c => c.id === v.branchId);
    return { ...v, doctor: catalog?.staff.find(s => s.id === v.staffId)?.fullName ?? v.doctor,
      service: serviceTitle(catalog?.services.find(s => s.id === v.serviceId)?.title ?? v.service) };
  });
}
