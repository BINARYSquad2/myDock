const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  process.env.EXPO_PUBLIC_BOOKING_API_URL ||
  ''
).replace(/\/$/, '');

export interface PatientRegistrationOption {
  id: number;
  name: string;
}

export interface PatientCountryOption extends PatientRegistrationOption {
  prefix: string;
  mask: string;
}

export interface PatientRegistrationOptions {
  branches: PatientRegistrationOption[];
  countries: PatientCountryOption[];
  sources: PatientRegistrationOption[];
}

export interface CreatePatientInput {
  branch_id: number;
  source: number;
  country_id: number;
  cl_name: string;
  cl_dob: string;
  cl_sex: '0' | '1';
  cl_phone: string;
  cl_resident: 0 | 1;
  cl_iin?: string;
  cl_passport?: string;
  rec_address?: string;
  rec_client_flat?: string;
}

export interface CreatedPatient {
  id: number;
}

type JsonObject = Record<string, unknown>;

export class PatientRegistrationError extends Error {}

function asObject(value: unknown): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonObject
    : {};
}

function getErrorMessage(payload: unknown): string {
  const value = asObject(payload);
  const message = value.Error || value.error || value.message;
  return typeof message === 'string' ? message : '';
}

async function request(path: string, init?: RequestInit): Promise<unknown> {
  if (!API_BASE_URL) {
    throw new PatientRegistrationError('Адрес backend API не настроен.');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });
  } catch {
    throw new PatientRegistrationError(
      'Не удалось подключиться к серверу. Проверьте интернет-соединение.'
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new PatientRegistrationError(
      'Сервер вернул ответ в неподдерживаемом формате.'
    );
  }

  if (!response.ok) {
    throw new PatientRegistrationError(
      getErrorMessage(payload) || 'Не удалось выполнить запрос.'
    );
  }

  const envelope = asObject(payload);
  if (envelope.IsSuccess !== true) {
    throw new PatientRegistrationError(
      getErrorMessage(payload) || 'MY-DOC не выполнил запрос.'
    );
  }

  return envelope.Data;
}

function toOption(value: unknown): PatientRegistrationOption {
  const item = asObject(value);
  const id = Number(item.id);
  const name = item.name;
  if (!Number.isSafeInteger(id) || id <= 0 || typeof name !== 'string') {
    throw new PatientRegistrationError('Справочник MY-DOC имеет неверный формат.');
  }
  return { id, name };
}

function toOptions(value: unknown): PatientRegistrationOption[] {
  if (!Array.isArray(value)) {
    throw new PatientRegistrationError('Справочник MY-DOC имеет неверный формат.');
  }
  return value.map(toOption);
}

async function getOptions<T>(
  path: string,
  convert: (data: unknown) => T
): Promise<T> {
  return convert(await request(path));
}

export async function getPatientRegistrationOptions(): Promise<PatientRegistrationOptions> {
  const [branches, countries, sources] = await Promise.all([
    getOptions('/branches', toOptions),
    getOptions('/countries', (data) => {
      if (!Array.isArray(data)) {
        throw new PatientRegistrationError('Справочник MY-DOC имеет неверный формат.');
      }
      return data.map((item) => {
        const country = asObject(item);
        const option = toOption(item);
        return {
          ...option,
          prefix: typeof country.prefix === 'string' ? country.prefix : '',
          mask: typeof country.mask === 'string' ? country.mask : '',
        };
      });
    }),
    getOptions('/patientsources', toOptions),
  ]);
  return { branches, countries, sources };
}

export async function createPatient(input: CreatePatientInput): Promise<CreatedPatient> {
  const data = asObject(await request('/patients', {
    method: 'POST',
    body: JSON.stringify(input),
  }));
  const id = Number(data.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new PatientRegistrationError(
      'MY-DOC не вернул идентификатор карточки пациента.'
    );
  }
  return { id };
}

export async function findPatientByIin(iin: string): Promise<CreatedPatient | null> {
  const data = await request(`/patients?iin=${encodeURIComponent(iin)}`);
  if (!Array.isArray(data)) {
    throw new PatientRegistrationError('MY-DOC вернул неверный формат поиска пациента.');
  }
  if (data.length === 0) return null;
  if (data.length !== 1) {
    throw new PatientRegistrationError('По ИИН найдено несколько карточек пациента.');
  }

  const id = Number(asObject(data[0]).id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new PatientRegistrationError('MY-DOC вернул неверный идентификатор пациента.');
  }
  return { id };
}
