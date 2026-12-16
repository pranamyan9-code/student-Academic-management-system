import type { AuthUser, UserRole } from '../types/erp';

let inMemoryToken: string | null = null;
let inMemoryCsrfToken: string | null = null;

export function setSessionCredentials(token: string | null, csrfToken: string | null): void {
  inMemoryToken = token;
  inMemoryCsrfToken = csrfToken;
}

export function clearSessionCredentials(): void {
  inMemoryToken = null;
  inMemoryCsrfToken = null;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const method = (options.method || 'GET').toUpperCase();
  if (inMemoryCsrfToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers.set('X-CSRF-Token', inMemoryCsrfToken);
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `Request failed with status ${response.status}`);
  }
  return payload as T;
}

export async function loginToPortal(
  username: string,
  password: string,
  portalRole: UserRole
): Promise<AuthUser> {
  const data = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password, portalRole }),
  });
  setSessionCredentials(data.token, data.user.csrfToken);
  return data.user;
}

export async function logoutFromPortal(): Promise<void> {
  try {
    if (inMemoryToken) {
      await apiRequest('/auth/logout', { method: 'POST' });
    }
  } finally {
    clearSessionCredentials();
  }
}
