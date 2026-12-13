import { serviceTitle } from './catalog';
import {
  AppointmentRecordDto,
  BookingApiError,
  BookingService,
  BranchDto,
  CountryDto,
  CreateAppointmentInputDto,
  JournalRecordDto,
  JournalLogDto,
  PatientSourceDto,
  ServiceDto,
  SlotDto,
  StaffDto,
  WorktimeDto,
} from '../types/booking';
import { demoBooking } from './demoBooking';
import { getAuthToken, isDemo } from './authService';

import { API_BASE_URL, testStand } from './apiBase';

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
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value)
        : Number.NaN;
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
    return 'Сессия недействительна или истекла. Войдите снова.';
  }
  if (code === 'API_UNAVAILABLE' && /gateway_offline|records_unavailable|incomplete_records|upstream_request_failed|bad gateway/i.test(message)) {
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

// Cache only directory data. Availability and medical records are always fresh.
const directory = new Map<string, { until: number; result: Promise<unknown> }>();
let directorySession: string | null = null;

export function clearDirectory() {
  directory.clear();
  directorySession = null;
}

export async function request(path: string, init?: RequestInit): Promise<unknown> {
  const token = getAuthToken();
  if (directorySession !== token) {
    clearDirectory();
    directorySession = token;
  }
  const read = !init?.method;
  const cacheable = read && /^\/(branches|bookingservices|bookingstaff|countries|patientsources)(?:\?|$)/.test(path);
  const cached = directory.get(path);
  if (cacheable && cached && cached.until > Date.now()) return cached.result;
  const result = (async () => {
    try {
      return await requestOnce(path, init);
    } catch (error) {
      if (!read || !(error instanceof BookingApiError) ||
          !['NETWORK_ERROR', 'API_UNAVAILABLE'].includes(error.code)) throw error;
      await new Promise(resolve => setTimeout(resolve, 700));
      if (token !== getAuthToken()) throw error;
      return requestOnce(path, init);
    }
  })();
  if (cacheable) {
    directory.set(path, { result, until: Date.now() + 5 * 60000 });
    result.catch(() => {
      if (directory.get(path)?.result === result) directory.delete(path);
    });
  }
  return result;
}

async function requestOnce(path: string, init?: RequestInit): Promise<unknown> {
  if (!API_BASE_URL) {
    throw new BookingApiError(
      'API_UNAVAILABLE',
      'Адрес backend API не настроен.'
    );
  }

  const authToken = getAuthToken();
  let response: Response;
  let payload: unknown;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), init?.method ? 30000 : 14000);
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(authToken ? { Authorization: authToken } : {}),
        ...init?.headers,
      },
    });
    payload = await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new BookingApiError('API_CONTRACT', 'Не удалось прочитать ответ сервера.');
    }
    throw new BookingApiError('NETWORK_ERROR', init?.method
      ? 'Ответ не получен. Проверьте статус в клинике перед повторной отправкой.'
      : 'Связь прервалась. Проверьте интернет и повторите попытку.');
  } finally {
    clearTimeout(timeout);
  }
  if (authToken !== getAuthToken()) throw new BookingApiError('UNAUTHORIZED', 'Сессия завершена.');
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
      categoryId: typeof value.cat_id === 'number' || typeof value.cat_id === 'string'
        ? String(value.cat_id)
        : '',
      title: serviceTitle(requiredString(value.name, 'services[].name')),
      priceKzt: requiredNumber(value.cost, 'services[].cost'),
      durationMin: Math.ceil(durationSeconds / 60),
      durationSeconds,
    };
  });
}

function toStaff(
  payload: unknown,
  branchId: string,
  serviceId = ''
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
      prefix: requiredString(value.prefix, 'countries[].prefix', true),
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

  if (date !== requestedDate || data.date === null) return [];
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

function toWorktime(payload: unknown): WorktimeDto[] {
  return requiredArray(payload, 'Data').map((item, index) => {
    const value = asObject(item, `worktime[${index}]`);
    return {
      id: requiredString(value.id, `worktime[${index}].id`, true),
      branchId: requiredString(value.branch_id, `worktime[${index}].branch_id`, true),
      day: requiredNumber(value.day, `worktime[${index}].day`),
      docId: requiredString(value.doc_id, `worktime[${index}].doc_id`, true),
      timeFrom: requiredNumber(value.time_from, `worktime[${index}].time_from`),
      timeTo: requiredNumber(value.time_to, `worktime[${index}].time_to`),
      userId: requiredString(value.user_id, `worktime[${index}].user_id`, true),
      dateAdded: requiredNumber(value.date_added, `worktime[${index}].date_added`),
      isStaff: Number(value.is_staff) === 1,
    };
  });
}

function toJournal(payload: unknown): JournalRecordDto[] {
  return requiredArray(payload, 'Data').map((item, index) => {
    const value = asObject(item, `journal[${index}]`);
    const rawDetails = requiredArray(value.details, `journal[${index}].details`);
    const details = rawDetails.map((detail, detailIndex) => {
      const detailValue = asObject(detail, `journal[${index}].details[${detailIndex}]`);
      const detailStatus: 0 | 1 =
        Number(detailValue.detail_status) === 0 ? 0 : 1;
      return {
        detailId: requiredString(
          detailValue.detail_id,
          `journal[${index}].details[${detailIndex}].detail_id`,
          true
        ),
        serviceId: requiredString(
          detailValue.service_id,
          `journal[${index}].details[${detailIndex}].service_id`,
          true
        ),
        cost: requiredNumber(detailValue.cost, `journal[${index}].details[${detailIndex}].cost`),
        serviceCost: requiredNumber(
          detailValue.serv_cost,
          `journal[${index}].details[${detailIndex}].serv_cost`
        ),
        salaryValue: requiredNumber(
          detailValue.sal_value,
          `journal[${index}].details[${detailIndex}].sal_value`
        ),
        durationSeconds: requiredNumber(
          detailValue.duration,
          `journal[${index}].details[${detailIndex}].duration`
        ),
        detailStatus,
      };
    });
    const recordStatus = Number(value.rec_status) === 0 ? 0 : 1;
    return {
      id: requiredString(value.id, `journal[${index}].id`, true),
      patientId: requiredString(value.patient_id, `journal[${index}].patient_id`, true),
      dateAdded: requiredNumber(value.dateadd, `journal[${index}].dateadd`),
      day: requiredNumber(value.day, `journal[${index}].day`),
      timeFrom: requiredNumber(value.timefrom, `journal[${index}].timefrom`),
      timeTo: requiredNumber(value.timeto, `journal[${index}].timeto`),
      sendNotice: Number(value.send_notice) === 1,
      comment: typeof value.comment === 'string' ? value.comment : '',
      masterId: requiredString(value.master_id, `journal[${index}].master_id`, true),
      status: requiredNumber(value.status, `journal[${index}].status`),
      recordStatus,
      token: typeof value.token === 'string' ? value.token : '',
      branchId: requiredString(value.branch_id, `journal[${index}].branch_id`, true),
      source: requiredNumber(value.reg_from ?? value['reg_from '], `journal[${index}].reg_from`),
      lastUpdateTime:
        typeof value.last_update_time === 'string' ? value.last_update_time : '',
      details,
    };
  });
}

function toJournalLog(payload: unknown): JournalLogDto[] {
  return requiredArray(payload, 'Data').map((item, index) => {
    const value = asObject(item, `journaldatalog[${index}]`);
    const operationType = Number(value.operation_type);
    if (operationType !== 14 && operationType !== 15 && operationType !== 16) {
      throw new BookingApiError(
        'API_CONTRACT',
        `journaldatalog[${index}] содержит неизвестный тип операции.`
      );
    }
    const rawData = requiredArray(value.data, `journaldatalog[${index}].data`);
    const data = rawData.map((entry, dataIndex) => {
      const dataValue = asObject(entry, `journaldatalog[${index}].data[${dataIndex}]`);
      return {
        patientId: requiredNumber(dataValue.v1, `journaldatalog.data.v1`),
        day: requiredNumber(dataValue.v2, `journaldatalog.data.v2`),
        timeFrom: requiredNumber(dataValue.v3, `journaldatalog.data.v3`),
        timeTo: requiredNumber(dataValue.v4, `journaldatalog.data.v4`),
        durationSeconds: requiredNumber(dataValue.v5, `journaldatalog.data.v5`),
        comment: typeof dataValue.v6 === 'string' ? dataValue.v6 : '',
        color: typeof dataValue.v7 === 'string' ? dataValue.v7 : '',
        masterId: requiredNumber(dataValue.v8, `journaldatalog.data.v8`),
        status: requiredNumber(dataValue.v9, `journaldatalog.data.v9`),
        sendNotice: requiredNumber(dataValue.v10, `journaldatalog.data.v10`),
        legalRepresentative:
          typeof dataValue.v11 === 'string' ? dataValue.v11 : '',
        source: requiredNumber(dataValue.v12, `journaldatalog.data.v12`),
      };
    });
    return {
      id: requiredString(value.id, `journaldatalog[${index}].id`, true),
      journalId: requiredString(value.jr_id, `journaldatalog[${index}].jr_id`, true),
      authorId: requiredString(value.author_id, `journaldatalog[${index}].author_id`, true),
      operationType,
      operationDate: requiredNumber(
        value.operation_date,
        `journaldatalog[${index}].operation_date`
      ),
      branchId: requiredString(
        value.branch_id,
        `journaldatalog[${index}].branch_id`,
        true
      ),
      data,
    };
  });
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

  async getServices(branchId: string, staffId?: string): Promise<ServiceDto[]> {
    const query = `branch_id=${encodeURIComponent(branchId)}` + (staffId ? '&staff_id=' + encodeURIComponent(staffId) : '');
    return toServices(await request(`/bookingservices?${query}`));
  }

  async getStaff(branchId: string, serviceId?: string): Promise<StaffDto[]> {
    const params = [`branch_id=${encodeURIComponent(branchId)}`];
    if (serviceId) {
      params.push(`service_ids=${encodeURIComponent(serviceId)}`);
    }
    const query = params.join('&');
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
    durationSeconds: number,
    onDates?: (dates: string[]) => void
  ): Promise<SlotDto[]> {
    const query = [
      `branch_id=${encodeURIComponent(branchId)}`,
      `service_ids=${encodeURIComponent(serviceId)}`,
      `staff_id=${encodeURIComponent(staffId)}`,
      `datetime=${encodeURIComponent(date)}`,
    ].join('&');
    const data = asObject(await request(`/bookingavailability?${query}`), 'bookingavailability');
    const dates = Array.isArray(data.available_dates) ? data.available_dates : [];
    onDates?.(dates.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort());
    return toSlots(data, date, durationSeconds);
  }

  async getWorktime(params: {
    branchId: string;
    userId: string;
    day: number;
  }): Promise<WorktimeDto[]> {
    const query = [
      `branch_id=${encodeURIComponent(params.branchId)}`,
      `user_id=${encodeURIComponent(params.userId)}`,
      `day=${encodeURIComponent(String(params.day))}`,
      'limit=100',
    ].join('&');
    return toWorktime(await request(`/worktime?${query}`));
  }

  async getJournal(params: {
    branchId: string;
    masterId: string;
    day: string;
  }): Promise<JournalRecordDto[]> {
    const query = [
      `branch_id=${encodeURIComponent(params.branchId)}`,
      `master_id=${encodeURIComponent(params.masterId)}`,
      `day=${encodeURIComponent(params.day)}`,
      `rec_status=1`,
      'limit=100',
    ].join('&');
    return toJournal(await request(`/journal?${query}`));
  }

  async getJournalLog(params: {
    branchId: string;
    authorId?: string;
    journalId?: string;
    operationDateFrom: number;
  }): Promise<JournalLogDto[]> {
    const query = [
      `branch_id=${encodeURIComponent(params.branchId)}`,
      `operation_date_from=${encodeURIComponent(String(params.operationDateFrom))}`,
      'limit=100',
    ];
    if (params.authorId) {
      query.push(`author_id=${encodeURIComponent(params.authorId)}`);
    }
    if (params.journalId) {
      query.push(`jr_id=${encodeURIComponent(params.journalId)}`);
    }
    return toJournalLog(await request(`/journaldatalog?${query.join('&')}`));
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
      ...(testStand ? {} : {
        cl_name: input.patient.fullName.trim(),
        cl_dob: toDateOfBirthApiFormat(input.patient.birthDate),
        cl_sex: input.patient.sex,
        cl_phone: phone,
        cl_resident: 1,
        cl_need_update: 0,
        cl_iin: input.patient.iin.replace(/\D/g, ''),
      }),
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
    return toAppointment(payload, { id: appointmentId, status: 'RESCHEDULED', date, time });
  }

  async cancelAppointment(
    appointmentId: string,
    branchId?: string,
    callingReason?: string,
    comment?: string
  ): Promise<AppointmentRecordDto> {
    const query = [
      branchId ? `branch_id=${encodeURIComponent(branchId)}` : '',
      callingReason ? `calling_res=${encodeURIComponent(callingReason)}` : '',
      comment ? `comment=${encodeURIComponent(comment)}` : '',
    ].filter(Boolean).join('&');
    const path = `/appointments/${encodeURIComponent(appointmentId)}${query ? `?${query}` : ''}`;
    const payload = await request(
      path,
      { method: 'DELETE' }
    );
    return toAppointment(payload, { id: appointmentId, status: 'CANCELLED' });
  }
}

const api = new ApiBookingService();
export function getBookingService(): BookingService {
  return isDemo() ? demoBooking : api;
}
