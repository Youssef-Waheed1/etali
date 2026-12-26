import { Hono } from 'hono';
import { ERROR_MESSAGES_AR, ERROR_STATUS } from '../shared/api';
import type { AppEnv } from './lib/supabase';
import { svc } from './lib/supabase';
import { guard } from './lib/session';
import { ApiError } from './lib/errors';
import { sessionRoutes } from './routes/session';
import { deviceRoutes } from './routes/devices';
import { meRoutes } from './routes/me';
import { mediaRoutes } from './routes/media';
import { quizRoutes } from './routes/quiz';
import { paymentRoutes } from './routes/payments';
import { adminRoutes } from './routes/admin';
import { whatsappAuthRoutes } from './routes/whatsappAuth';

const app = new Hono<AppEnv>();

// صحة
app.get('/api/health', (c) => c.json({ ok: true, data: { status: 'ok' } }));

// إعدادات عامة للدعم (بدون تسجيل دخول)
app.get('/api/public/config', async (c) => {
  const { data } = await svc(c)
    .from('app_settings')
    .select('whatsapp_support, instapay_handle, instapay_name')
    .eq('id', 1)
    .maybeSingle();
  const s = (data ?? {}) as { whatsapp_support?: string; instapay_handle?: string; instapay_name?: string };
  return c.json({
    ok: true,
    data: {
      whatsapp_support: s.whatsapp_support ?? '',
      instapay_handle: s.instapay_handle ?? '',
      instapay_name: s.instapay_name ?? '',
    },
  });
});

// مسارات عامة (guard داخل المسار)
app.route('/api/session', sessionRoutes);
app.route('/api/auth/whatsapp', whatsappAuthRoutes);

// مسارات محمية
app.use('/api/devices/*', guard);
app.route('/api/devices', deviceRoutes);

app.use('/api/me/*', guard);
app.route('/api/me', meRoutes);

app.use('/api/media/*', guard);
app.route('/api/media', mediaRoutes);

app.use('/api/quiz/*', guard);
app.route('/api/quiz', quizRoutes);

app.use('/api/payments/*', guard);
app.route('/api/payments', paymentRoutes);

app.use('/api/admin/*', guard);
app.route('/api/admin', adminRoutes);

// أصول ثابتة
app.all('*', async (c) => {
  if (c.env.ASSETS) return c.env.ASSETS.fetch(c.req.raw);
  return c.text('not found', 404);
});

app.onError((err, c) => {
  if (err instanceof ApiError) {
    return c.json(
      { ok: false, error: { code: err.code, message_ar: ERROR_MESSAGES_AR[err.code], ...err.extra } },
      ERROR_STATUS[err.code] as 400
    );
  }
  console.error('unhandled error', err);
  return c.json({ ok: false, error: { code: 'INTERNAL', message_ar: ERROR_MESSAGES_AR.INTERNAL } }, 500);
});

export default app;
