import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { MiddlewareHandler } from 'hono';
import type { Ctx, Env } from './supabase';
import { svc } from './supabase';
import { ApiError } from './errors';

export interface Actor {
  sessionId: string;
  userId: string;
  deviceId: string;
  role: string;
  mustChangePassword: boolean;
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function hashToken(pepper: string, token: string): Promise<string> {
  return sha256Hex(`${pepper}:${token}`);
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = atob(padded);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

const SID_COOKIE = 'sid';
const SID_MAX_AGE = 30 * 24 * 60 * 60;

function isHttps(c: Ctx): boolean {
  return new URL(c.req.url).protocol === 'https:';
}

export function setSidCookie(c: Ctx, token: string): void {
  setCookie(c, SID_COOKIE, token, {
    httpOnly: true,
    secure: isHttps(c),
    sameSite: 'Lax',
    path: '/',
    maxAge: SID_MAX_AGE,
  });
}

export function clearSidCookie(c: Ctx): void {
  deleteCookie(c, SID_COOKIE, { path: '/' });
}

const PASSWORD_CHANGE_ALLOWED = new Set(['/api/me', '/api/me/password-changed', '/api/session/end']);

// guard: يقرا كوكي sid، يتأكد من صف الجلسة والجهاز والحساب
export const guard: MiddlewareHandler<{ Bindings: Env; Variables: { actor: Actor } }> = async (c, next) => {
  const token = getCookie(c, SID_COOKIE);
  if (!token) throw new ApiError('AUTH_REQUIRED');

  const hash = await hashToken(c.env.SESSION_PEPPER, token);
  const { data, error } = await svc(c)
    .from('app_sessions')
    .select(
      'id, user_id, device_id, expires_at, revoked_at, devices(revoked_at), profiles(status, role, must_change_password)'
    )
    .eq('token_hash', hash)
    .maybeSingle();

  if (error) {
    console.error('guard query failed', error.message);
    throw new ApiError('INTERNAL');
  }
  if (!data) throw new ApiError('AUTH_REQUIRED');

  const row = data as unknown as {
    id: string;
    user_id: string;
    device_id: string;
    expires_at: string;
    revoked_at: string | null;
    devices: { revoked_at: string | null } | null;
    profiles: { status: string; role: string; must_change_password: boolean } | null;
  };

  if (row.revoked_at || new Date(row.expires_at).getTime() <= Date.now()) {
    throw new ApiError('SESSION_REVOKED');
  }
  if (!row.devices || row.devices.revoked_at) throw new ApiError('SESSION_REVOKED');
  if (!row.profiles) throw new ApiError('AUTH_REQUIRED');
  if (row.profiles.status !== 'active') throw new ApiError('ACCOUNT_SUSPENDED');

  const actor: Actor = {
    sessionId: row.id,
    userId: row.user_id,
    deviceId: row.device_id,
    role: row.profiles.role,
    mustChangePassword: row.profiles.must_change_password,
  };

  if (actor.mustChangePassword && !PASSWORD_CHANGE_ALLOWED.has(c.req.path)) {
    throw new ApiError('PASSWORD_CHANGE_REQUIRED');
  }

  c.set('actor', actor);
  await next();
};
