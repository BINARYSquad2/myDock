import type { PatientInputDto } from '../types/booking';
import type { Role } from '../screens/types';

import { API_BASE_URL } from './apiBase';

export interface AuthSession {
  token: string;
  user: {
    phone: string;
    role: Role;
  };
  localStub: boolean;
}

interface OTPChallenge {
  challengeId: string;
  expiresIn: string;
}

interface ApiError {
  error?: unknown;
}

export const offline = !API_BASE_URL || process.env.EXPO_PUBLIC_ENABLE_DEMO_PROFILE === 'true';
export const isDemo = () => !authToken;
let rememberedPatient: PatientInputDto | undefined;

export function rememberPatient(patient?: PatientInputDto) {
  if (authToken && currentUser?.role === 'patient') rememberedPatient = patient;
}

export const getRememberedPatient = () => rememberedPatient;

let authToken: string | null = null;
let currentUser: AuthSession["user"] | null = null;
export const getSessionUser = () => currentUser;

export function setAuthSession(session: AuthSession): void {
  rememberedPatient = undefined;
  currentUser = session.user;
  authToken = session.token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function logout() {
  const token = authToken;
  clearAuthSession();
  if (token && API_BASE_URL) {
    void fetch(API_BASE_URL + '/auth/logout', {
      method: 'POST', headers: { Authorization: token },
    }).catch(() => { /* Offline sessions expire on the gateway. */ });
  }
}

export function clearAuthSession(): void {
  rememberedPatient = undefined;
  currentUser = null;
  authToken = null;
}

function asAuthSession(value: unknown): AuthSession {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Backend вернул неверную сессию.');
  }
  const session = value as Record<string, unknown>;
  const user = session.user && typeof session.user === 'object' && !Array.isArray(session.user)
    ? session.user as Record<string, unknown>
    : undefined;
  if (
    typeof session.token !== 'string' ||
    !session.token ||
    typeof session.localStub !== 'boolean' ||
    !user ||
    typeof user.phone !== 'string' ||
    (user.role !== 'patient' && user.role !== 'doctor')
  ) {
    throw new Error('Backend вернул неверную сессию.');
  }
  return {
    token: session.token,
    user: {
      phone: user.phone,
      role: user.role,
    },
    localStub: session.localStub,
  };
}

async function post<T>(path: string, body: unknown): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error('Адрес backend API не настроен.');
  }

  let response: Response;
  let payload: unknown;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    payload = await response.json();
  } catch (error) {
    throw new Error(error instanceof SyntaxError ? 'Сервер вернул ответ в неверном формате.' :
      'Не удалось получить ответ. Проверьте связь и попробуйте снова.');
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const errorCode = payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as ApiError).error
      : undefined;
    const code = typeof errorCode === 'string' ? errorCode : '';
    if (code === 'gateway_offline') throw new Error('Сервер MyDock недоступен. Запустите npm run backend или откройте демо.');
    if (code === 'invalid_credentials') throw new Error('Проверьте тестовый номер, роль и пароль.');
    if (code === 'auth_not_configured') {
      throw new Error('Локальный вход отключён на backend. Проверьте AUTH_MODE и APP_ENV.');
    }
    if (code === 'green_api_not_configured') {
      throw new Error('Green API не настроен на backend.');
    }
    if (code === 'otp_delivery_failed') {
      throw new Error('Green API не принял сообщение. Проверьте настройки экземпляра.');
    }
    if (code === 'invalid_or_expired_otp') {
      throw new Error('Код неверный или истёк. Запросите новый код.');
    }
    if (code === 'rate_limited') {
      throw new Error('Слишком много попыток. Подождите и повторите.');
    }
    if (code === 'otp_service_busy') {
      throw new Error('Сервис кодов временно перегружен. Попробуйте позже.');
    }
    throw new Error('Backend отклонил запрос авторизации.');
  }

  return payload as T;
}

export function loginWithPassword(
  phone: string,
  password: string,
  role: Role
): Promise<AuthSession> {
  if (offline) {
    if (phone.replace(/\D/g, '') !== '77771234567' || password !== 'demo2026') {
      return Promise.reject(new Error('Проверьте демо-номер и пароль.'));
    }
    return Promise.resolve({ token: '', user: { phone, role }, localStub: true });
  }
  return post<unknown>('/auth/login', { phone, password, role })
    .then(asAuthSession);
}

export async function requestDoctorOTP(phone: string): Promise<OTPChallenge> {
  const response = await post<unknown>('/auth/otp/request', { phone, role: 'doctor' });
  const challenge = response && typeof response === 'object' && !Array.isArray(response)
    ? response as Record<string, unknown>
    : undefined;
  if (
    !challenge ||
    typeof challenge.challengeId !== 'string' ||
    typeof challenge.expiresIn !== 'string'
  ) {
    throw new Error('Backend вернул неверный ответ на запрос кода.');
  }
  return {
    challengeId: challenge.challengeId,
    expiresIn: challenge.expiresIn,
  };
}

export function verifyDoctorOTP(
  challengeId: string,
  code: string
): Promise<AuthSession> {
  return post<unknown>('/auth/otp/verify', {
    challengeId,
    code,
  }).then(asAuthSession);
}
