import { ERROR_MESSAGES_AR, type ErrorCode } from '@shared/api';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? '';

export async function api<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: true; data: T } | { ok: false; error: { code: ErrorCode; message_ar: string } & Record<string, unknown> }> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
    ...init,
  });
  const json = (await res.json().catch(() => ({ ok: false, error: { code: 'INTERNAL' } }))) as
    | { ok: true; data: T }
    | { ok: false; error: { code: ErrorCode } & Record<string, unknown> };
  if (json.ok) return json;
  const { code, ...rest } = json.error;
  return {
    ok: false,
    error: { code, message_ar: ERROR_MESSAGES_AR[code] ?? 'خطأ', ...rest },
  };
}

export async function apiOrThrow<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await api<T>(path, init);
  if (!r.ok) throw new Error(r.error.message_ar);
  return r.data;
}
