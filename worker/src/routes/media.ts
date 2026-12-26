import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../lib/supabase';
import { svc } from '../lib/supabase';
import { guard } from '../lib/session';
import { ApiError, ok } from '../lib/errors';
import { presignGet } from '../lib/r2';
import type { MediaKind, SignedItem, SignedMediaResponse } from '../../shared/api';

export const mediaRoutes = new Hono<AppEnv>();

interface MediaItemReq {
  kind: MediaKind;
  id: string;
}

// POST /api/media/sign
mediaRoutes.post('/sign', guard, async (c: Ctx) => {
  const actor = c.get('actor');
  const body = (await c.req.json().catch(() => null)) as {
    lesson_id?: unknown;
    items?: unknown;
  } | null;
  const lessonId = typeof body?.lesson_id === 'string' ? body.lesson_id : '';
  if (!lessonId) throw new ApiError('INVALID_INPUT');
  if (!Array.isArray(body?.items)) throw new ApiError('INVALID_INPUT');
  const items = body!.items as MediaItemReq[];
  if (items.length === 0 || items.length > 20) throw new ApiError('INVALID_INPUT');

  const db = svc(c);
  // وصول
  const { data: canAccess } = await db.rpc('svc_user_can_access', {
    p_user: actor.userId,
    p_lesson: lessonId,
  });
  if (canAccess !== true) throw new ApiError('NO_ACCESS');

  const { data: lesson } = await db
    .from('lessons')
    .select('id, video_key, poster_key, is_published')
    .eq('id', lessonId)
    .maybeSingle();
  if (!lesson || !(lesson as { is_published: boolean }).is_published) throw new ApiError('NOT_FOUND');

  const lessonRow = lesson as { video_key: string | null; poster_key: string | null };

  // جلب المحتوى للتحقق من المفاتيح
  const [phrasesQ, cardsQ, quizQ] = await Promise.all([
    db.from('phrases').select('id, audio_key').eq('lesson_id', lessonId),
    db.from('flashcards').select('id, audio_key, image_key').eq('lesson_id', lessonId),
    db.from('quiz_questions').select('id, audio_key').eq('lesson_id', lessonId),
  ]);
  const phraseMap = new Map((phrasesQ.data ?? []).map((p) => [p.id, p.audio_key as string | null]));
  const cardMap = new Map(
    (cardsQ.data ?? []).map((c) => [c.id, { audio: c.audio_key as string | null, image: c.image_key as string | null }])
  );
  const quizMap = new Map((quizQ.data ?? []).map((q) => [q.id, q.audio_key as string | null]));

  const signed: SignedItem[] = [];
  const missing: { kind: MediaKind; id: string }[] = [];

  for (const it of items) {
    if (!it || typeof it.id !== 'string') throw new ApiError('INVALID_INPUT');
    const kind = it.kind;
    if (kind === 'lesson_video') {
      if (!lessonRow.video_key) {
        missing.push({ kind, id: it.id });
        continue;
      }
      signed.push({
        kind,
        id: it.id,
        url: await presignGet(c.env, lessonRow.video_key, 600),
        expires_at: new Date(Date.now() + 600 * 1000).toISOString(),
      });
      continue;
    }
    if (kind === 'phrase_audio') {
      const key = phraseMap.get(it.id);
      if (!key) {
        missing.push({ kind, id: it.id });
        continue;
      }
      signed.push({
        kind,
        id: it.id,
        url: await presignGet(c.env, key, 3600),
        expires_at: new Date(Date.now() + 3600 * 1000).toISOString(),
      });
      continue;
    }
    if (kind === 'card_audio') {
      const key = cardMap.get(it.id)?.audio ?? null;
      if (!key) {
        missing.push({ kind, id: it.id });
        continue;
      }
      signed.push({
        kind,
        id: it.id,
        url: await presignGet(c.env, key, 3600),
        expires_at: new Date(Date.now() + 3600 * 1000).toISOString(),
      });
      continue;
    }
    if (kind === 'card_image') {
      const key = cardMap.get(it.id)?.image ?? null;
      if (!key) {
        missing.push({ kind, id: it.id });
        continue;
      }
      signed.push({
        kind,
        id: it.id,
        url: await presignGet(c.env, key, 3600),
        expires_at: new Date(Date.now() + 3600 * 1000).toISOString(),
      });
      continue;
    }
    if (kind === 'quiz_audio') {
      const key = quizMap.get(it.id) ?? null;
      if (!key) {
        missing.push({ kind, id: it.id });
        continue;
      }
      signed.push({
        kind,
        id: it.id,
        url: await presignGet(c.env, key, 3600),
        expires_at: new Date(Date.now() + 3600 * 1000).toISOString(),
      });
      continue;
    }
    throw new ApiError('INVALID_INPUT');
  }

  const posterUrl = lessonRow.poster_key
    ? `${c.env.PUBLIC_MEDIA_HOST.replace(/\/$/, '')}/${lessonRow.poster_key}`
    : null;

  const payload: SignedMediaResponse = { lesson_id: lessonId, poster_url: posterUrl, items: signed, missing };
  return ok(c, payload);
});
