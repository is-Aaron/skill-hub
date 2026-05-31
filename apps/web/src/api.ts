import { isRecord } from '@skill-hub/shared';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

type ApiRequestInit = RequestInit & {
  json?: unknown;
};

export async function apiRequest<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const { json, headers, body, ...requestInit } = init;
  const requestHeaders = new Headers(headers);
  const requestBody = json === undefined ? body : JSON.stringify(json);

  if (json !== undefined && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...requestInit,
    headers: requestHeaders,
    body: requestBody,
  });

  if (!response.ok) {
    const detail: unknown = await response.json().catch(() => ({ message: response.statusText }));
    throw new Error(getErrorMessage(detail, response.statusText));
  }

  return response.json() as Promise<T>;
}

function getErrorMessage(detail: unknown, fallback: string): string {
  if (!isRecord(detail)) return fallback;

  const message = detail.message;
  if (Array.isArray(message)) return message.map(String).join(', ');
  if (typeof message === 'string' && message) return message;
  return fallback;
}
