import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../lib/supabase';
import { svc } from '../lib/supabase';
import { guard } from '../lib/session';
import { ApiError, ok } from '../lib/errors';
import type { MeResponse } from '../../shared/api';

export const meRoutes = new Hono<AppEnv>();

// GET /api/me
meRoutes.get('/', guard, async (c: Ctx) => {
  const actor = c.get('actor');
  const db = svc(c);
  const nowIso = new Date().toISOString();

  const [profileQ, subQ, payQ, devicesQ, settingsQ] = await Promise.all([
    db.from('profiles').select('id, name, phone, role, must_change_password').eq('id', actor.userId).maybeSingle(),
    db
      .from('subscriptions')
      .select('plan_id, ends_at')
      .eq('user_id', actor.userId)
      .is('revoked_at', null)
      .gt('ends_at', nowIso)
      .order('ends_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('payments')
      .select('id, plan_id, code, status, amount_piastres, currency, created_at')
      .eq('user_id', actor.userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('devices')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', actor.userId)
      .is('revoked_at', null),
    db.from('app_settings').select('free_lessons_enabled, max_devices').eq('id', 1).maybeSingle(),
  ]);

  if (profileQ.error) throw new ApiError('INTERNAL');
  if (!profileQ.data) throw new ApiError('AUTH_REQUIRED');

  const profile = profileQ.data as {
    id: string;
    name: string;
    phone: string | null;
    role: string;
    must_change_password: boolean;
  };
  const sub = subQ.data as { plan_id: string; ends_at: string } | null;
  const pay = payQ.data as MeResponse['last_payment'];
  const settings = (settingsQ.data ?? { free_lessons_enabled: true, max_devices: 2 }) as {
    free_lessons_enabled: boolean;
    max_devices: number;
  };

  const payload: MeResponse = {
    profile: {
      id: profile.id,
      name: profile.name,
      phone: profile.phone,
      role: profile.role,
      must_change_password: profile.must_change_password,
    },
    subscription: {
      active: Boolean(sub),
      ends_at: sub?.ends_at ?? null,
      plan_id: sub?.plan_id ?? null,
    },
    last_payment: pay ?? null,
    devices_count: devicesQ.count ?? 0,
    max_devices: settings.max_devices,
    free_lessons_enabled: settings.free_lessons_enabled,
  };
  return ok(c, payload);
});

// POST /api/me/password-changed — يمسح علم الباسورد المؤقت
meRoutes.post('/password-changed', guard, async (c: Ctx) => {
  const actor = c.get('actor');
  const { error } = await svc(c)
    .from('profiles')
    .update({ must_change_password: false })
    .eq('id', actor.userId);
  if (error) throw new ApiError('INTERNAL');
  return ok(c, { changed: true });
});
