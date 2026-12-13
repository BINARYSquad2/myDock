import { loadVisits } from './mobileRecords';
import { getSessionUser } from './authService';
import { getBookingService } from './bookingService';
import { clinics } from './demoCatalog';
import { getSavedAppointments } from './appointmentStore';
import type { Role } from '../screens/types';
import type {
  ProfileDocument,
  ProfileNotification,
  ProfileService,
  ProfileUser,
  ProfileVisit,
} from '../types/profile';

class DemoProfileService implements ProfileService {
  async getProfile(role: Role): Promise<ProfileUser> {
    if (role === 'doctor') {
      return {
        id: 'DR-222',
        fullName: 'Алия Сериковна Иванова',
        phone: '+7 777 123 45 67',
        role,
        birthDate: '1988-04-12',
        sex: 'Женский',
        accountConfirmed: true,
        position: 'Врач-терапевт',
        specialization: 'Терапия',
        rating: 4.9,
        reviewsCount: 128,
        clinics,
        services: ['Первичная консультация', 'Повторная консультация', 'Медицинская справка'],
      };
    }

    return {
      id: '12345',
      fullName: 'Иван Иванов',
      phone: '+7 777 123 45 67',
      birthDate: '1990-05-15',
      sex: 'Мужской',
      iinMasked: '900515••••23',
      role,
      accountConfirmed: true,
      clinics,
      services: [],
    };
  }

  async getVisits(_role: Role): Promise<ProfileVisit[]> {
    return [];
  }

  async getDocuments(_role: Role): Promise<ProfileDocument[]> {
    return (await getSavedAppointments()).filter(v => v.protocol).map(v => ({
      id: v.id, category: 'protocol', title: v.service, date: v.date, clinic: v.clinic,
    }));
  }

  async getNotifications(_role: Role): Promise<ProfileNotification[]> {
    return (await getSavedAppointments()).map(v => ({
      id: v.id, title: v.protocol ? 'Протокол готов' : v.status === 'cancelled' ? 'Запись отменена' : v.moved ? 'Запись перенесена' : 'Запись подтверждена',
      text: v.clinic + ' · ' + v.service, date: v.date + ' · ' + v.time, read: false,
    }));
  }
}

export const demoProfileService: ProfileService = new DemoProfileService();

export const profileService: ProfileService = {
  async getProfile(role) {
    const user = getSessionUser();
    if (!user || user.role !== role) throw new Error('Войдите заново');
    const allowed = (process.env.EXPO_PUBLIC_TEST_BRANCH_IDS ?? '').split(',').map((id: string) => id.trim());
    const branches = await getBookingService().getBranches();
    return {
      id: role === 'doctor' ? process.env.EXPO_PUBLIC_TEST_DOCTOR_ID || '—' : '—',
      fullName: role === 'doctor' ? 'Тестовый врач' : 'Тестовый пациент',
      phone: user.phone, role, accountConfirmed: false, services: [],
      clinics: branches.filter(c => role === 'patient' || allowed.includes(c.id))
        .map(c => ({ ...c, address: c.address ?? '', services: [], doctors: [] })),
    };
  },
  async getVisits(role) { return role === 'patient' ? loadVisits() : []; },
  async getDocuments() { return []; },
  async getNotifications() { return []; },
};

export const profileDataMode = process.env.EXPO_PUBLIC_ENABLE_DEMO_PROFILE === 'true' ? 'demo' : 'api';
