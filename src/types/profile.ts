import type { Role } from '../screens/types';

export interface ProfileClinic {
  id: string;
  name: string;
  address: string;
  services: string[];
  doctors: string[];
}

export interface ProfileVisit {
  patientId?: string;
  readOnly?: boolean;
  journalState?: string;
  id: string;
  status: 'upcoming' | 'completed' | 'cancelled';
  branchId: string;
  serviceId: string;
  staffId: string;
  protocol?: { template: string; findings: string; plan: string; start?: string };
  completedTasks?: string[];
  reminders?: Record<string, string>;
  question?: string;
  moved?: boolean;
  durationSeconds: number;
  date: string;
  time: string;
  doctor: string;
  service: string;
  clinic: string;
  address: string;
}

export interface ProfileDocument {
  id: string;
  category: 'protocol' | 'analysis' | 'certificate' | 'conclusion' | 'recommendation';
  title: string;
  date: string;
  clinic: string;
}

export interface ProfileNotification {
  id: string;
  title: string;
  text: string;
  date: string;
  read: boolean;
}

export interface ProfileUser {
  id: string;
  fullName: string;
  phone: string;
  role: Role;
  photoUrl?: string;
  birthDate?: string;
  sex?: string;
  iinMasked?: string;
  accountConfirmed: boolean;
  position?: string;
  specialization?: string;
  rating?: number;
  reviewsCount?: number;
  clinics: ProfileClinic[];
  services: string[];
}

export interface ProfileService {
  getProfile(role: Role): Promise<ProfileUser>;
  getVisits(role: Role): Promise<ProfileVisit[]>;
  getDocuments(role: Role): Promise<ProfileDocument[]>;
  getNotifications(role: Role): Promise<ProfileNotification[]>;
}
