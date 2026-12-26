'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import type { SignedMediaResponse, QuizSubmitResponse } from '@shared/api';

interface Phrase { id: string; position: number; text_it: string; text_ar: string; pronunciation_ar: string; note_ar: string; audio_key: string | null; start_sec: number; }
interface Card { id: string; position: number; front_it: string; back_ar: string; image_key: string | null; audio_key: string | null; }
interface Q { id: string; position: number; kind: string; question_ar: string; explanation_ar: string; audio_key: string | null; options: string[]; }

function LessonInner() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);

  const [lesson, setLesson] = useState<{ title_ar: string; title_it: string; video_key: string | null; poster_key: string | null } | null>(null);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [questions, setQuestions] = useState<Q[]>([]);
  const [media, setMedia] = useState<SignedMediaResponse | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<QuizSubmitResponse | null>(null);
  const [step, setStep] = useState<'video' | 'phrases' | 'cards' | 'quiz'>('video');
  const [err, setErr] = useState('');
  const [blurred, setBlurred] = useState(false);

  useEffect(() => {
    function onVis() { setBlurred(document.hidden); if (document.hidden && videoRef.current) videoRef.current.pause(); }
    document.addEventListener('visibilitychange', onVis);
    function onCtx(e: MouseEvent) { e.preventDefault(); }
    document.addEventListener('contextmenu', onCtx);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('contextmenu', onCtx);
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) { router.push('/login/'); return; }
      const { data: l } = await supabase.from('lessons').select('title_ar, title_it, video_key, poster_key').eq('id', id).maybeSingle();
      if (!l) { setErr('الدرس مش موجود أو ما عندك وصول.'); return; }
      setLesson(l as typeof lesson);

      const [p, c, q] = await Promise.all([
        supabase.from('phrases').select('*').eq('lesson_id', id).order('position'),
        supabase.from('flashcards').select('*').eq('lesson_id', id).order('position'),
        supabase.from('quiz_questions').select('*').eq('lesson_id', id).order('position'),
      ]);
      setPhrases((p.data as Phrase[]) ?? []);
      setCards((c.data as Card[]) ?? []);
      setQuestions(((q.data as unknown[]) ?? []).map((x) => ({ ...(x as Q), options: (x as { options: string[] }).options ?? [] })));

      const items: { kind: string; id: string }[] = [{ kind: 'lesson_video', id: 'video' }];
      for (const ph of (p.data as Phrase[]) ?? []) if (ph.audio_key) items.push({ kind: 'phrase_audio', id: ph.id });
      for (const cd of (c.data as Card[]) ?? []) {
        if (cd.audio_key) items.push({ kind: 'card_audio', id: cd.id });
        if (cd.image_key) items.push({ kind: 'card_image', id: cd.id });
      }
      for (const qq of (q.data as Q[]) ?? []) if (qq.audio_key) items.push({ kind: 'quiz_audio', id: qq.id });
      const r = await api<SignedMediaResponse>('/api/media/sign', {
        method: 'POST',
        body: JSON.stringify({ lesson_id: id, items }),
      });
      if (r.ok) setMedia(r.data);
      else setErr(r.error.message_ar);
    })();
  }, [id, router]);

  function mediaUrl(kind: string, itemId: string): string | null {
    if (!media) return null;
    if (kind === 'poster') return media.poster_url;
    const it = media.items.find((x) => x.kind === kind && x.id === itemId);
    return it?.url ?? null;
  }

  function playPhrase(ph: Phrase) {
    const url = mediaUrl('phrase_audio', ph.id);
    if (url) new Audio(url).play().catch(() => {});
    if (videoRef.current) {
      videoRef.current.currentTime = Number(ph.start_sec) || 0;
      videoRef.current.play().catch(() => {});
    }
  }

  async function saveProgress(s: 'video' | 'phrases' | 'cards' | 'quiz') {
    setStep(s);
    const { data: sess } = await supabase.auth.getSession();
    if (!sess.session) return;
    await supabase.from('lesson_progress').upsert(
      { user_id: sess.session.user.id, lesson_id: id, step: s, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,lesson_id' }
    );
  }

  async function submitQuiz() {
    const ans = questions.map((q) => ({ question_id: q.id, answer_index: answers[q.id] ?? -1 }));
    const r = await api<QuizSubmitResponse>('/api/quiz/submit', {
      method: 'POST',
      body: JSON.stringify({ lesson_id: id, answers: ans }),
    });
    if (r.ok) {
      setQuizResult(r.data);
      saveProgress('quiz');
    } else setErr(r.error.message_ar);
  }

  if (err) return <main className="container mt"><p className="error">{err}</p><a href="/app/">رجوع</a></main>;
  if (!lesson) return <main className="container mt"><p>جارٍ التحميل...</p></main>;

  const videoUrl = mediaUrl('lesson_video', 'video');

  return (
    <main className="container no-select" style={{ paddingTop: 16, paddingBottom: 60, maxWidth: 460, margin: '0 auto' }}>
      <div className="blur-overlay" style={{ display: blurred ? 'block' : 'none' }} />
      <h2>{lesson.title_ar}</h2>
      <p style={{ color: 'var(--muted)' }}>{lesson.title_it}</p>

      <div className="card" style={{ padding: 8 }}>
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            poster={media?.poster_url ?? undefined}
            controls
            playsInline
            style={{ width: '100%', borderRadius: 12, background: '#000' }}
            onEnded={() => saveProgress('video')}
          />
        ) : (
          <p>لا يوجد فيديو.</p>
        )}
      </div>

      <div className="row mt" style={{ justifyContent: 'center' }}>
        {(['video', 'phrases', 'cards', 'quiz'] as const).map((s) => (
          <button key={s} className={`btn ${step === s ? '' : 'secondary'}`} style={{ padding: '8px 12px', fontSize: 14 }} onClick={() => saveProgress(s)}>
            {s === 'video' ? 'فيديو' : s === 'phrases' ? 'عبارات' : s === 'cards' ? 'كروت' : 'اختبار'}
          </button>
        ))}
      </div>

      {step === 'phrases' && (
        <section className="mt">
          <h3>العبارات</h3>
          <div className="grid" style={{ gap: 10 }}>
            {phrases.map((ph) => (
              <div key={ph.id} className="card" style={{ padding: 14, cursor: 'pointer' }} onClick={() => playPhrase(ph)}>
                <div style={{ fontWeight: 700, fontSize: 18 }}>{ph.text_it}</div>
                <div>{ph.text_ar}</div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>{ph.pronunciation_ar}</div>
                {ph.note_ar && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{ph.note_ar}</div>}
                {mediaUrl('phrase_audio', ph.id) && <audio src={mediaUrl('phrase_audio', ph.id)!} controls style={{ width: '100%', marginTop: 6 }} />}
              </div>
            ))}
          </div>
        </section>
      )}

      {step === 'cards' && (
        <section className="mt">
          <h3>الكروت</h3>
          <div className="grid" style={{ gap: 10 }}>
            {cards.map((cd) => {
              const imgUrl = mediaUrl('card_image', cd.id);
              const audUrl = mediaUrl('card_audio', cd.id);
              return (
                <div key={cd.id} className="card" style={{ padding: 14 }}>
                  {imgUrl && <img src={imgUrl} alt={cd.front_it} style={{ width: '100%', borderRadius: 8, marginBottom: 8 }} />}
                  <div style={{ fontWeight: 700 }}>{cd.front_it}</div>
                  <div>{cd.back_ar}</div>
                  {audUrl && <audio src={audUrl} controls style={{ width: '100%', marginTop: 6 }} />}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {step === 'quiz' && (
        <section className="mt">
          <h3>الاختبار</h3>
          {questions.map((q) => (
            <div key={q.id} className="card" style={{ padding: 14, marginBottom: 10 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>{q.question_ar}</div>
              {q.audio_key && mediaUrl('quiz_audio', q.id) && (
                <audio src={mediaUrl('quiz_audio', q.id)!} controls style={{ width: '100%', marginBottom: 8 }} />
              )}
              <div className="grid" style={{ gap: 6 }}>
                {q.options.map((opt, idx) => (
                  <label key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: 8, border: '1px solid var(--border)', borderRadius: 8, cursor: 'pointer' }}>
                    <input type="radio" name={q.id} checked={answers[q.id] === idx} onChange={() => setAnswers((a) => ({ ...a, [q.id]: idx }))} />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
              {quizResult && (
                <div className="mt">
                  <span className={quizResult.results.find((r) => r.question_id === q.id)?.correct ? 'success-text' : 'error'}>
                    {quizResult.results.find((r) => r.question_id === q.id)?.correct ? 'صح' : 'خطأ'}
                  </span>
                  <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
                    {quizResult.results.find((r) => r.question_id === q.id)?.explanation_ar}
                  </p>
                </div>
              )}
            </div>
          ))}
          {!quizResult && (
            <button className="btn mt" onClick={submitQuiz}>إرسال الإجابات</button>
          )}
          {quizResult && (
            <div className="card center mt">
              <h3>النتيجة: {quizResult.score}/{quizResult.total}</h3>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

export default function LessonPage() {
  return (
    <Suspense fallback={<main className="container mt"><p>جارٍ التحميل...</p></main>}>
      <LessonInner />
    </Suspense>
  );
}
