import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../lib/supabase';
import { svc } from '../lib/supabase';
import { guard } from '../lib/session';
import { ApiError, mapPgError, ok } from '../lib/errors';
import type { PaymentClaimResponse, PaymentInstructions } from '../../shared/api';

export const paymentRoutes = new Hono<AppEnv>();

// POST /api/payments/claim
paymentRoutes.post('/claim', guard, async (c: Ctx) => {
  const actor = c.get('actor');
  const body = (await c.req.json().catch(() => null)) as { plan_id?: unknown } | null;
  const planId = typeof body?.plan_id === 'string' ? body.plan_id : '';
  if (!planId) throw new ApiError('INVALID_INPUT');
  if (actor.role === 'owner' || actor.role === 'admin') {
    throw new ApiError('INVALID_INPUT', { message_ar: 'حسابك أدمن — كل الدروس مفتوحة ومش محتاج اشتراك.' });
  }

  const db = svc(c);
  const { data, error } = await db.rpc('start_payment', { p_user: actor.userId, p_plan_id: planId });
  if (error) {
    const mapped = mapPgError(error);
    if (mapped) throw mapped;
    console.error('start_payment failed', error.message);
    throw new ApiError('INTERNAL');
  }
  const pay = data as {
    id: string;
    code: string;
    amount_piastres: number;
    currency: string;
    plan_id: string;
    created_at: string;
    existing: boolean;
  };

  const [settingsQ, planQ] = await Promise.all([
    db.from('app_settings').select('instapay_handle, instapay_name, whatsapp_support').eq('id', 1).maybeSingle(),
    db.from('plans').select('name_ar').eq('id', pay.plan_id).maybeSingle(),
  ]);
  const s = (settingsQ.data ?? {}) as Partial<PaymentInstructions>;
  const instructions: PaymentInstructions = {
    instapay_handle: s.instapay_handle ?? '',
    instapay_name: s.instapay_name ?? '',
    whatsapp_support: s.whatsapp_support ?? '',
  };

  const payload: PaymentClaimResponse = {
    payment: pay,
    instructions,
    plan_name_ar: (planQ.data as { name_ar: string } | null)?.name_ar ?? '',
  };
  return ok(c, payload);
});

// GET /api/payments/instructions
paymentRoutes.get('/instructions', guard, async (c: Ctx) => {
  const db = svc(c);
  const [settingsQ, plansQ] = await Promise.all([
    db.from('app_settings').select('instapay_handle, instapay_name, whatsapp_support').eq('id', 1).maybeSingle(),
    db.from('plans').select('id, name_ar, months, price_piastres, currency').eq('is_active', true).order('sort_order', { ascending: true }),
  ]);
  const s = (settingsQ.data ?? {}) as Partial<PaymentInstructions>;
  return ok(c, {
    instructions: {
      instapay_handle: s.instapay_handle ?? '',
      instapay_name: s.instapay_name ?? '',
      whatsapp_support: s.whatsapp_support ?? '',
    },
    plans: plansQ.data ?? [],
  });
});
