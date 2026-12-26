import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../lib/supabase';
import { svc } from '../lib/supabase';
import { ApiError, mapPgError, ok } from '../lib/errors';
import { audit } from '../lib/audit';
import { headObject, presignPut, removeObject } from '../lib/r2';

export const adminRoutes = new Hono<AppEnv>();

function staff(c: Ctx) {
  const a = c.get('actor');
  if (!a || (a.role !== 'owner' && a.role !== 'admin')) throw new ApiError('NOT_FOUND');
  return a;
}

function str(v: unknown, max = 500): string | null {
  return typeof v === 'string' ? v.slice(0, max) : null;
}

// GET /api/admin/overview
adminRoutes.get('/overview', (c) => {
  const actor = staff(c);
  return (async () => {
    const db = svc(c);
    const [students, pending, lessons, activeSubs] = await Promise.all([
      db.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
      db.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      db.from('lessons').select('id', { count: 'exact', head: true }).eq('is_published', true),
      db.from('subscriptions').select('id', { count: 'exact', head: true }).is('revoked_at', null).gt('ends_at', new Date().toISOString()),
    ]);
    return ok(c, {
      students: students.count ?? 0,
      pending_payments: pending.count ?? 0,
      published_lessons: lessons.count ?? 0,
      active_subscriptions: activeSubs.count ?? 0,
    });
  })();
});

// ---- trades ----
adminRoutes.get('/trades', (c) => {
  const actor = staff(c);
  return (async () => {
    const db = svc(c);
    const { data } = await db.from('trades').select('*').order('sort_order', { ascending: true });
    return ok(c, { trades: data ?? [] });
  })();
});

adminRoutes.post('/trades', async (c: Ctx) => {
  const actor = staff(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new ApiError('INVALID_INPUT');
  const id = str(body.id, 40);
  const name_ar = str(body.name_ar, 120);
  const name_it = str(body.name_it, 120);
  if (!id || !name_ar || !name_it) throw new ApiError('INVALID_INPUT');
  const db = svc(c);
  const { data, error } = await db
    .from('trades')
    .insert({
      id,
      name_ar,
      name_it,
      sort_order: typeof body.sort_order === 'number' ? body.sort_order : 0,
      is_active: body.is_active !== false,
    })
    .select()
    .single();
  if (error) throw new ApiError('INVALID_INPUT');
  await audit(c, actor.userId, 'trade.create', id, { name_ar, name_it });
  return ok(c, { trade: data });
});

adminRoutes.patch('/trades', async (c: Ctx) => {
  const actor = staff(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = str(body?.id, 40);
  if (!id) throw new ApiError('INVALID_INPUT');
  const patch: Record<string, unknown> = {};
  if (typeof body?.name_ar === 'string') patch.name_ar = str(body.name_ar, 120);
  if (typeof body?.name_it === 'string') patch.name_it = str(body.name_it, 120);
  if (typeof body?.sort_order === 'number') patch.sort_order = body.sort_order;
  if (typeof body?.is_active === 'boolean') patch.is_active = body.is_active;
  if (Object.keys(patch).length === 0) throw new ApiError('INVALID_INPUT');
  const db = svc(c);
  const { data, error } = await db.from('trades').update(patch).eq('id', id).select().single();
  if (error || !data) throw new ApiError('NOT_FOUND');
  await audit(c, actor.userId, 'trade.update', id, patch);
  return ok(c, { trade: data });
});

// ---- lessons ----
adminRoutes.get('/lessons', (c) => {
  const actor = staff(c);
  return (async () => {
    const db = svc(c);
    const { data } = await db
      .from('lessons')
      .select('id, trade_id, slug, title_ar, title_it, situation_ar, is_free, is_published, published_at, video_key, poster_key, duration_sec, sort_order')
      .order('trade_id', { ascending: true })
      .order('sort_order', { ascending: true });
    return ok(c, { lessons: data ?? [] });
  })();
});

adminRoutes.post('/lessons', async (c: Ctx) => {
  const actor = staff(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new ApiError('INVALID_INPUT');
  const id = str(body.id, 40);
  const trade_id = str(body.trade_id, 40);
  const slug = str(body.slug, 60);
  const title_ar = str(body.title_ar, 200);
  const title_it = str(body.title_it, 200);
  if (!id || !trade_id || !slug || !title_ar || !title_it) throw new ApiError('INVALID_INPUT');
  const db = svc(c);
  const { data, error } = await db
    .from('lessons')
    .insert({
      id,
      trade_id,
      slug,
      title_ar,
      title_it,
      situation_ar: str(body.situation_ar, 1000) ?? '',
      sort_order: typeof body.sort_order === 'number' ? body.sort_order : 0,
      is_free: body.is_free === true,
      is_published: false,
    })
    .select()
    .single();
  if (error) throw new ApiError('INVALID_INPUT');
  await audit(c, actor.userId, 'lesson.create', id, { trade_id });
  return ok(c, { lesson: data });
});

adminRoutes.patch('/lessons', async (c: Ctx) => {
  const actor = staff(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = str(body?.id, 40);
  if (!id) throw new ApiError('INVALID_INPUT');
  const patch: Record<string, unknown> = {};
  if (typeof body?.slug === 'string') patch.slug = str(body.slug, 60);
  if (typeof body?.title_ar === 'string') patch.title_ar = str(body.title_ar, 200);
  if (typeof body?.title_it === 'string') patch.title_it = str(body.title_it, 200);
  if (typeof body?.situation_ar === 'string') patch.situation_ar = str(body.situation_ar, 1000);
  if (typeof body?.sort_order === 'number') patch.sort_order = body.sort_order;
  if (typeof body?.duration_sec === 'number') patch.duration_sec = body.duration_sec;
  if (typeof body?.is_free === 'boolean') patch.is_free = body.is_free;
  if (typeof body?.is_published === 'boolean') {
    patch.is_published = body.is_published;
    if (body.is_published) patch.published_at = new Date().toISOString();
    else patch.published_at = null;
  }
  if (Object.keys(patch).length === 0) throw new ApiError('INVALID_INPUT');
  const db = svc(c);
  const { data, error } = await db.from('lessons').update(patch).eq('id', id).select().single();
  if (error || !data) throw new ApiError('NOT_FOUND');
  await audit(c, actor.userId, 'lesson.update', id, patch);
  return ok(c, { lesson: data });
});

// ---- lesson media (فيديو/بوستر/صوتيات/صور) ----
type MediaUploadKind = 'video' | 'poster' | 'phrase_audio' | 'card_audio' | 'card_image' | 'quiz_audio';
const UPLOAD_EXT: Record<MediaUploadKind, string[]> = {
  video: ['mp4', 'webm', 'mov', 'm4v'],
  poster: ['jpg', 'jpeg', 'png', 'webp'],
  phrase_audio: ['mp3', 'm4a', 'ogg', 'wav', 'aac'],
  card_audio: ['mp3', 'm4a', 'ogg', 'wav', 'aac'],
  card_image: ['jpg', 'jpeg', 'png', 'webp'],
  quiz_audio: ['mp3', 'm4a', 'ogg', 'wav', 'aac'],
};

function parseKind(v: unknown): MediaUploadKind | null {
  return typeof v === 'string' && v in UPLOAD_EXT ? (v as MediaUploadKind) : null;
}

function mediaBucket(c: Ctx, kind: MediaUploadKind): string {
  return kind === 'poster' ? c.env.PUBLIC_MEDIA_BUCKET : c.env.MEDIA_BUCKET;
}

const ITEM_KINDS: Record<string, { table: string; column: string }> = {
  phrase_audio: { table: 'phrases', column: 'audio_key' },
  card_audio: { table: 'flashcards', column: 'audio_key' },
  card_image: { table: 'flashcards', column: 'image_key' },
  quiz_audio: { table: 'quiz_questions', column: 'audio_key' },
};

// GET /api/admin/lessons/:id — الدرس مع محتواه (شاشة الميديا)
adminRoutes.get('/lessons/:id', (c) => {
  const actor = staff(c);
  return (async () => {
    const lessonId = c.req.param('id') ?? '';
    const db = svc(c);
    const { data: lesson } = await db.from('lessons').select('*').eq('id', lessonId).maybeSingle();
    if (!lesson) throw new ApiError('NOT_FOUND');
    const [phrasesQ, cardsQ, quizQ] = await Promise.all([
      db.from('phrases').select('id, position, text_it, text_ar, audio_key').eq('lesson_id', lessonId).order('position', { ascending: true }),
      db.from('flashcards').select('id, position, front_it, back_ar, audio_key, image_key').eq('lesson_id', lessonId).order('position', { ascending: true }),
      db.from('quiz_questions').select('id, position, kind, question_ar, audio_key').eq('lesson_id', lessonId).order('position', { ascending: true }),
    ]);
    return ok(c, {
      lesson,
      phrases: phrasesQ.data ?? [],
      flashcards: cardsQ.data ?? [],
      quiz_questions: quizQ.data ?? [],
    });
  })();
});

// POST /api/admin/lessons/:id/upload-url
adminRoutes.post('/lessons/:id/upload-url', async (c: Ctx) => {
  const actor = staff(c);
  const lessonId = c.req.param('id') ?? '';
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = parseKind(body?.kind);
  if (!kind) throw new ApiError('INVALID_INPUT');
  const ext = (str(body?.ext, 10) ?? '').toLowerCase();
  if (!UPLOAD_EXT[kind].includes(ext)) throw new ApiError('INVALID_INPUT', { message_ar: 'نوع الملف مش مدعوم.' });
  const itemId = str(body?.item_id, 60);

  const db = svc(c);
  const { data: lesson } = await db.from('lessons').select('id').eq('id', lessonId).maybeSingle();
  if (!lesson) throw new ApiError('NOT_FOUND');

  const itemSpec = ITEM_KINDS[kind];
  if (itemSpec) {
    if (!itemId) throw new ApiError('INVALID_INPUT');
    const { data: item } = await db.from(itemSpec.table).select('id').eq('id', itemId).eq('lesson_id', lessonId).maybeSingle();
    if (!item) throw new ApiError('NOT_FOUND');
  }

  const ts = Date.now();
  let key: string;
  if (kind === 'video') key = `lessons/${lessonId}/video-${ts}.${ext}`;
  else if (kind === 'poster') key = `lessons/${lessonId}/poster-${ts}.${ext}`;
  else if (kind === 'phrase_audio') key = `lessons/${lessonId}/phrases/${itemId}-${ts}.${ext}`;
  else if (kind === 'card_audio') key = `lessons/${lessonId}/cards/${itemId}-audio-${ts}.${ext}`;
  else if (kind === 'card_image') key = `lessons/${lessonId}/cards/${itemId}-image-${ts}.${ext}`;
  else key = `lessons/${lessonId}/quiz/${itemId}-${ts}.${ext}`;

  const bucket = mediaBucket(c, kind);
  const url = await presignPut(c.env, bucket, key, 300);
  await audit(c, actor.userId, 'lesson.upload-url', lessonId, { kind, key, item_id: itemId });
  return ok(c, { upload_url: url, key, bucket, expires_in: 300 });
});

// POST /api/admin/lessons/:id/media — يربط الملف المرفوع بالدرس أو العنصر
adminRoutes.post('/lessons/:id/media', async (c: Ctx) => {
  const actor = staff(c);
  const lessonId = c.req.param('id') ?? '';
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const key = str(body?.key, 500);
  const kind = parseKind(body?.kind);
  const itemId = str(body?.item_id, 60);
  if (!key || !kind) throw new ApiError('INVALID_INPUT');
  if (!key.startsWith(`lessons/${lessonId}/`)) throw new ApiError('INVALID_INPUT');

  const db = svc(c);
  const { data: lesson } = await db
    .from('lessons')
    .select('id, video_key, poster_key')
    .eq('id', lessonId)
    .maybeSingle();
  if (!lesson) throw new ApiError('NOT_FOUND');
  const lessonRow = lesson as { video_key: string | null; poster_key: string | null };

  const itemSpec = ITEM_KINDS[kind];
  if (itemSpec && !itemId) throw new ApiError('INVALID_INPUT');

  const bucket = mediaBucket(c, kind);
  const head = await headObject(c.env, bucket, key);
  if (!head.exists) throw new ApiError('NOT_FOUND', { message_ar: 'الملف مش موجود في التخزين. ارفع الملف تاني.' });
  if (head.size > 50 * 1024 * 1024) throw new ApiError('INVALID_INPUT', { message_ar: 'حجم الملف أكبر من 50 ميجا.' });

  if (!itemSpec) {
    const patch = kind === 'video' ? { video_key: key } : { poster_key: key };
    const oldKey = kind === 'video' ? lessonRow.video_key : lessonRow.poster_key;
    const { data, error } = await db.from('lessons').update(patch).eq('id', lessonId).select().single();
    if (error || !data) throw new ApiError('NOT_FOUND');
    if (oldKey && oldKey !== key) await removeObject(c.env, bucket, oldKey);
    await audit(c, actor.userId, 'lesson.media', lessonId, { kind, key, size: head.size });
    return ok(c, { lesson: data });
  }

  const { data: item } = await db
    .from(itemSpec.table)
    .select('id, lesson_id, ' + itemSpec.column)
    .eq('id', itemId as string)
    .eq('lesson_id', lessonId)
    .maybeSingle();
  if (!item) throw new ApiError('NOT_FOUND');
  const oldKey = (item as unknown as Record<string, unknown>)[itemSpec.column] as string | null;
  const { error } = await db
    .from(itemSpec.table)
    .update({ [itemSpec.column]: key })
    .eq('id', itemId as string)
    .eq('lesson_id', lessonId);
  if (error) throw new ApiError('INTERNAL');
  if (oldKey && oldKey !== key) await removeObject(c.env, bucket, oldKey);
  await audit(c, actor.userId, 'lesson.media', lessonId, { kind, item_id: itemId, key, size: head.size });
  return ok(c, { item: { id: itemId, kind, key } });
});

// ---- payments ----
adminRoutes.get('/payments', (c) => {
  const actor = staff(c);
  return (async () => {
    const db = svc(c);
    const status = c.req.query('status') ?? 'pending';
    let q = db.from('payments').select('id, user_id, plan_id, amount_piastres, currency, code, reference, sender_phone, status, created_at, confirmed_at, confirmed_by');
    if (status !== 'all') q = q.eq('status', status);
    const { data: pays } = await q.order('created_at', { ascending: false }).limit(100);
    const list = pays ?? [];
    const userIds = Array.from(new Set(list.map((p) => p.user_id as string)));
    const { data: profiles } = userIds.length
      ? await db.from('profiles').select('id, name, phone').in('id', userIds)
      : { data: [] as { id: string; name: string; phone: string | null }[] };
    const pmap = new Map((profiles ?? []).map((p) => [p.id as string, p]));
    const out = list.map((p) => ({ ...p, profile: pmap.get(p.user_id as string) ?? null }));
    return ok(c, { payments: out });
  })();
});

adminRoutes.post('/payments', async (c: Ctx) => {
  const actor = staff(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new ApiError('INVALID_INPUT');
  const paymentId = str(body.payment_id, 60);
  const action = body.action === 'confirm' ? 'confirm' : body.action === 'reject' ? 'reject' : null;
  if (!paymentId || !action) throw new ApiError('INVALID_INPUT');

  const db = svc(c);
  if (action === 'confirm') {
    const reference = str(body.reference, 120);
    if (!reference) throw new ApiError('INVALID_INPUT');
    const { data, error } = await db.rpc('confirm_payment', {
      p_payment_id: paymentId,
      p_actor: actor.userId,
      p_ref: reference,
    });
    if (error) {
      const mapped = mapPgError(error);
      if (mapped) throw mapped;
      console.error('confirm_payment failed', error.message);
      throw new ApiError('INTERNAL');
    }
    return ok(c, { result: data });
  }
  const reason = str(body.reason, 500) ?? '';
  const { data, error } = await db.rpc('reject_payment', {
    p_payment_id: paymentId,
    p_actor: actor.userId,
    p_reason: reason,
  });
  if (error) {
    const mapped = mapPgError(error);
    if (mapped) throw mapped;
    throw new ApiError('INTERNAL');
  }
  return ok(c, { result: data });
});

// ---- students ----
adminRoutes.get('/students', (c) => {
  const actor = staff(c);
  return (async () => {
    const db = svc(c);
    const { data: profiles } = await db
      .from('profiles')
      .select('id, name, phone, status, must_change_password, created_at')
      .eq('role', 'student')
      .order('created_at', { ascending: false })
      .limit(200);
    const list = profiles ?? [];
    const ids = list.map((p) => p.id as string);
    const [subsQ, devicesQ] = await Promise.all([
      ids.length
        ? db.from('subscriptions').select('user_id, ends_at, revoked_at').in('user_id', ids)
        : Promise.resolve({ data: [] as unknown[] }),
      ids.length
        ? db.from('devices').select('id, user_id, label, slot, last_seen_at, revoked_at').in('user_id', ids)
        : Promise.resolve({ data: [] as unknown[] }),
    ]);
    const subs = (subsQ.data ?? []) as { user_id: string; ends_at: string; revoked_at: string | null }[];
    const devs = (devicesQ.data ?? []) as {
      id: string;
      user_id: string;
      label: string;
      slot: number;
      last_seen_at: string;
      revoked_at: string | null;
    }[];
    const out = list.map((p) => {
      const uid = p.id as string;
      const activeSub = subs
        .filter((s) => s.user_id === uid && !s.revoked_at && new Date(s.ends_at).getTime() > Date.now())
        .sort((a, b) => (a.ends_at < b.ends_at ? 1 : -1))[0];
      const devices = devs.filter((d) => d.user_id === uid && !d.revoked_at);
      return { ...p, subscription_ends_at: activeSub?.ends_at ?? null, devices };
    });
    return ok(c, { students: out });
  })();
});

adminRoutes.post('/students', async (c: Ctx) => {
  const actor = staff(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new ApiError('INVALID_INPUT');
  const studentId = str(body.student_id, 60);
  const action = str(body.action, 40);
  if (!studentId || !action) throw new ApiError('INVALID_INPUT');

  const db = svc(c);
  const { data: profile } = await db.from('profiles').select('id, phone, status').eq('id', studentId).eq('role', 'student').maybeSingle();
  if (!profile) throw new ApiError('NOT_FOUND');

  if (action === 'suspend') {
    await db.from('profiles').update({ status: 'suspended' }).eq('id', studentId);
    await db.from('devices').update({ revoked_at: new Date().toISOString() }).eq('user_id', studentId).is('revoked_at', null);
    await db.from('app_sessions').update({ revoked_at: new Date().toISOString() }).eq('user_id', studentId).is('revoked_at', null);
    await audit(c, actor.userId, 'student.suspend', studentId, {});
    return ok(c, { updated: true });
  }
  if (action === 'activate') {
    await db.from('profiles').update({ status: 'active' }).eq('id', studentId);
    await audit(c, actor.userId, 'student.activate', studentId, {});
    return ok(c, { updated: true });
  }
  if (action === 'revoke_device') {
    const deviceId = str(body.device_id, 60);
    if (!deviceId) throw new ApiError('INVALID_INPUT');
    const { data } = await db.rpc('revoke_device', { p_user: studentId, p_device_id: deviceId });
    if (data !== true) throw new ApiError('NOT_FOUND');
    await audit(c, actor.userId, 'student.device_revoke', studentId, { device_id: deviceId });
    return ok(c, { revoked: true });
  }
  if (action === 'revoke_all_devices') {
    await db.from('devices').update({ revoked_at: new Date().toISOString() }).eq('user_id', studentId).is('revoked_at', null);
    await db.from('app_sessions').update({ revoked_at: new Date().toISOString() }).eq('user_id', studentId).is('revoked_at', null);
    await audit(c, actor.userId, 'student.devices_revoke_all', studentId, {});
    return ok(c, { revoked: true });
  }
  throw new ApiError('INVALID_INPUT');
});

// POST /api/admin/students/reset-password
adminRoutes.post('/students/reset-password', async (c: Ctx) => {
  const actor = staff(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const studentId = str(body?.student_id, 60);
  const confirmPhone = str(body?.confirm_phone, 40);
  if (!studentId || !confirmPhone) throw new ApiError('INVALID_INPUT');

  const db = svc(c);
  const { data: profile } = await db
    .from('profiles')
    .select('id, phone, role')
    .eq('id', studentId)
    .eq('role', 'student')
    .maybeSingle();
  if (!profile) throw new ApiError('NOT_FOUND');
  if ((profile as { phone: string | null }).phone !== confirmPhone) throw new ApiError('INVALID_INPUT');

  // باسورد مؤقت (10 أحرف)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const arr = new Uint8Array(10);
  crypto.getRandomValues(arr);
  const temp = [...arr].map((b) => chars[b % chars.length]).join('');

  const { error: updErr } = await db.auth.admin.updateUserById(studentId, { password: temp });
  if (updErr) {
    console.error('reset password failed', updErr.message);
    throw new ApiError('INTERNAL');
  }

  await db.from('profiles').update({ must_change_password: true }).eq('id', studentId);
  await db.from('app_sessions').update({ revoked_at: new Date().toISOString() }).eq('user_id', studentId).is('revoked_at', null);
  await db.from('devices').update({ revoked_at: new Date().toISOString() }).eq('user_id', studentId).is('revoked_at', null);

  await audit(c, actor.userId, 'student.reset_password', studentId, { by: actor.userId });
  return ok(c, { temporary_password: temp, must_change_password: true });
});

// ---- settings ----
adminRoutes.get('/settings', (c) => {
  const actor = staff(c);
  return (async () => {
    const db = svc(c);
    const [settingsQ, plansQ] = await Promise.all([
      db.from('app_settings').select('*').eq('id', 1).maybeSingle(),
      db.from('plans').select('*').order('sort_order', { ascending: true }),
    ]);
    return ok(c, { settings: settingsQ.data ?? null, plans: plansQ.data ?? [] });
  })();
});

adminRoutes.patch('/settings', async (c: Ctx) => {
  const actor = staff(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new ApiError('INVALID_INPUT');
  const patch: Record<string, unknown> = {};
  if (typeof body.free_lessons_enabled === 'boolean') patch.free_lessons_enabled = body.free_lessons_enabled;
  if (typeof body.max_devices === 'number') patch.max_devices = body.max_devices;
  if (typeof body.instapay_handle === 'string') patch.instapay_handle = body.instapay_handle.slice(0, 200);
  if (typeof body.instapay_name === 'string') patch.instapay_name = body.instapay_name.slice(0, 200);
  if (typeof body.whatsapp_support === 'string') patch.whatsapp_support = body.whatsapp_support.slice(0, 200);
  if (Object.keys(patch).length === 0) throw new ApiError('INVALID_INPUT');
  patch.updated_at = new Date().toISOString();
  const db = svc(c);
  const { data, error } = await db.from('app_settings').update(patch).eq('id', 1).select().single();
  if (error || !data) throw new ApiError('INTERNAL');
  await audit(c, actor.userId, 'settings.update', 'app_settings', patch);
  return ok(c, { settings: data });
});

// POST /api/admin/account/password — تغيير باسورد حساب الأدمن الحالي
adminRoutes.post('/account/password', async (c: Ctx) => {
  const actor = staff(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const current = typeof body?.current_password === 'string' ? body.current_password : '';
  const next = typeof body?.new_password === 'string' ? body.new_password : '';
  if (!current) throw new ApiError('INVALID_INPUT', { message_ar: 'أدخل الباسورد الحالي.' });
  if (next.length < 8 || next.length > 72) {
    throw new ApiError('INVALID_INPUT', { message_ar: 'الباسورد الجديد لازم يكون من 8 لـ 72 حرف.' });
  }

  const db = svc(c);
  const { data: userData, error: userErr } = await db.auth.admin.getUserById(actor.userId);
  const email = userData?.user?.email;
  if (userErr || !email) throw new ApiError('INTERNAL');

  // تحقق من الباسورد الحالي بتسجيل دخول عند سوبابيز
  const verify = await fetch(`${c.env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: c.env.SUPABASE_SERVICE_ROLE_KEY },
    body: JSON.stringify({ email, password: current }),
  });
  if (!verify.ok) throw new ApiError('INVALID_INPUT', { message_ar: 'الباسورد الحالي غلط.' });

  const { error: updErr } = await db.auth.admin.updateUserById(actor.userId, { password: next });
  if (updErr) throw new ApiError('INTERNAL');
  await db.from('profiles').update({ must_change_password: false }).eq('id', actor.userId);
  await audit(c, actor.userId, 'account.password_change', actor.userId, {});
  return ok(c, { changed: true });
});

// POST /api/admin/plans (upsert)
adminRoutes.post('/plans', async (c: Ctx) => {
  const actor = staff(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new ApiError('INVALID_INPUT');
  const id = str(body.id, 40);
  const name_ar = str(body.name_ar, 120);
  if (!id || !name_ar) throw new ApiError('INVALID_INPUT');
  const months = typeof body.months === 'number' ? Math.trunc(body.months) : 6;
  if (months < 1) throw new ApiError('INVALID_INPUT');
  const price_piastres = typeof body.price_piastres === 'number' ? Math.trunc(body.price_piastres) : 0;
  if (price_piastres < 0) throw new ApiError('INVALID_INPUT');
  const currency = body.currency === 'EGP' ? 'EGP' : body.currency === 'EUR' ? 'EUR' : 'EUR';
  const is_active = body.is_active !== false;
  const sort_order = typeof body.sort_order === 'number' ? body.sort_order : 0;
  const db = svc(c);
  const { data, error } = await db
    .from('plans')
    .upsert({ id, name_ar, months, price_piastres, currency, is_active, sort_order }, { onConflict: 'id' })
    .select()
    .single();
  if (error) throw new ApiError('INVALID_INPUT');
  await audit(c, actor.userId, 'plan.upsert', id, { name_ar, months, price_piastres });
  return ok(c, { plan: data });
});
