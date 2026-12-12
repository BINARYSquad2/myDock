export interface BranchDto {
  id: string;
  name: string;
  address: string;
}

export interface ServiceDto {
  id: string;
  branchId: string;
  title: string;
  priceKzt: number;
  durationMin: number;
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

export interface PatientInputDto {
  iin: string;
  fullName: string;
  phone: string;
}

export interface CreateAppointmentInputDto {
  branchId: string;
  serviceId: string;
  staffId: string;
  slotId: string;
  date: string;
  time: string;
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
  | 'VALIDATION_ERROR';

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
  getSlots(branchId: string, serviceId: string, staffId: string, date: string): Promise<SlotDto[]>;
  createAppointment(input: CreateAppointmentInputDto): Promise<AppointmentRecordDto>;
  rescheduleAppointment(appointmentId: string, newSlotId: string, date: string, time: string): Promise<AppointmentRecordDto>;
  cancelAppointment(appointmentId: string): Promise<AppointmentRecordDto>;
}