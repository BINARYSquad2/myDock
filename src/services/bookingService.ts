import {
  AppointmentRecordDto,
  BookingApiError,
  BookingService,
  BranchDto,
  CountryDto,
  CreateAppointmentInputDto,
  PatientSourceDto,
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

function asObject(value: unknown, context: string): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BookingApiError(
      'API_CONTRACT',
      `Ответ MyDoc имеет неверный формат (${context}).`
    );
  }
  return value as JsonObject;
}

function requiredString(
  value: unknown,
  field: string,
  allowNumber = false
): string {
  if (
    typeof value === 'string' &&
    value.trim().length > 0
  ) {
    return value.trim();
  }
  if (allowNumber && typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  throw new BookingApiError(
    'API_CONTRACT',
    `В ответе MyDoc отсутствует корректное поле «${field}».`
  );
}

function requiredNumber(value: unknown, field: string): number {
  const parsed = typeof value === 'number' ? value : Number.NaN;
  if (!Number.isFinite(parsed)) {
    throw new BookingApiError(
      'API_CONTRACT',
      `В ответе MyDoc отсутствует корректное поле «${field}».`
    );
  }
  return parsed;
}

function requiredArray(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new BookingApiError(
      'API_CONTRACT',
      `Ответ MyDoc не содержит список «${field}».`
    );
  }
  return value;
}

function apiErrorCode(status: number, message: string): BookingApiError['code'] {
  if (status === 401 || status === 403) return 'UNAUTHORIZED';
  if (status === 429) return 'API_ERROR';
  if (/занят|недоступ|свободн.*окн|окно мастера/i.test(message)) {
    return 'SLOT_TAKEN';
  }
  if (/обязател|должен|неверн|формат|иин|телефон|пациент/i.test(message)) {
    return 'VALIDATION_ERROR';
  }
  if (status >= 500) return 'API_UNAVAILABLE';
  return 'API_ERROR';
}

function userFacingError(code: BookingApiError['code'], message: string): string {
  if (code === 'UNAUTHORIZED') {
    return 'Доступ к MyDoc не авторизован. Нужна пользовательская сессия; общий ключ не хранится в приложении.';
  }
  if (code === 'API_UNAVAILABLE' && /upstream_request_failed|bad gateway/i.test(message)) {
    return 'MyDoc API временно недоступен. Попробуйте позже.';
  }
  if (code === 'API_ERROR' && /rate|too many|limit/i.test(message)) {
    return 'Слишком много запросов. Подождите и повторите попытку.';
  }
  return message;
}

function errorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return fallback;
  }
  const value = payload as JsonObject;
  for (const candidate of [value.Error, value.error, value.message]) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return fallback;
}

async function request(path: string, init?: RequestInit): Promise<unknown> {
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

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new BookingApiError(
      'API_CONTRACT',
      'Сервер вернул ответ, который не является JSON.'
    );
  }

  if (!response.ok) {
    const rawMessage = errorMessage(payload, `Ошибка сервера (${response.status}).`);
    const code = apiErrorCode(response.status, rawMessage);
    throw new BookingApiError(code, userFacingError(code, rawMessage));
  }

  const envelope = asObject(payload, 'envelope');
  if (typeof envelope.IsSuccess !== 'boolean') {
    throw new BookingApiError(
      'API_CONTRACT',
      'Ответ MyDoc не содержит корректный флаг IsSuccess.'
    );
  }
  if (!envelope.IsSuccess) {
    const rawMessage = errorMessage(envelope, 'MyDoc отклонил запрос.');
    const code = apiErrorCode(response.status, rawMessage);
    throw new BookingApiError(code, userFacingError(code, rawMessage));
  }
  if (!Object.prototype.hasOwnProperty.call(envelope, 'Data')) {
    throw new BookingApiError(
      'API_CONTRACT',
      'Ответ MyDoc не содержит поле Data.'
    );
  }

  return envelope.Data;
}

function toBranches(payload: unknown): BranchDto[] {
  return requiredArray(payload, 'Data').map((item) => {
    const value = asObject(item, 'branches[]');
    return {
      id: requiredString(value.id, 'branches[].id', true),
      name: requiredString(value.name, 'branches[].name'),
      address: typeof value.address === 'string' ? value.address : undefined,
    };
  });
}

function toServices(payload: unknown): ServiceDto[] {
  const data = asObject(payload, 'bookingservices.Data');
  return requiredArray(data.services, 'services').map((item) => {
    const value = asObject(item, 'services[]');
    const durationSeconds = requiredNumber(value.duration, 'services[].duration');
    return {
      id: requiredString(value.id, 'services[].id', true),
      branchId: requiredString(value.branch_id, 'services[].branch_id', true),
      title: requiredString(value.name, 'services[].name'),
      priceKzt: requiredNumber(value.cost, 'services[].cost'),
      durationMin: Math.ceil(durationSeconds / 60),
      durationSeconds,
    };
  });
}

function toStaff(
  payload: unknown,
  branchId: string,
  serviceId: string
): StaffDto[] {
  return requiredArray(payload, 'Data').map((item) => {
    const value = asObject(item, 'bookingstaff[]');
    return {
      id: requiredString(value.id, 'bookingstaff[].id', true),
      branchId,
      serviceId,
      fullName: requiredString(value.fullname, 'bookingstaff[].fullname'),
      roleTitle: typeof value.position === 'string' ? value.position : '',
    };
  });
}

function toCountries(payload: unknown): CountryDto[] {
  return requiredArray(payload, 'Data').map((item) => {
    const value = asObject(item, 'countries[]');
    return {
      id: requiredString(value.id, 'countries[].id', true),
      name: requiredString(value.name, 'countries[].name'),
      code: requiredString(value.code, 'countries[].code'),
      prefix: requiredString(value.prefix, 'countries[].prefix'),
    };
  });
}

function toPatientSources(payload: unknown): PatientSourceDto[] {
  return requiredArray(payload, 'Data').map((item) => {
    const value = asObject(item, 'patientsources[]');
    return {
      id: requiredString(value.id, 'patientsources[].id', true),
      name: requiredString(value.name, 'patientsources[].name'),
    };
  });
}

function parseTime(value: string, field: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) {
    throw new BookingApiError(
      'API_CONTRACT',
      `В ответе MyDoc неверный формат времени «${field}».`
    );
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    throw new BookingApiError(
      'API_CONTRACT',
      `В ответе MyDoc неверное время «${field}».`
    );
  }
  return hours * 3600 + minutes * 60;
}

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function toSlots(
  payload: unknown,
  requestedDate: string,
  durationSeconds: number
): SlotDto[] {
  const data = asObject(payload, 'bookingavailability.Data');
  const date = data.date === null
    ? requestedDate
    : requiredString(data.date, 'bookingavailability.Data.date');
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new BookingApiError(
      'API_CONTRACT',
      'У услуги отсутствует корректная длительность.'
    );
  }

  const windows = requiredArray(data.slots, 'slots');
  const slots: SlotDto[] = [];
  windows.forEach((item, index) => {
    const value = asObject(item, `slots[${index}]`);
    const startTime = requiredString(value.from_time, `slots[${index}].from_time`);
    const endTime = requiredString(value.to_time, `slots[${index}].to_time`);
    const start = parseTime(startTime, `slots[${index}].from_time`);
    const end = parseTime(endTime, `slots[${index}].to_time`);
    if (end <= start) {
      throw new BookingApiError(
        'API_CONTRACT',
        'В ответе MyDoc найден временной интервал с неверной границей.'
      );
    }
    for (let time = start; time + durationSeconds <= end; time += durationSeconds) {
      const formattedTime = formatTime(time);
      slots.push({
        id: `${date}T${formattedTime}`,
        date,
        time: formattedTime,
      });
    }
  });
  return slots;
}

function toAppointment(
  payload: unknown,
  fallback: Partial<AppointmentRecordDto> = {}
): AppointmentRecordDto {
  const data = asObject(payload, 'appointments.Data');
  const id =
    data.id === undefined && fallback.id
      ? fallback.id
      : requiredString(data.id, 'appointments.Data.id', true);
  const statusValue = data.status;
  const status = statusValue === 0 ||
    statusValue === '0' ||
    (typeof statusValue === 'string' && /cancel/i.test(statusValue))
    ? 'CANCELLED'
    : fallback.status ?? 'CONFIRMED';
  return {
    id,
    branchName: fallback.branchName ?? '',
    serviceTitle: fallback.serviceTitle ?? '',
    staffName: fallback.staffName ?? '',
    date: typeof data.day === 'string'
      ? data.day
      : fallback.date ?? '',
    time: typeof data.time_from === 'string'
      ? data.time_from
      : fallback.time ?? '',
    patientFullName: fallback.patientFullName ?? '',
    status,
  };
}

function toApiId(value: string, field: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new BookingApiError(
      'VALIDATION_ERROR',
      `Некорректный идентификатор ${field}.`
    );
  }
  return id;
}

function toDateOfBirthApiFormat(value: string): string {
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(value)) return value;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    throw new BookingApiError(
      'VALIDATION_ERROR',
      'Дата рождения должна быть в формате ДД.ММ.ГГГГ.'
    );
  }
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export class ApiBookingService implements BookingService {
  async getBranches(): Promise<BranchDto[]> {
    return toBranches(await request('/branches'));
  }

  async getServices(branchId: string): Promise<ServiceDto[]> {
    const query = `branch_id=${encodeURIComponent(branchId)}`;
    return toServices(await request(`/bookingservices?${query}`));
  }

  async getStaff(branchId: string, serviceId: string): Promise<StaffDto[]> {
    const query = [
      `branch_id=${encodeURIComponent(branchId)}`,
      `service_ids=${encodeURIComponent(serviceId)}`,
    ].join('&');
    return toStaff(await request(`/bookingstaff?${query}`), branchId, serviceId);
  }

  async getCountries(): Promise<CountryDto[]> {
    return toCountries(await request('/countries?limit=100'));
  }

  async getPatientSources(): Promise<PatientSourceDto[]> {
    return toPatientSources(await request('/patientsources?limit=100'));
  }

  async getSlots(
    branchId: string,
    serviceId: string,
    staffId: string,
    date: string,
    durationSeconds: number
  ): Promise<SlotDto[]> {
    const query = [
      `branch_id=${encodeURIComponent(branchId)}`,
      `service_ids=${encodeURIComponent(serviceId)}`,
      `staff_id=${encodeURIComponent(staffId)}`,
      `datetime=${encodeURIComponent(date)}`,
    ].join('&');
    return toSlots(
      await request(`/bookingavailability?${query}`),
      date,
      durationSeconds
    );
  }

  async createAppointment(
    input: CreateAppointmentInputDto
  ): Promise<AppointmentRecordDto> {
    const phone = input.patient.phone.replace(/\D/g, '');
    const body = {
      branch_id: toApiId(input.branchId, 'филиала'),
      master_id: toApiId(input.staffId, 'специалиста'),
      service_ids: input.serviceId,
      day: input.date,
      time_from: input.time,
      country_id: toApiId(input.countryId, 'страны'),
      source: toApiId(input.sourceId, 'источника пациента'),
      cl_name: input.patient.fullName.trim(),
      cl_dob: toDateOfBirthApiFormat(input.patient.birthDate),
      cl_sex: input.patient.sex,
      cl_phone: phone,
      cl_resident: 1,
      cl_iin: input.patient.iin.replace(/\D/g, ''),
    };
    const payload = await request('/appointments', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return toAppointment(payload, {
      branchName: input.branchName,
      serviceTitle: input.serviceTitle,
      staffName: input.staffName,
      date: input.date,
      time: input.time,
      patientFullName: input.patient.fullName,
    });
  }

  async rescheduleAppointment(
    appointmentId: string,
    staffId: string,
    serviceId: string,
    date: string,
    time: string
  ): Promise<AppointmentRecordDto> {
    const payload = await request(
      `/appointments/${encodeURIComponent(appointmentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          day: date,
          time_from: time,
          master_id: toApiId(staffId, 'специалиста'),
          service_ids: serviceId,
        }),
      }
    );
    return toAppointment(payload, { id: appointmentId, status: 'RESCHEDULED' });
  }

  async cancelAppointment(appointmentId: string): Promise<AppointmentRecordDto> {
    const payload = await request(
      `/appointments/${encodeURIComponent(appointmentId)}`,
      { method: 'DELETE' }
    );
    return toAppointment(payload, { id: appointmentId, status: 'CANCELLED' });
  }
}

export const bookingService: BookingService = new ApiBookingService();
