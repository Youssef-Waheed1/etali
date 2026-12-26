import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../lib/supabase';
import { svc } from '../lib/supabase';
import { ApiError, ok } from '../lib/errors';

function requireString(v: unknown, min = 1): string {
  if (typeof v !== 'string' || v.trim().length < min) throw new ApiError('INVALID_INPUT');
  return v.trim();
}

// تطبيع رقم الموبايل إلى E.164 (العراق +964، مصر +20)
function normalizePhone(input: unknown): string {
  if (typeof input !== 'string') throw new ApiError('INVALID_INPUT');
  const raw = input.trim();
  if (!raw) throw new ApiError('INVALID_INPUT');
  if (raw.startsWith('+')) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 8) throw new ApiError('INVALID_INPUT');
    return '+' + digits;
  }
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 0) throw new ApiError('INVALID_INPUT');
  // عراق: 07xxxxxxxxx (11 رقم) → +9647xxxxxxxxx
  if (digits.startsWith('07') && digits.length === 11) return '+964' + digits.slice(1);
  // مصر: 01xxxxxxxxx (11 رقم) → +201xxxxxxxxx
  if (digits.startsWith('01') && digits.length === 11) return '+20' + digits.slice(1);
  // عراق بدون صفر بادئ: 7xxxxxxxxx (10 رقم)
  if (digits.startsWith('7') && digits.length === 10) return '+964' + digits;
  // مصر بدون صفر بادئ: 1xxxxxxxxx (10 رقم)
  if (digits.startsWith('1') && digits.length === 10) return '+20' + digits;
  // إذا كان 12+ رقم، افترض أنه يحتوي كود الدولة
  if (digits.length >= 11) return '+' + digits;
  throw new ApiError('INVALID_INPUT');
}

async function authevoSend(apiKey: string, phone: string): Promise<{ expires_in: number }> {
  const res = await fetch('https://api.authevo.dev/v1/otp/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, language: 'ar' }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    data?: { expires_in?: number };
    error?: { code?: string; message?: string; telegram_bot_url?: string };
  };
  if (!res.ok) {
    const err = new Error(json?.error?.code ?? 'SEND_FAILED');
    (err as Error & { telegram_bot_url?: string; status?: number }).telegram_bot_url = json?.error?.telegram_bot_url;
    (err as Error & { telegram_bot_url?: string; status?: number }).status = res.status;
    throw err;
  }
  return { expires_in: json?.data?.expires_in ?? 600 };
}

async function authevoVerify(apiKey: string, phone: string, code: string): Promise<boolean> {
  const res = await fetch('https://api.authevo.dev/v1/otp/verify', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, code }),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: { verified?: boolean } };
  if (!res.ok) return false;
  return json?.data?.verified === true;
}

export const whatsappAuthRoutes = new Hono<AppEnv>();

// POST /api/auth/whatsapp/send
whatsappAuthRoutes.post('/send', async (c: Ctx) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new ApiError('INVALID_INPUT');

  const phone = normalizePhone(body.phone);
  const apiKey = c.env.AUTHEVO_API_KEY;
  if (!apiKey) throw new ApiError('INTERNAL');

  try {
    const { expires_in } = await authevoSend(apiKey, phone);
    return ok(c, { sent: true, expires_in, phone });
  } catch (e) {
    const err = e as Error & { telegram_bot_url?: string; status?: number };
    if (err.telegram_bot_url) {
      return c.json(
        {
          ok: false as const,
          error: {
            code: 'INVALID_INPUT',
            message_ar: 'تعذر إرسال الكود عبر واتساب. افتح رابط تيليگرام لربط الحساب، ثم جرب تاني.',
            telegram_bot_url: err.telegram_bot_url,
          },
        },
        409
      );
    }
    console.error('authevo send failed', err.message);
    throw new ApiError('INTERNAL');
  }
});

// POST /api/auth/whatsapp/verify
whatsappAuthRoutes.post('/verify', async (c: Ctx) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new ApiError('INVALID_INPUT');

  const phone = normalizePhone(body.phone);
  const code = requireString(body.code, 4);
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';

  const apiKey = c.env.AUTHEVO_API_KEY;
  if (!apiKey) throw new ApiError('INTERNAL');

  const verified = await authevoVerify(apiKey, phone, code);
  if (!verified) throw new ApiError('INVALID_INPUT', { message_ar: 'الكود غلط أو انتهت مدته. جرب تاني أو اطلب كود جديد.' });

  const db = svc(c);
  const digits = phone.replace(/\D/g, '');
  const email = `${digits}@wa.etali`;

  // generateLink ينشئ المستخدم إن لم يكن موجودًا (magiclink) ويعيد hashed_token
  const { data: linkData, error: linkErr } = await db.auth.admin.generateLink({
    type: 'magiclink',
    email,
    options: { data: { name: name || phone, phone } },
  });
  if (linkErr || !linkData?.properties?.hashed_token || !linkData?.user) {
    console.error('generateLink failed', linkErr?.message);
    throw new ApiError('INTERNAL');
  }

  const userId = linkData.user.id;
  const isNew = Date.now() - new Date(linkData.user.created_at).getTime() < 60000;

  // تحديث البروفايل (اسم/رقم) — الـ trigger أنشأه، نكمله
  const patch: Record<string, string> = { phone };
  if (name) patch.name = name;
  await db.from('profiles').update(patch).eq('id', userId);

  return ok(c, { token_hash: linkData.properties.hashed_token, email, is_new: isNew });
});
