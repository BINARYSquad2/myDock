import type { Role } from '../screens/types';

const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  process.env.EXPO_PUBLIC_BOOKING_API_URL ||
  ''
).replace(/\/$/, '');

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

let authToken: string | null = null;

export function setAuthSession(session: AuthSession): void {
  authToken = session.token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function clearAuthSession(): void {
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
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Не удалось подключиться к backend API.');
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error('Backend вернул ответ в неверном формате.');
  }

  if (!response.ok) {
    const errorCode = payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as ApiError).error
      : undefined;
    const code = typeof errorCode === 'string' ? errorCode : '';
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
  return post<unknown>('/auth/login', { phone, password, role })
    .then(asAuthSession)
    .then((session) => {
      setAuthSession(session);
      return session;
    });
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
  }).then(asAuthSession).then((session) => {
    setAuthSession(session);
    return session;
  });
}
