import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../lib/supabase';
import { svc } from '../lib/supabase';
import { guard } from '../lib/session';
import { ApiError, ok } from '../lib/errors';
import type { QuizSubmitResponse } from '../../shared/api';

export const quizRoutes = new Hono<AppEnv>();

// POST /api/quiz/submit
quizRoutes.post('/submit', guard, async (c: Ctx) => {
  const actor = c.get('actor');
  const body = (await c.req.json().catch(() => null)) as {
    lesson_id?: unknown;
    answers?: unknown;
  } | null;
  const lessonId = typeof body?.lesson_id === 'string' ? body.lesson_id : '';
  if (!lessonId) throw new ApiError('INVALID_INPUT');
  if (!Array.isArray(body?.answers)) throw new ApiError('INVALID_INPUT');

  const db = svc(c);
  const { data: canAccess } = await db.rpc('svc_user_can_access', {
    p_user: actor.userId,
    p_lesson: lessonId,
  });
  if (canAccess !== true) throw new ApiError('NO_ACCESS');

  const { data: questions } = await db
    .from('quiz_questions')
    .select('id, position, explanation_ar')
    .eq('lesson_id', lessonId)
    .order('position', { ascending: true });
  const qList = (questions ?? []) as { id: string; position: number; explanation_ar: string }[];
  if (qList.length === 0) throw new ApiError('NOT_FOUND');

  const qIds = qList.map((q) => q.id);
  const { data: answerRows } = await db.from('quiz_answers').select('question_id, answer_index').in('question_id', qIds);
  const answerMap = new Map((answerRows ?? []).map((a) => [a.question_id as string, a.answer_index as number]));

  const submitted = new Map<string, number>();
  for (const a of body!.answers as Array<{ question_id?: unknown; answer_index?: unknown }>) {
    if (typeof a?.question_id === 'string' && typeof a.answer_index === 'number') {
      submitted.set(a.question_id, a.answer_index);
    }
  }

  let score = 0;
  const results: QuizSubmitResponse['results'] = [];
  for (const q of qList) {
    const correctIndex = answerMap.get(q.id);
    const given = submitted.get(q.id);
    const correct = typeof correctIndex === 'number' && given === correctIndex;
    if (correct) score += 1;
    results.push({ question_id: q.id, correct, explanation_ar: q.explanation_ar });
  }

  const { data: prevBest } = await db
    .from('quiz_attempts')
    .select('score, total')
    .eq('user_id', actor.userId)
    .eq('lesson_id', lessonId)
    .order('score', { ascending: false })
    .limit(1);
  const prev = (prevBest?.[0] as { score: number; total: number } | undefined) ?? null;

  await db.from('quiz_attempts').insert({
    user_id: actor.userId,
    lesson_id: lessonId,
    score,
    total: qList.length,
  });

  const best_score = Math.max(score, prev?.score ?? 0);
  const best_total = prev && prev.score > score ? prev.total : qList.length;

  return ok(c, { score, total: qList.length, best_score, best_total, results });
});
