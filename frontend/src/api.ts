/**
 * Typed API helper maintaining strictly separated tokens for Consumer vs. Provider portals.
 */

export const CONSUMER_TOKEN_KEY = 'ecms_consumer_token';
export const PROVIDER_TOKEN_KEY = 'ecms_provider_token';

export function getConsumerToken(): string | null {
  return localStorage.getItem(CONSUMER_TOKEN_KEY);
}

export function setConsumerToken(token: string | null) {
  if (token) localStorage.setItem(CONSUMER_TOKEN_KEY, token);
  else localStorage.removeItem(CONSUMER_TOKEN_KEY);
}

export function getProviderToken(): string | null {
  return localStorage.getItem(PROVIDER_TOKEN_KEY);
}

export function setProviderToken(token: string | null) {
  if (token) localStorage.setItem(PROVIDER_TOKEN_KEY, token);
  else localStorage.removeItem(PROVIDER_TOKEN_KEY);
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {},
  portal?: 'consumer' | 'provider'
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token =
    portal === 'consumer'
      ? getConsumerToken()
      : portal === 'provider'
      ? getProviderToken()
      : null;

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const REGULATORY_CATEGORIES = [
  'Voltage-related problems',
  'Power interruption',
  'Load shedding',
  'Metering problems',
  'Billing disputes',
  'Disconnection',
  'Reconnection',
  'New electricity connection',
  'Other electricity-related complaints',
];
