'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { AppNav, PageFooter } from '@/components/AppNav';
import type { MeResponse, SignedMediaResponse, QuizSubmitResponse } from '@shared/api';

interface Phrase { id: string; position: number; text_it: string; text_ar: string; pronunciation_ar: string; note_ar: string; audio_key: string | null; start_sec: number; }
interface Card { id: string; position: number; front_it: string; back_ar: string; image_key: string | null; audio_key: string | null; }
interface Q { id: string; position: number; kind: string; question_ar: string; explanation_ar: string; audio_key: string | null; options: string[]; }

function LessonInner() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const cardAudioRef = useRef<HTMLAudioElement>(null);

  const [lesson, setLesson] = useState<{ title_ar: string; title_it: string; video_key: string | null; poster_key: string | null } | null>(null);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [questions, setQuestions] = useState<Q[]>([]);
  const [media, setMedia] = useState<SignedMediaResponse | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<QuizSubmitResponse | null>(null);
  const [step, setStep] = useState<'video' | 'phrases' | 'cards' | 'quiz'>('video');
  const [err, setErr] = useState('');
  const [soundErr, setSoundErr] = useState('');
  const [blurred, setBlurred] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [userId, setUserId] = useState('');

  // الكروت: كارت واحد في المرة + قلب + عرفت/مش عرفت
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [cardDone, setCardDone] = useState(false);
  const [cardStats, setCardStats] = useState({ known: 0, again: 0 });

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
      setUserId(s.session.user.id);

      const meR = await api<MeResponse>('/api/me');
      if (!meR.ok) {
        if (meR.error.code === 'AUTH_REQUIRED' || meR.error.code === 'SESSION_REVOKED') { router.push('/login/'); return; }
        setErr(meR.error.message_ar); return;
      }
      const staff = meR.data.profile.role === 'owner' || meR.data.profile.role === 'admin';
      setIsStaff(staff);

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
    setSoundErr('');
    const url = mediaUrl('phrase_audio', ph.id);
    if (url) {
      const a = new Audio(url);
      a.play().catch(() => setSoundErr('مشكلة في تشغيل الصوت. جرب تاني.'));
    } else {
      setSoundErr('الصوت مش متاح دلوقتي.');
    }
    // نقل المشهد إلى لحظة العبارة (بدون تشغيل الفيديو تلقائيًا عشان لا يتداخل الصوت)
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = Number(ph.start_sec) || 0;
    }
  }

  async function saveProgress(s: 'video' | 'phrases' | 'cards' | 'quiz') {
    setStep(s);
    if (s === 'cards') {
      setCardIndex(0);
      setFlipped(false);
      setCardDone(false);
      setCardStats({ known: 0, again: 0 });
    }
    if (s === 'quiz') {
      // منغير مسح نتيجة سابقة؛ إعادة المحاولة زرار لوحده
    }
    const { data: sess } = await supabase.auth.getSession();
    if (!sess.session) return;
    await supabase.from('lesson_progress').upsert(
      { user_id: sess.session.user.id, lesson_id: id, step: s, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,lesson_id' }
    );
  }

  async function markCard(card: Card, known: boolean) {
    setCardStats((s) => (known ? { known: s.known + 1, again: s.again } : { known: s.known, again: s.again + 1 }));
    if (userId) {
      const today = new Date().toISOString().slice(0, 10);
      await supabase.from('card_state').upsert(
        { user_id: userId, card_id: card.id, box: known ? 2 : 1, due_on: today },
        { onConflict: 'user_id,card_id' }
      );
    }
    if (cardIndex + 1 >= cards.length) {
      setCardDone(true);
    } else {
      setCardIndex((i) => i + 1);
      setFlipped(false);
    }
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

  function retryQuiz() {
    setAnswers({});
    setQuizResult(null);
  }

  if (err) return <main className="container mt"><p className="error">{err}</p><a href="/app/">رجوع للدروس</a></main>;
  if (!lesson) return <main className="container mt"><p>جارٍ التحميل...</p></main>;

  const videoUrl = mediaUrl('lesson_video', 'video');
  const currentCard = cards[cardIndex];

  return (
    <main className="container no-select" style={{ paddingTop: 16, paddingBottom: 60, maxWidth: 460, margin: '0 auto' }}>
      <div className="blur-overlay" style={{ display: blurred ? 'block' : 'none' }} />
      <AppNav isStaff={isStaff} />

      <h2>{lesson.title_ar}</h2>
      {lesson.title_it && <p style={{ color: 'var(--muted)' }}>{lesson.title_it}</p>}

      <div className="card" style={{ padding: 8 }}>
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            poster={media?.poster_url ?? undefined}
            controls
            playsInline
            preload="metadata"
            style={{ width: '100%', borderRadius: 12, background: '#000' }}
            onEnded={() => saveProgress('video')}
          />
        ) : (
          <div style={{ padding: 18, textAlign: 'center', color: 'var(--muted)' }}>
            {media?.poster_url && (
              <img src={media.poster_url} alt="" style={{ width: '100%', borderRadius: 12, marginBottom: 10 }} />
            )}
            الفيديو قريب.
          </div>
        )}
      </div>

      <div className="step-tabs">
        {(['video', 'phrases', 'cards', 'quiz'] as const).map((s, i) => (
          <button key={s} className={`btn step-tab ${step === s ? '' : 'secondary'}`} aria-current={step === s ? 'step' : undefined} onClick={() => saveProgress(s)}>
            <span className="num">خطوة {i + 1}</span>
            <span>{s === 'video' ? 'الفيديو' : s === 'phrases' ? 'العبارات' : s === 'cards' ? 'الكروت' : 'الاختبار'}</span>
          </button>
        ))}
      </div>

      {step === 'phrases' && (
        <section className="mt">
          <h3>العبارات</h3>
          {soundErr && <p className="error" role="alert">{soundErr}</p>}
          {phrases.length === 0 && <p>مفيش عبارات لسه.</p>}
          <div className="grid" style={{ gap: 10 }}>
            {phrases.map((ph) => (
              <div key={ph.id} className="card" style={{ padding: 14 }}>
                <div style={{ fontWeight: 700, fontSize: 18 }}>{ph.text_it}</div>
                <div>{ph.text_ar}</div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>{ph.pronunciation_ar}</div>
                {ph.note_ar && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{ph.note_ar}</div>}
                <button
                  type="button"
                  className="btn secondary mt"
                  style={{ padding: '8px 14px', fontSize: 14, minHeight: 44 }}
                  aria-label={`اسمع العبارة: ${ph.text_it}`}
                  onClick={() => playPhrase(ph)}
                >
                  🔊 اسمع العبارة
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {step === 'cards' && (
        <section className="mt">
          <h3>الكروت</h3>
          {cards.length === 0 && <p>مفيش كروت لسه.</p>}
          {cards.length > 0 && cardDone && (
            <div className="card center">
              <h4>خلصت الكروت</h4>
              <p>عرفت: {cardStats.known} · محتاج مراجعة: {cardStats.again}</p>
              <button className="btn secondary" onClick={() => saveProgress('cards')}>راجع تاني</button>
            </div>
          )}
          {cards.length > 0 && !cardDone && currentCard && (
            <div>
              <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 6 }}>
                كارت {cardIndex + 1} من {cards.length}
              </p>
              <div className="card flip-card" onClick={() => setFlipped((f) => !f)}>
                {!flipped ? (
                  <>
                    <div className="front-it">{currentCard.front_it}</div>
                    <div style={{ fontSize: 13, color: 'var(--muted)' }}>اضغط على الكارت تشوف المعنى</div>
                  </>
                ) : (
                  <>
                    <div className="back-ar">{currentCard.back_ar}</div>
                    {mediaUrl('card_image', currentCard.id) && (
                      <img src={mediaUrl('card_image', currentCard.id)!} alt={currentCard.front_it} style={{ width: '100%', maxHeight: 160, objectFit: 'contain', borderRadius: 8 }} />
                    )}
                    <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--muted)' }}>{currentCard.front_it}</div>
                  </>
                )}
              </div>
              {mediaUrl('card_audio', currentCard.id) && (
                <audio ref={cardAudioRef} src={mediaUrl('card_audio', currentCard.id)!} controls style={{ width: '100%', marginTop: 8 }} />
              )}
              <div className="row mt" style={{ justifyContent: 'center' }}>
                <button className="btn" onClick={() => markCard(currentCard, true)}>عرفت</button>
                <button className="btn secondary" onClick={() => markCard(currentCard, false)}>مش عرفت</button>
              </div>
            </div>
          )}
        </section>
      )}

      {step === 'quiz' && (
        <section className="mt">
          <h3>الاختبار</h3>
          {questions.length === 0 && <p>مفيش أسئلة لسه.</p>}
          {questions.map((q) => {
            const audio = q.audio_key ? mediaUrl('quiz_audio', q.id) : null;
            const res = quizResult?.results.find((r) => r.question_id === q.id);
            return (
              <div key={q.id} className="card" style={{ padding: 14, marginBottom: 10 }}>
                <div style={{ fontWeight: 700, marginBottom: 8 }}>{q.question_ar}</div>
                {audio && <audio src={audio} controls style={{ width: '100%', marginBottom: 8 }} />}
                {q.kind === 'listen' && !audio && (
                  <p style={{ fontSize: 13, color: 'var(--muted)' }}>الصوت مش متاح دلوقتي.</p>
                )}
                <div className="grid" style={{ gap: 6 }}>
                  {q.options.map((opt, idx) => (
                    <label key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: 8, border: '1px solid var(--border)', borderRadius: 8, cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name={q.id}
                        disabled={Boolean(quizResult)}
                        checked={answers[q.id] === idx}
                        onChange={() => setAnswers((a) => ({ ...a, [q.id]: idx }))}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
                {res && (
                  <div className="mt">
                    <span className={res.correct ? 'success-text' : 'error'}>{res.correct ? 'صح' : 'خطأ'}</span>
                    <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>{res.explanation_ar}</p>
                  </div>
                )}
              </div>
            );
          })}
          {questions.length > 0 && !quizResult && (
            <>
              <p style={{ fontSize: 14, color: 'var(--muted)', marginTop: 8 }}>
                أجبت {Object.keys(answers).length} من {questions.length}
              </p>
              <button className="btn mt" disabled={Object.keys(answers).length === 0} onClick={submitQuiz}>إرسال الإجابات</button>
            </>
          )}
          {quizResult && (
            <div className="card center mt">
              <h3>النتيجة: {quizResult.score}/{quizResult.total}</h3>
              <p>أعلى نتيجة: {quizResult.best_score}/{quizResult.best_total}</p>
              <button className="btn secondary" onClick={retryQuiz}>حاول تاني</button>
            </div>
          )}
        </section>
      )}
      <PageFooter />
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
