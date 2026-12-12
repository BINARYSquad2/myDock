import {
  AppointmentRecordDto,
  BookingApiError,
  BookingService,
  BranchDto,
  CreateAppointmentInputDto,
  ServiceDto,
  SlotDto,
  StaffDto,
} from '../types/booking';

const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  process.env.EXPO_PUBLIC_BOOKING_API_URL ||
  ''
).replace(/\/$/, '');

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonObject
    : {};
}

function getString(value: unknown, fallback = ''): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : fallback;
}

function getArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const object = asObject(value);
  for (const key of ['data', 'items', 'results']) {
    if (Array.isArray(object[key])) return object[key] as unknown[];
  }
  return [];
}

function getErrorCode(status: number): 'UNAUTHORIZED' | 'API_UNAVAILABLE' {
  if (status === 401 || status === 403) return 'UNAUTHORIZED';
  return 'API_UNAVAILABLE';
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE_URL) {
    throw new BookingApiError(
      'API_UNAVAILABLE',
      'Адрес backend API не настроен.'
    );
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...init?.headers,
      },
    });
  } catch {
    throw new BookingApiError(
      'NETWORK_ERROR',
      'Не удалось подключиться к серверу. Проверьте интернет-соединение.'
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const object = asObject(payload);
    const message = getString(object.Error || object.message || object.error);
    throw new BookingApiError(
      getErrorCode(response.status),
      message || 'Сервис временно недоступен.'
    );
  }

  const envelope = asObject(payload);
  if ('IsSuccess' in envelope) {
    if (envelope.IsSuccess !== true) {
      throw new BookingApiError(
        getErrorCode(response.status),
        getString(envelope.Error) || 'MY-DOC не выполнил запрос.'
      );
    }
    if (!('Data' in envelope)) {
      throw new BookingApiError(
        'API_UNAVAILABLE',
        'MY-DOC вернул ответ без данных.'
      );
    }
    return envelope.Data as T;
  }

  return payload as T;
}

function toBranches(payload: unknown): BranchDto[] {
  return getArray(payload).map((item) => {
    const value = asObject(item);
    return {
      id: getString(value.id),
      name: getString(value.name || value.title),
      address: getString(value.address || value.location),
    };
  });
}

function toServices(payload: unknown): ServiceDto[] {
  return getArray(payload).map((item) => {
    const value = asObject(item);
    const price = Number(value.priceKzt ?? value.price ?? 0);
    const duration = Number(value.durationMin ?? value.duration ?? 0);
    return {
      id: getString(value.id),
      branchId: getString(value.branchId || value.branch_id),
      title: getString(value.title || value.name),
      priceKzt: Number.isFinite(price) ? price : 0,
      durationMin: Number.isFinite(duration) ? duration : 0,
    };
  });
}

function toStaff(payload: unknown): StaffDto[] {
  return getArray(payload).map((item) => {
    const value = asObject(item);
    return {
      id: getString(value.id),
      branchId: getString(value.branchId || value.branch_id),
      serviceId: getString(value.serviceId || value.service_id),
      fullName: getString(value.fullName || value.name || value.full_name),
      roleTitle: getString(value.roleTitle || value.position || value.role),
    };
  });
}

function toSlots(payload: unknown): SlotDto[] {
  return getArray(payload).map((item) => {
    const value = asObject(item);
    return {
      id: getString(value.id),
      date: getString(value.date),
      time: getString(value.time),
      isPast: typeof value.isPast === 'boolean' ? value.isPast : undefined,
    };
  });
}

function toAppointment(payload: unknown): AppointmentRecordDto {
  const value = asObject(payload);
  const data = asObject(value.data || value.appointment || value);
  const status = getString(data.status).toUpperCase();
  return {
    id: getString(data.id),
    branchName: getString(data.branchName || data.branch_name),
    serviceTitle: getString(data.serviceTitle || data.service_title),
    staffName: getString(data.staffName || data.staff_name),
    date: getString(data.date),
    time: getString(data.time),
    patientFullName: getString(data.patientFullName || data.patient_full_name),
    status: status === 'RESCHEDULED'
      ? 'RESCHEDULED'
      : status === 'CANCELLED'
        ? 'CANCELLED'
        : 'CONFIRMED',
  };
}

export class ApiBookingService implements BookingService {
  async getBranches(): Promise<BranchDto[]> {
    return toBranches(await request<unknown>('/branches'));
  }

  async getServices(branchId: string): Promise<ServiceDto[]> {
    return toServices(await request<unknown>(
      `/bookingservices?branch_id=${encodeURIComponent(branchId)}`
    ));
  }

  async getStaff(branchId: string, serviceId: string): Promise<StaffDto[]> {
    return toStaff(await request<unknown>(
      `/bookingstaff?branch_id=${encodeURIComponent(branchId)}&service_id=${encodeURIComponent(serviceId)}`
    ));
  }

  async getSlots(
    branchId: string,
    serviceId: string,
    staffId: string,
    date: string
  ): Promise<SlotDto[]> {
    const query = [
      `branch_id=${encodeURIComponent(branchId)}`,
      `service_id=${encodeURIComponent(serviceId)}`,
      `staff_id=${encodeURIComponent(staffId)}`,
      `date=${encodeURIComponent(date)}`,
    ].join('&');
    return toSlots(await request<unknown>(`/bookingavailability?${query}`));
  }

  async createAppointment(input: CreateAppointmentInputDto): Promise<AppointmentRecordDto> {
    return toAppointment(await request<unknown>('/appointments', {
      method: 'POST',
      body: JSON.stringify(input),
    }));
  }

  async rescheduleAppointment(
    appointmentId: string,
    newSlotId: string,
    date: string,
    time: string
  ): Promise<AppointmentRecordDto> {
    return toAppointment(await request<unknown>(
      `/appointments/${encodeURIComponent(appointmentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          slotId: newSlotId,
          date,
          time,
        }),
      }
    ));
  }

  async cancelAppointment(appointmentId: string): Promise<AppointmentRecordDto> {
    return toAppointment(await request<unknown>(
      `/appointments/${encodeURIComponent(appointmentId)}`,
      { method: 'DELETE' }
    ));
  }
}

export const bookingService: BookingService = new ApiBookingService();
