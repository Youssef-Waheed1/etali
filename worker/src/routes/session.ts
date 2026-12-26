import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../lib/supabase';
import { svc } from '../lib/supabase';
import { ApiError, mapPgError, ok } from '../lib/errors';
import {
  clearSidCookie,
  decodeJwtPayload,
  guard,
  hashToken,
  randomToken,
  setSidCookie,
} from '../lib/session';

const SESSION_TTL_DAYS = 30;

function requireString(v: unknown, min = 1): string {
  if (typeof v !== 'string' || v.trim().length < min) throw new ApiError('INVALID_INPUT');
  return v.trim();
}

export const sessionRoutes = new Hono<AppEnv>();

// POST /api/session/start — يتحقق من توكن سوبابيز، يحجز جهاز، ينشئ كوكي sid
sessionRoutes.post('/start', async (c: Ctx) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new ApiError('INVALID_INPUT');

  const accessToken = requireString(body.access_token, 20);
  const clientKey = requireString(body.client_key, 8);
  const label = typeof body.label === 'string' ? body.label.slice(0, 80) : '';

  const claims = decodeJwtPayload(accessToken);
  const supabaseSessionId = typeof claims?.session_id === 'string' ? claims.session_id : null;
  if (!supabaseSessionId) throw new ApiError('AUTH_REQUIRED');

  const db = svc(c);
  const { data: userData, error: userErr } = await db.auth.getUser(accessToken);
  if (userErr || !userData.user) throw new ApiError('AUTH_REQUIRED');
  const userId = userData.user.id;

  const { data: profile } = await db
    .from('profiles')
    .select('status')
    .eq('id', userId)
    .maybeSingle();
  if (!profile) throw new ApiError('AUTH_REQUIRED');
  if ((profile as { status: string }).status !== 'active') throw new ApiError('ACCOUNT_SUSPENDED');

  const { data: claimed, error: claimErr } = await db.rpc('claim_device', {
    p_user: userId,
    p_session_id: supabaseSessionId,
    p_client_key: clientKey,
    p_label: label,
  });
  if (claimErr) {
    const mapped = mapPgError(claimErr);
    if (mapped) throw mapped;
    console.error('claim_device failed', claimErr.message);
    throw new ApiError('INTERNAL');
  }
  const claim = claimed as { status: string; device_id?: string; devices?: unknown };
  if (claim.status === 'device_limit') {
    throw new ApiError('DEVICE_LIMIT', { devices: claim.devices ?? [] });
  }
  const deviceId = claim.device_id;
  if (!deviceId) throw new ApiError('INTERNAL');

  const token = randomToken(32);
  const tokenHash = await hashToken(c.env.SESSION_PEPPER, token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const { error: sessErr } = await db.from('app_sessions').upsert(
    {
      user_id: userId,
      device_id: deviceId,
      supabase_session_id: supabaseSessionId,
      token_hash: tokenHash,
      expires_at: expiresAt,
      revoked_at: null,
    },
    { onConflict: 'supabase_session_id' }
  );
  if (sessErr) {
    console.error('session upsert failed', sessErr.message);
    throw new ApiError('INTERNAL');
  }

  setSidCookie(c, token);
  return ok(c, { device_id: deviceId });
});

// POST /api/session/end — يلغي الجلسة الحالية فقط
sessionRoutes.post('/end', guard, async (c: Ctx) => {
  const actor = c.get('actor');
  await svc(c).from('app_sessions').update({ revoked_at: new Date().toISOString() }).eq('id', actor.sessionId);
  clearSidCookie(c);
  return ok(c, { ended: true });
});
