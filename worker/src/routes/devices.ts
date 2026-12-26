import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../lib/supabase';
import { svc } from '../lib/supabase';
import { guard } from '../lib/session';
import { ApiError, mapPgError, ok } from '../lib/errors';
import { audit } from '../lib/audit';

export const deviceRoutes = new Hono<AppEnv>();

// GET /api/devices
deviceRoutes.get('/', guard, async (c: Ctx) => {
  const actor = c.get('actor');
  const { data, error } = await svc(c)
    .from('devices')
    .select('id, label, slot, last_seen_at')
    .eq('user_id', actor.userId)
    .is('revoked_at', null)
    .order('slot', { ascending: true });
  if (error) throw new ApiError('INTERNAL');
  const devices = (data ?? []).map((d) => ({
    ...(d as { id: string; label: string; slot: number; last_seen_at: string }),
    is_current: (d as { id: string }).id === actor.deviceId,
  }));
  return ok(c, { devices });
});

// POST /api/devices/revoke — يوقف جهاز (مالكه)
deviceRoutes.post('/revoke', guard, async (c: Ctx) => {
  const actor = c.get('actor');
  const body = (await c.req.json().catch(() => null)) as { device_id?: unknown } | null;
  const deviceId = typeof body?.device_id === 'string' ? body.device_id : '';
  if (!deviceId) throw new ApiError('INVALID_INPUT');

  const { data, error } = await svc(c).rpc('revoke_device', {
    p_user: actor.userId,
    p_device_id: deviceId,
  });
  if (error) {
    const mapped = mapPgError(error);
    if (mapped) throw mapped;
    throw new ApiError('INTERNAL');
  }
  if (data !== true) throw new ApiError('NOT_FOUND');

  await audit(c, actor.userId, 'device.revoke', deviceId, { self: true });
  return ok(c, { revoked: true });
});
