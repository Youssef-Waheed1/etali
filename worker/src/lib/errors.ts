import type { Context } from 'hono';
import { ERROR_MESSAGES_AR, ERROR_STATUS, type ErrorCode } from '../../shared/api';

export class ApiError extends Error {
  code: ErrorCode;
  extra: Record<string, unknown>;

  constructor(code: ErrorCode, extra: Record<string, unknown> = {}) {
    super(code);
    this.code = code;
    this.extra = extra;
  }
}

export function apiError(c: Context, code: ErrorCode, extra: Record<string, unknown> = {}) {
  return c.json(
    { ok: false as const, error: { code, message_ar: ERROR_MESSAGES_AR[code], ...extra } },
    ERROR_STATUS[code] as 400
  );
}

// يحوّل أخطاء دوال Postgres (raise exception 'CODE') لأكواد الـ API
export function mapPgError(err: unknown): ApiError | null {
  if (!err) return null;
  const e = err as { code?: string; message?: string; details?: string; constraint?: string };
  const msg = `${e.message ?? ''} ${e.details ?? ''}`;

  const known: ErrorCode[] = [
    'DEVICE_LIMIT',
    'ACCOUNT_SUSPENDED',
    'NOT_FOUND',
    'INVALID_INPUT',
    'NO_ACCESS',
    'PAYMENT_PENDING_EXISTS',
  ];
  for (const code of known) {
    if (msg.includes(code)) return new ApiError(code);
  }
  if (e.code === '23505' || e.code === '23P01') {
    if ((e.constraint ?? '').includes('payments_method_reference')) return new ApiError('PAYMENT_DUPLICATE');
    if ((e.constraint ?? '').includes('payments_one_pending_per_user')) return new ApiError('PAYMENT_PENDING_EXISTS');
    if ((e.constraint ?? '').includes('subscriptions_no_overlap')) return new ApiError('INTERNAL');
  }
  return null;
}

export function ok<T>(c: Context, data: T) {
  return c.json({ ok: true as const, data });
}
