export interface BranchDto {
  id: string;
  name: string;
  address?: string;
}

export interface ServiceDto {
  id: string;
  branchId: string;
  title: string;
  priceKzt: number;
  durationMin: number;
  durationSeconds: number;
}

export interface StaffDto {
  id: string;
  branchId: string;
  serviceId: string;
  fullName: string;
  roleTitle: string;
}

export interface SlotDto {
  id: string;
  date: string; // YYYY-MM-DD (Asia/Almaty)
  time: string; // HH:mm (Asia/Almaty)
  isPast?: boolean;
}

export interface CountryDto {
  id: string;
  name: string;
  code: string;
  prefix: string;
}

export interface PatientSourceDto {
  id: string;
  name: string;
}

export interface PatientInputDto {
  iin: string;
  fullName: string;
  phone: string;
  birthDate: string;
  sex: '0' | '1';
}

export interface CreateAppointmentInputDto {
  branchId: string;
  serviceId: string;
  staffId: string;
  date: string;
  time: string;
  countryId: string;
  sourceId: string;
  branchName: string;
  serviceTitle: string;
  staffName: string;
  patient: PatientInputDto;
}

export interface AppointmentRecordDto {
  id: string;
  branchName: string;
  serviceTitle: string;
  staffName: string;
  date: string;
  time: string;
  patientFullName: string;
  status: 'CONFIRMED' | 'RESCHEDULED' | 'CANCELLED';
}

export type BookingErrorCode =
  | 'SLOT_TAKEN'
  | 'UNAUTHORIZED'
  | 'NETWORK_ERROR'
  | 'API_UNAVAILABLE'
  | 'EMPTY_DATA'
  | 'VALIDATION_ERROR'
  | 'API_CONTRACT'
  | 'API_ERROR';

export class BookingApiError extends Error {
  code: BookingErrorCode;
  constructor(code: BookingErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface BookingService {
  getBranches(): Promise<BranchDto[]>;
  getServices(branchId: string): Promise<ServiceDto[]>;
  getStaff(branchId: string, serviceId: string): Promise<StaffDto[]>;
  getCountries(): Promise<CountryDto[]>;
  getPatientSources(): Promise<PatientSourceDto[]>;
  getSlots(branchId: string, serviceId: string, staffId: string, date: string, durationSeconds: number): Promise<SlotDto[]>;
  createAppointment(input: CreateAppointmentInputDto): Promise<AppointmentRecordDto>;
  rescheduleAppointment(
    appointmentId: string,
    staffId: string,
    serviceId: string,
    date: string,
    time: string,
  ): Promise<AppointmentRecordDto>;
  cancelAppointment(appointmentId: string): Promise<AppointmentRecordDto>;
}