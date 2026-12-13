import { BookingApiError, type AppointmentRecordDto, type BookingService } from '../types/booking';
import type { ProfileVisit } from '../types/profile';
import { isPastAlmatySlot } from '../utils/almatyTime';
import { appointmentToProfileVisit, changeVisits, getSavedAppointments, isoDate } from './appointmentStore';
import { clinics, doctor, servicesFor } from './demoCatalog';

function available(items: ProfileVisit[], branch: string, date: string) {
  const start = branch === '1' ? 9 : 14;
  return Array.from({ length: 8 }, (_, i) => {
    const time = String(start + Math.floor(i / 2)).padStart(2, '0') + (i % 2 ? ':30' : ':00');
    return { id: date + time, date, time };
  }).filter(slot => !isPastAlmatySlot(date, slot.time) && !items.some(v =>
    v.status !== 'cancelled' && isoDate(v) === date && v.time === slot.time));
}

function ensureFree(items: ProfileVisit[], branch: string, date: string, time: string) {
  if (!available(items, branch, date).some(slot => slot.time === time)) {
    throw new BookingApiError('SLOT_TAKEN', 'Время уже недоступно. Выберите другой слот.');
  }
}

function receipt(v: ProfileVisit, status: AppointmentRecordDto['status']): AppointmentRecordDto {
  return { id: v.id, branchName: v.clinic, serviceTitle: v.service, staffName: v.doctor,
    date: isoDate(v), time: v.time, patientFullName: 'Иван Иванов', status };
}

async function modify(id: string, next?: { date: string; time: string }) {
  let updated: ProfileVisit | undefined;
  await changeVisits(items => {
    const current = items.find(v => v.id === id && v.status === 'upcoming');
    if (!current) throw new Error('Приём уже завершён или отменён');
    if (next) ensureFree(items, current.branchId, next.date, next.time);
    updated = next ? { ...current, date: next.date.split('-').reverse().join('.'), time: next.time, moved: true }
      : { ...current, status: 'cancelled' };
    return items.map(v => v.id === id ? updated! : v);
  });
  return receipt(updated!, next ? 'RESCHEDULED' : 'CANCELLED');
}

export const demoBooking: BookingService = {
  async getBranches() { return clinics; },
  async getServices(id) { return servicesFor(id); },
  async getStaff(branchId, serviceId = '') {
    return [{ id: '222', branchId, serviceId, fullName: doctor, roleTitle: 'Врач-терапевт' }];
  },
  async getCountries() { return [{ id: '1', name: 'Казахстан', code: 'KZ', prefix: '7' }]; },
  async getPatientSources() { return [{ id: '1', name: 'MyDoc' }]; },
  async getSlots(branch, service, staff, date) {
    return available(await getSavedAppointments(), branch, date);
  },
  async createAppointment(input) {
    const visit = appointmentToProfileVisit(input, 'demo-' + Date.now() + '-' + input.time.replace(':', ''), 1800);
    visit.address = clinics.find(c => c.id === input.branchId)?.address ?? '';
    await changeVisits(items => {
      ensureFree(items, input.branchId, input.date, input.time);
      return [visit, ...items];
    });
    return receipt(visit, 'CONFIRMED');
  },
  rescheduleAppointment(id, staff, service, date, time) { return modify(id, { date, time }); },
  cancelAppointment(id) { return modify(id); },
  async getJournal() { return []; },
  async getJournalLog() { return []; },
  async getWorktime() { return []; },
};
