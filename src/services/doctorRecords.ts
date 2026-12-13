import { getSessionUser } from './authService';
import { getBookingService } from './bookingService';
import { doctorJournal, states } from './mobileRecords';
import { appointmentToProfileVisit, isoDate } from './appointmentStore';
import type { ProfileVisit } from '../types/profile';

export const master = process.env.EXPO_PUBLIC_TEST_DOCTOR_ID || '';
const allowed = (process.env.EXPO_PUBLIC_TEST_BRANCH_IDS ?? '').split(',').map((id: string) => id.trim());
// A new login creates a different user object. Notes never go to disk or the clinic.
const sessions = new WeakMap<object, Map<string, ProfileVisit>>();

function records() {
  const user = getSessionUser();
  if (!user || user.role !== 'doctor' || !master) throw new Error('Войдите заново');
  let cache = sessions.get(user);
  if (!cache) { cache = new Map(); sessions.set(user, cache); }
  return cache;
}

export function currentRecords() {
  return Array.from(records().values());
}

export function saveNote(visit: ProfileVisit, protocol: NonNullable<ProfileVisit['protocol']>) {
  const cache = records();
  if (cache.get(visit.id) !== visit) throw new Error('Приём недоступен');
  cache.set(visit.id, { ...visit, protocol, status: 'completed' });
}

export async function dayVisits(day: string) {
  const cache = records();
  const api = getBookingService();
  const branches = (await api.getBranches()).filter(b => allowed.includes(b.id));
  if (!branches.length || records() !== cache) throw new Error('Нет доступных филиалов');
  const batches = await Promise.all(branches.map(async branch => {
    const rows = (await doctorJournal(branch.id, day)).filter(r =>
      r.branchId === branch.id && r.staffId === master && r.date === day && !r.cancelled);
    const catalog = rows.length ? await api.getServices(branch.id).catch(() => []) : [];
    return rows.map(row => {
      const visit = appointmentToProfileVisit({ ...row, branchName: branch.name, staffName: 'Врач № ' + master,
        serviceTitle: catalog.find(s => s.id === row.serviceId)?.title || 'Приём № ' + row.id,
      }, row.id, row.durationSeconds);
      visit.patientId = row.patientId || 'visit-' + row.id;
      visit.journalState = states[row.state];
      return visit;
    });
  }));
  if (cache !== records()) throw new Error('Сессия завершена');
  const result = batches.flat();
  for (const visit of result) {
    const old = cache.get(visit.id);
    if (old?.protocol && old.patientId === visit.patientId && old.branchId === visit.branchId) {
      visit.protocol = old.protocol;
      visit.status = 'completed';
    }
  }
  for (const item of cache.values()) if (isoDate(item) === day) cache.delete(item.id);
  result.forEach(v => cache.set(v.id, v));
  return result;
}
