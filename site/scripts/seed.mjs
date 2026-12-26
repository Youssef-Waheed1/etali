import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const args = process.argv.slice(2);
const target = args.includes('--target') ? args[args.indexOf('--target') + 1] : 'staging';
const root = path.resolve(process.cwd(), '..');

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
function walk(dir, name) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const full = path.join(dir, e.name);
    const f = path.join(full, name);
    if (fs.existsSync(f)) out.push(f);
    out.push(...walk(full, name));
  }
  return out;
}

async function upsertTrade(t) {
  const { error } = await db.from('trades').upsert(
    { id: t.id, name_ar: t.name_ar, name_it: t.name_it, sort_order: t.sort_order, is_active: t.is_active },
    { onConflict: 'id' }
  );
  if (error) throw error;
  console.log('trade upserted:', t.id);
}

async function upsertLesson(lesson, tradeId) {
  const { data: existing } = await db.from('lessons').select('id').eq('id', lesson.id).maybeSingle();
  if (existing) {
    const { error } = await db.from('lessons').update({
      trade_id: tradeId,
      slug: lesson.slug,
      title_ar: lesson.title_ar,
      title_it: lesson.title_it,
      situation_ar: lesson.situation_ar,
    }).eq('id', lesson.id);
    if (error) throw error;
    console.log('lesson updated (protected fields untouched):', lesson.id);
  } else {
    const { error } = await db.from('lessons').insert({
      id: lesson.id,
      trade_id: tradeId,
      slug: lesson.slug,
      title_ar: lesson.title_ar,
      title_it: lesson.title_it,
      situation_ar: lesson.situation_ar,
      is_free: false,
      is_published: false,
      sort_order: 0,
    });
    if (error) throw error;
    console.log('lesson inserted:', lesson.id);
  }
}

async function upsertPhrases(lessonId, phrases) {
  for (const p of phrases) {
    const { error } = await db.from('phrases').upsert(
      {
        id: p.id,
        lesson_id: lessonId,
        position: p.position,
        text_it: p.text_it,
        text_ar: p.text_ar,
        pronunciation_ar: p.pronunciation_ar,
        note_ar: p.note_ar,
        audio_key: p.audio_key,
        start_sec: p.start_sec,
      },
      { onConflict: 'id' }
    );
    if (error) throw error;
  }
  console.log('phrases upserted:', phrases.length);
}

async function upsertCards(lessonId, cards) {
  for (const c of cards) {
    const { error } = await db.from('flashcards').upsert(
      {
        id: c.id,
        lesson_id: lessonId,
        position: c.position,
        front_it: c.front_it,
        back_ar: c.back_ar,
        image_key: c.image_key,
        audio_key: c.audio_key,
      },
      { onConflict: 'id' }
    );
    if (error) throw error;
  }
  console.log('cards upserted:', cards.length);
}

async function upsertQuiz(lessonId, quiz) {
  for (const q of quiz) {
    const { error } = await db.from('quiz_questions').upsert(
      {
        id: q.id,
        lesson_id: lessonId,
        position: q.position,
        kind: q.kind,
        question_ar: q.question_ar,
        explanation_ar: q.explanation_ar,
        audio_key: q.audio_key,
        options: q.options,
      },
      { onConflict: 'id' }
    );
    if (error) throw error;
    const { error: aerr } = await db.from('quiz_answers').upsert(
      { question_id: q.id, answer_index: q.answer },
      { onConflict: 'question_id' }
    );
    if (aerr) throw aerr;
  }
  console.log('quiz upserted:', quiz.length);
}

async function main() {
  console.log('target:', target);
  const tradeFiles = walk(path.join(root, 'content', 'trades'), 'trade.json');
  for (const tf of tradeFiles) {
    const t = readJson(tf);
    await upsertTrade(t);
    const lessonsDir = path.join(path.dirname(tf), 'lessons');
    const lessonFiles = walk(lessonsDir, 'lesson.json');
    for (const lf of lessonFiles) {
      const lesson = readJson(lf);
      await upsertLesson(lesson, t.id);
      await upsertPhrases(lesson.id, lesson.phrases ?? []);
      await upsertCards(lesson.id, lesson.cards ?? []);
      await upsertQuiz(lesson.id, lesson.quiz ?? []);
    }
  }
  console.log('seed done');
}

main().catch((e) => { console.error(e); process.exit(1); });
