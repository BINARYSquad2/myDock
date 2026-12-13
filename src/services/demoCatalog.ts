import { examplePlan } from './carePlan';
import { getAlmatyDateIso, isPastAlmatySlot } from '../utils/almatyTime';
import type { ProfileVisit } from '../types/profile';

export const doctor = 'Алия Сериковна Иванова';
export const clinics = [
  { id: '1', name: 'Тестовый центр №1', address: 'Алматы, ул. Абая, 10',
    services: ['Первичная консультация', 'Повторная консультация', 'УЗИ почек'], doctors: [doctor] },
  { id: '2', name: 'Тестовый центр №2', address: 'Алматы, ул. Достык, 42',
    services: ['Консультация терапевта', 'Медицинская справка', 'Общий анализ крови'], doctors: [doctor] },
];

export function servicesFor(branchId: string) {
  return (clinics.find(c => c.id === branchId)?.services ?? []).map((title, i) => ({
    id: branchId + i, branchId, title, categoryId: '1', priceKzt: (i ? 5000 : 8500) + Number(branchId) * 500,
    durationMin: 30, durationSeconds: 1800,
  }));
}

export function followUpService(visit: ProfileVisit) {
  const services = servicesFor(visit.branchId);
  return services.find(item => item.title.includes('Повторная'))?.id ??
    services.find(item => item.title.includes('Консультация'))?.id ?? visit.serviceId;
}

export function initialVisits(): ProfileVisit[] {
  const afternoon = isPastAlmatySlot(getAlmatyDateIso(), '15:00') ? 1 : 0;
  return clinics.flatMap(c => [true, false].map((past): ProfileVisit => ({
    id: 'demo-' + c.id + (past ? '-history' : '-next'),
    status: past ? 'completed' : 'upcoming',
    branchId: c.id, staffId: '222', serviceId: c.id + '0', durationSeconds: 1800,
    date: getAlmatyDateIso(past ? (c.id === '1' ? -1 : -7) : (c.id === '1' ? 1 : afternoon)).split('-').reverse().join('.'),
    time: c.id === '1' ? '10:30' : '15:00',
    doctor, clinic: c.name, service: c.services[0], address: c.address,
    protocol: past ? { template: 'Консультация', findings: 'Проведён плановый осмотр. Тестовый пример.',
      plan: c.id === '1' ? examplePlan : 'Обсудить результаты обследования на следующем приёме.' } : undefined,
  })));
}
