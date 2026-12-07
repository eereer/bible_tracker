import type { AuthUser, TrackerState } from '../types/tracker';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function requestJson<T>(
  url: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    headers['X-Requested-With'] = 'SelahApp';
  }

  const response = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }

  if (!response.ok) {
    const message =
      typeof parsed.error === 'string'
        ? parsed.error
        : `Request failed with status ${response.status}.`;
    const code = typeof parsed.code === 'string' ? parsed.code : undefined;
    throw new ApiError(response.status, message, code);
  }

  return parsed as T;
}

export function apiGetMe(): Promise<{ user: AuthUser | null }> {
  return requestJson<{ user: AuthUser | null }>('/api/auth/me');
}

export function apiRegister(params: {
  email: string;
  password: string;
  displayName?: string;
  initialState?: TrackerState;
}): Promise<{ user: AuthUser }> {
  return requestJson<{ user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: params,
  });
}

export function apiLogin(params: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser; hasSavedState: boolean }> {
  return requestJson<{ user: AuthUser; hasSavedState: boolean }>('/api/auth/login', {
    method: 'POST',
    body: params,
  });
}

export function apiLogout(): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export function apiLogoutAll(): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/auth/logout-all', { method: 'POST' });
}

export function apiChangePassword(params: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/auth/password', {
    method: 'POST',
    body: params,
  });
}

export function apiGetState(): Promise<{ state: unknown | null; updatedAt: string | null }> {
  return requestJson<{ state: unknown | null; updatedAt: string | null }>('/api/state');
}

export function apiSaveState(
  state: TrackerState
): Promise<{ ok: boolean; updatedAt: string }> {
  return requestJson<{ ok: boolean; updatedAt: string }>('/api/state', {
    method: 'PUT',
    body: { state },
  });
}
