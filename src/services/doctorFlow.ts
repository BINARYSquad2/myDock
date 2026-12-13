import type { ProfileVisit } from '../types/profile';
import { isoDate, visitOrder } from './appointmentStore';

export type DoctorTab = 'Home' | 'Visits' | 'Patients' | 'History';

export function doctorAgenda(visits: ProfileVisit[], today: string, staffId = '222') {
  const records = visits.filter(v => v.staffId === staffId && v.status !== 'cancelled').sort(visitOrder);
  const daily = records.filter(v => isoDate(v) === today);
  const completed = daily.filter(v => v.status === 'completed').length;
  return {
    daily, completed, remaining: daily.length - completed,
    schedule: records.filter(v => v.status === 'upcoming'),
    history: records.filter(v => v.protocol).reverse(),
    records,
  };
}

// Keep patients and clinics isolated even with the same doctor.
export function chartFor(records: ProfileVisit[], visit: ProfileVisit) {
  return records.filter(v => v.branchId === visit.branchId && v.staffId === visit.staffId &&
    v.patientId === visit.patientId && v.id !== visit.id && v.protocol && visitOrder(v, visit) <= 0).sort(visitOrder).reverse();
}
