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
        clinics: [
          {
            id: '1',
            name: 'Тестовый центр №1',
            address: 'Алматы, ул. Абая, 10',
            services: ['Первичная консультация', 'Повторная консультация', 'Медицинская справка'],
            doctors: ['Алия Иванова', 'Нурлан Садыков'],
          },
          {
            id: '2',
            name: 'Тестовый центр №2',
            address: 'Алматы, ул. Достык, 42',
            services: ['Консультация терапевта', 'УЗИ'],
            doctors: ['Алия Иванова'],
          },
        ],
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
      clinics: [
        {
          id: '1',
          name: 'Тестовый центр №1',
          address: 'Алматы, ул. Абая, 10',
          services: ['Консультация терапевта', 'УЗИ брюшной полости'],
          doctors: ['Алия Иванова', 'Нурлан Садыков'],
        },
        {
          id: '2',
          name: 'Тестовый центр №2',
          address: 'Алматы, ул. Достык, 42',
          services: ['Консультация кардиолога', 'Общий анализ'],
          doctors: ['Марина Петрова'],
        },
      ],
      services: [],
    };
  }

  async getVisits(_role: Role): Promise<ProfileVisit[]> {
    return [
      {
        id: '266736',
        status: 'upcoming',
        branchId: '1',
        serviceId: '10',
        staffId: '222',
        durationSeconds: 1800,
        date: '18.12.2026',
        time: '10:30',
        doctor: 'Иванова Алия Сериковна',
        service: 'Консультация терапевта',
        clinic: 'Тестовый центр №1',
        address: 'Алматы, ул. Абая, 10',
      },
      {
        id: '265901',
        status: 'completed',
        branchId: '2',
        serviceId: '11',
        staffId: '243',
        durationSeconds: 1800,
        date: '02.12.2026',
        time: '14:00',
        doctor: 'Садыков Нурлан Ермекович',
        service: 'Консультация кардиолога',
        clinic: 'Тестовый центр №2',
        address: 'Алматы, ул. Достык, 42',
      },
    ];
  }

  async getDocuments(_role: Role): Promise<ProfileDocument[]> {
    return [
      { id: 'DOC-1', category: 'protocol', title: 'Протокол первичного приёма', date: '02.12.2026', clinic: 'Тестовый центр №2' },
      { id: 'DOC-2', category: 'analysis', title: 'Результаты общего анализа крови', date: '01.12.2026', clinic: 'Тестовый центр №1' },
      { id: 'DOC-3', category: 'certificate', title: 'Справка временной нетрудоспособности', date: '28.11.2026', clinic: 'Тестовый центр №1' },
    ];
  }

  async getNotifications(_role: Role): Promise<ProfileNotification[]> {
    return [
      { id: 'N-1', title: 'Запись подтверждена', text: 'Приём назначен на 18 декабря в 10:30.', date: '12.12.2026 15:20', read: false },
      { id: 'N-2', title: 'Документ готов', text: 'В личном кабинете доступен протокол приёма.', date: '02.12.2026 16:10', read: false },
      { id: 'N-3', title: 'Напоминание о приёме', text: 'Приём состоится через 48 часов.', date: '10.12.2026 10:00', read: true },
    ];
  }
}

export const demoProfileService: ProfileService = new DemoProfileService();

class UnavailableProfileService implements ProfileService {
  private unavailable(): Error {
    return new Error(
      'Профиль MyDoc пока недоступен: пользовательская авторизация и API профиля не подключены.'
    );
  }

  getProfile(_role: Role): Promise<ProfileUser> {
    return Promise.reject(this.unavailable());
  }

  getVisits(_role: Role): Promise<ProfileVisit[]> {
    return Promise.reject(this.unavailable());
  }

  getDocuments(_role: Role): Promise<ProfileDocument[]> {
    return Promise.reject(this.unavailable());
  }

  getNotifications(_role: Role): Promise<ProfileNotification[]> {
    return Promise.reject(this.unavailable());
  }
}

export const profileService: ProfileService =
  process.env.EXPO_PUBLIC_ENABLE_DEMO_PROFILE === 'true'
    ? demoProfileService
    : new UnavailableProfileService();

export const profileDataMode =
  process.env.EXPO_PUBLIC_ENABLE_DEMO_PROFILE === 'true'
    ? 'demo'
    : 'unavailable';
