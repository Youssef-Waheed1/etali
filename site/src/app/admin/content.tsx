'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

interface Trade { id: string; name_ar: string; name_it: string; sort_order: number; is_active: boolean; }
interface Lesson {
  id: string; trade_id: string; slug: string; title_ar: string; title_it: string; situation_ar: string;
  is_free: boolean; is_published: boolean; published_at: string | null;
  video_key: string | null; poster_key: string | null; duration_sec: number; sort_order: number;
}
interface Phrase { id: string; position: number; text_it: string; text_ar: string; audio_key: string | null; }
interface Card { id: string; position: number; front_it: string; back_ar: string; audio_key: string | null; image_key: string | null; }
interface QuizQ { id: string; position: number; kind: string; question_ar: string; audio_key: string | null; }
interface LessonDetail { lesson: Lesson; phrases: Phrase[]; flashcards: Card[]; quiz_questions: QuizQ[]; }

type UploadKind = 'video' | 'poster' | 'phrase_audio' | 'card_audio' | 'card_image' | 'quiz_audio';

const EMPTY_TRADE = { id: '', name_ar: '', name_it: '', sort_order: 0 };
const EMPTY_LESSON = { id: '', trade_id: '', slug: '', title_ar: '', title_it: '', sort_order: 0, is_free: false };

function fileName(key: string | null) {
  if (!key) return '';
  const p = key.split('/');
  return p[p.length - 1];
}

function KeyBadge({ fileKey }: { fileKey: string | null }) {
  return fileKey
    ? <span className="badge success" title={fileKey}>مرفوع</span>
    : <span className="badge muted">مش مرفوع</span>;
}

function UploadButton({ label, busy, onFile }: { label: string; busy: boolean; onFile: (f: File) => void }) {
  return (
    <label
      className="btn secondary"
      style={{ padding: '6px 10px', fontSize: 13, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}
    >
      {busy ? '...' : label}
      <input
        type="file"
        hidden
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
    </label>
  );
}

export function ContentTab() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [newTrade, setNewTrade] = useState(EMPTY_TRADE);
  const [newLesson, setNewLesson] = useState(EMPTY_LESSON);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LessonDetail | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  function say(good: boolean, text: string) {
    if (good) { setMsg(text); setErr(''); } else { setErr(text); setMsg(''); }
  }

  async function loadTrades() {
    const r = await api<{ trades: Trade[] }>('/api/admin/trades');
    if (r.ok) setTrades(r.data.trades); else say(false, r.error.message_ar);
  }
  async function loadLessons() {
    const r = await api<{ lessons: Lesson[] }>('/api/admin/lessons');
    if (r.ok) setLessons(r.data.lessons); else say(false, r.error.message_ar);
  }
  async function loadDetail(id: string) {
    const r = await api<LessonDetail>(`/api/admin/lessons/${id}`);
    if (r.ok) { setDetail(r.data); return; }
    say(false, r.error.message_ar);
  }

  useEffect(() => { loadTrades(); loadLessons(); }, []);

  function tradeName(id: string) {
    const t = trades.find((x) => x.id === id);
    return t ? t.name_ar : id;
  }

  function updateTrade(id: string, patch: Partial<Trade>) {
    setTrades((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }
  async function saveTrade(t: Trade) {
    setBusy(`trade:${t.id}`);
    const r = await api('/api/admin/trades', {
      method: 'PATCH',
      body: JSON.stringify({ id: t.id, name_ar: t.name_ar, name_it: t.name_it, sort_order: t.sort_order, is_active: t.is_active }),
    });
    setBusy('');
    if (r.ok) { say(true, 'تم حفظ الحرفة'); loadTrades(); } else say(false, r.error.message_ar);
  }
  async function addTrade() {
    setBusy('new-trade');
    const r = await api('/api/admin/trades', { method: 'POST', body: JSON.stringify(newTrade) });
    setBusy('');
    if (r.ok) { say(true, 'تمت إضافة الحرفة'); setNewTrade(EMPTY_TRADE); loadTrades(); }
    else say(false, r.error.message_ar);
  }

  function updateLesson(id: string, patch: Partial<Lesson>) {
    setLessons((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }
  async function saveLesson(l: Lesson) {
    setBusy(`lesson:${l.id}`);
    const r = await api('/api/admin/lessons', {
      method: 'PATCH',
      body: JSON.stringify({
        id: l.id, slug: l.slug, title_ar: l.title_ar, title_it: l.title_it, situation_ar: l.situation_ar,
        sort_order: l.sort_order, duration_sec: l.duration_sec, is_free: l.is_free, is_published: l.is_published,
      }),
    });
    setBusy('');
    if (r.ok) {
      say(true, l.is_published ? 'تم الحفظ — الدرس منشور' : 'تم الحفظ — الدرس مش منشور');
      loadLessons();
      if (selectedId === l.id) loadDetail(l.id);
    } else say(false, r.error.message_ar);
  }
  async function addLesson() {
    setBusy('new-lesson');
    const r = await api('/api/admin/lessons', { method: 'POST', body: JSON.stringify(newLesson) });
    setBusy('');
    if (r.ok) { say(true, 'تمت إضافة الدرس (مسودة، مش منشور)'); setNewLesson(EMPTY_LESSON); loadLessons(); }
    else say(false, r.error.message_ar);
  }

  async function openMedia(id: string) {
    if (selectedId === id) { setSelectedId(null); setDetail(null); return; }
    setSelectedId(id);
    setDetail(null);
    await loadDetail(id);
  }

  async function upload(lessonId: string, kind: UploadKind, file: File, itemId?: string) {
    setBusy(`${kind}:${itemId ?? 'lesson'}`);
    setMsg('');
    setErr('');
    try {
      const ext = (file.name.split('.').pop() ?? '').toLowerCase();
      const signed = await api<{ upload_url: string; key: string }>(`/api/admin/lessons/${lessonId}/upload-url`, {
        method: 'POST',
        body: JSON.stringify({ kind, item_id: itemId, ext }),
      });
      if (!signed.ok) { say(false, signed.error.message_ar); return; }

      const put = await fetch(signed.data.upload_url, {
        method: 'PUT',
        headers: { 'content-type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!put.ok) { say(false, `فشل رفع الملف (كود ${put.status}).`); return; }

      const attach = await api(`/api/admin/lessons/${lessonId}/media`, {
        method: 'POST',
        body: JSON.stringify({ kind, key: signed.data.key, item_id: itemId }),
      });
      if (!attach.ok) { say(false, attach.error.message_ar); return; }

      say(true, 'تم رفع الملف وربطه.');
      await loadDetail(lessonId);
      if (kind === 'video' || kind === 'poster') loadLessons();
    } catch {
      say(false, 'فشل الرفع. جرب تاني.');
    } finally {
      setBusy('');
    }
  }

  return (
    <div>
      {msg && <p className="success-text">{msg}</p>}
      {err && <p className="error">{err}</p>}

      <h3>الحرف</h3>
      <div className="grid grid-2 mb">
        {trades.map((t) => (
          <div key={t.id} className="card" style={{ padding: 14 }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <strong>{t.id}</strong>
              {!t.is_active && <span className="badge muted">موقوفة</span>}
            </div>
            <div className="grid grid-2" style={{ gap: 10 }}>
              <div>
                <label>الاسم بالعربي</label>
                <input className="input" value={t.name_ar} onChange={(e) => updateTrade(t.id, { name_ar: e.target.value })} />
              </div>
              <div>
                <label>الاسم بالإيطالي</label>
                <input className="input" value={t.name_it} onChange={(e) => updateTrade(t.id, { name_it: e.target.value })} />
              </div>
              <div>
                <label>الترتيب</label>
                <input className="input" type="number" value={t.sort_order} onChange={(e) => updateTrade(t.id, { sort_order: Number(e.target.value) })} />
              </div>
              <div>
                <label>مفعّلة</label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', height: 40 }}>
                  <input type="checkbox" checked={t.is_active} onChange={(e) => updateTrade(t.id, { is_active: e.target.checked })} />
                  تظهر في الموقع
                </label>
              </div>
            </div>
            <button className="btn mt" style={{ padding: '6px 12px', fontSize: 13 }} disabled={busy === `trade:${t.id}`} onClick={() => saveTrade(t)}>
              حفظ الحرفة
            </button>
          </div>
        ))}
        {trades.length === 0 && <p>لا توجد حرف بعد.</p>}
      </div>

      <div className="card mb">
        <h4>إضافة حرفة</h4>
        <div className="grid grid-2" style={{ gap: 10 }}>
          <div>
            <label>الـ ID (حروف صغيرة إنجليزي)</label>
            <input className="input" placeholder="plumbing" value={newTrade.id} onChange={(e) => setNewTrade({ ...newTrade, id: e.target.value.trim().toLowerCase() })} />
          </div>
          <div>
            <label>الترتيب</label>
            <input className="input" type="number" value={newTrade.sort_order} onChange={(e) => setNewTrade({ ...newTrade, sort_order: Number(e.target.value) })} />
          </div>
          <div>
            <label>الاسم بالعربي</label>
            <input className="input" placeholder="سباكة" value={newTrade.name_ar} onChange={(e) => setNewTrade({ ...newTrade, name_ar: e.target.value })} />
          </div>
          <div>
            <label>الاسم بالإيطالي</label>
            <input className="input" placeholder="Idraulica" value={newTrade.name_it} onChange={(e) => setNewTrade({ ...newTrade, name_it: e.target.value })} />
          </div>
        </div>
        <button className="btn mt" style={{ padding: '6px 12px', fontSize: 13 }} disabled={busy === 'new-trade'} onClick={addTrade}>
          إضافة الحرفة
        </button>
      </div>

      <h3>الدروس</h3>

      {selectedId && detail && (
        <div className="card mb" style={{ padding: 14, border: '2px solid var(--primary)' }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h4>ميديا الدرس: {detail.lesson.title_ar} ({detail.lesson.id})</h4>
            <button className="btn secondary" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => { setSelectedId(null); setDetail(null); }}>
              إغلاق
            </button>
          </div>
          <p style={{ fontSize: 12, color: 'var(--muted)' }}>أقصى حجم للملف 50 ميجا.</p>

          <div className="mb">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div><strong>فيديو الدرس</strong> <KeyBadge fileKey={detail.lesson.video_key} /></div>
              <UploadButton label="رفع فيديو" busy={busy === 'video:lesson'} onFile={(f) => upload(detail.lesson.id, 'video', f)} />
            </div>
            {detail.lesson.video_key && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{fileName(detail.lesson.video_key)}</div>}
          </div>

          <div className="mb">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div><strong>بوستر الدرس (صورة غلاف)</strong> <KeyBadge fileKey={detail.lesson.poster_key} /></div>
              <UploadButton label="رفع بوستر" busy={busy === 'poster:lesson'} onFile={(f) => upload(detail.lesson.id, 'poster', f)} />
            </div>
            {detail.lesson.poster_key && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{fileName(detail.lesson.poster_key)}</div>}
          </div>

          <h5>العبارات — صوت لكل عبارة</h5>
          <div className="grid" style={{ gap: 8 }}>
            {detail.phrases.map((p) => (
              <div key={p.id} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontSize: 14 }}>
                  <span style={{ color: 'var(--muted)' }}>{p.position}.</span> {p.text_it}
                  {p.audio_key && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{fileName(p.audio_key)}</div>}
                </div>
                <div className="row">
                  <KeyBadge fileKey={p.audio_key} />
                  <UploadButton label="رفع صوت" busy={busy === `phrase_audio:${p.id}`} onFile={(f) => upload(detail.lesson.id, 'phrase_audio', f, p.id)} />
                </div>
              </div>
            ))}
            {detail.phrases.length === 0 && <p style={{ fontSize: 13, color: 'var(--muted)' }}>مفيش عبارات مسجلة للدرس ده.</p>}
          </div>

          <h5>الكروت — صوت وصورة لكل كارت</h5>
          <div className="grid" style={{ gap: 8 }}>
            {detail.flashcards.map((c) => (
              <div key={c.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 8 }}>
                <div style={{ fontSize: 14 }}>
                  <span style={{ color: 'var(--muted)' }}>{c.position}.</span> {c.front_it}
                </div>
                <div className="row mt" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <div className="row" style={{ gap: 6 }}>
                    <span style={{ fontSize: 12 }}>صوت:</span>
                    <KeyBadge fileKey={c.audio_key} />
                    <UploadButton label="رفع صوت" busy={busy === `card_audio:${c.id}`} onFile={(f) => upload(detail.lesson.id, 'card_audio', f, c.id)} />
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <span style={{ fontSize: 12 }}>صورة:</span>
                    <KeyBadge fileKey={c.image_key} />
                    <UploadButton label="رفع صورة" busy={busy === `card_image:${c.id}`} onFile={(f) => upload(detail.lesson.id, 'card_image', f, c.id)} />
                  </div>
                </div>
              </div>
            ))}
            {detail.flashcards.length === 0 && <p style={{ fontSize: 13, color: 'var(--muted)' }}>مفيش كروت مسجلة للدرس ده.</p>}
          </div>

          <h5>أسئلة الاختبار — صوت</h5>
          <div className="grid" style={{ gap: 8 }}>
            {detail.quiz_questions.map((q) => (
              <div key={q.id} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontSize: 14 }}>
                  <span style={{ color: 'var(--muted)' }}>{q.position}.</span> {q.question_ar}
                  {q.audio_key && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{fileName(q.audio_key)}</div>}
                </div>
                <div className="row">
                  <KeyBadge fileKey={q.audio_key} />
                  <UploadButton label="رفع صوت" busy={busy === `quiz_audio:${q.id}`} onFile={(f) => upload(detail.lesson.id, 'quiz_audio', f, q.id)} />
                </div>
              </div>
            ))}
            {detail.quiz_questions.length === 0 && <p style={{ fontSize: 13, color: 'var(--muted)' }}>مفيش أسئلة مسجلة للدرس ده.</p>}
          </div>
        </div>
      )}

      <div className="grid" style={{ gap: 12 }}>
        {lessons.map((l) => (
          <div key={l.id} className="card" style={{ padding: 14 }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <div>
                <strong>{l.id}</strong>{' '}
                <span style={{ color: 'var(--muted)', fontSize: 13 }}>{tradeName(l.trade_id)}</span>
              </div>
              <div className="row" style={{ gap: 6 }}>
                {l.is_published ? <span className="badge success">منشور</span> : <span className="badge muted">مسودة</span>}
                {l.is_free ? <span className="badge success">مجاني</span> : null}
                <button className="btn secondary" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => openMedia(l.id)}>
                  {selectedId === l.id ? 'إخفاء الميديا' : 'الميديا'}
                </button>
              </div>
            </div>

            <div className="grid grid-2" style={{ gap: 10 }}>
              <div>
                <label>العنوان بالعربي</label>
                <input className="input" value={l.title_ar} onChange={(e) => updateLesson(l.id, { title_ar: e.target.value })} />
              </div>
              <div>
                <label>العنوان بالإيطالي</label>
                <input className="input" value={l.title_it} onChange={(e) => updateLesson(l.id, { title_it: e.target.value })} />
              </div>
              <div>
                <label>الـ slug</label>
                <input className="input" value={l.slug} onChange={(e) => updateLesson(l.id, { slug: e.target.value })} />
              </div>
              <div>
                <label>المدة (ثانية)</label>
                <input className="input" type="number" min={0} value={l.duration_sec} onChange={(e) => updateLesson(l.id, { duration_sec: Number(e.target.value) })} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label>الموقف (بالعربي)</label>
                <textarea className="input" rows={2} value={l.situation_ar} onChange={(e) => updateLesson(l.id, { situation_ar: e.target.value })} />
              </div>
            </div>

            <div className="row mt" style={{ flexWrap: 'wrap', gap: 16 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="checkbox" checked={l.is_free} onChange={(e) => updateLesson(l.id, { is_free: e.target.checked })} />
                درس مجاني
              </label>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="checkbox" checked={l.is_published} onChange={(e) => updateLesson(l.id, { is_published: e.target.checked })} />
                منشور للطلاب
              </label>
              <div className="row" style={{ gap: 6 }}>
                <span style={{ fontSize: 12 }}>فيديو:</span>
                <KeyBadge fileKey={l.video_key} />
                <span style={{ fontSize: 12 }}>بوستر:</span>
                <KeyBadge fileKey={l.poster_key} />
              </div>
            </div>
            {l.is_published && !l.video_key && (
              <p className="error" style={{ fontSize: 12 }}>الدرس منشور من غير فيديو.</p>
            )}
            <button className="btn mt" style={{ padding: '6px 12px', fontSize: 13 }} disabled={busy === `lesson:${l.id}`} onClick={() => saveLesson(l)}>
              حفظ الدرس
            </button>
          </div>
        ))}
        {lessons.length === 0 && <p>لا توجد دروس بعد.</p>}
      </div>

      <div className="card mt">
        <h4>إضافة درس</h4>
        <div className="grid grid-2" style={{ gap: 10 }}>
          <div>
            <label>الـ ID (مثال: carp-02)</label>
            <input className="input" placeholder="carp-02" value={newLesson.id} onChange={(e) => setNewLesson({ ...newLesson, id: e.target.value.trim().toLowerCase() })} />
          </div>
          <div>
            <label>الحرفة</label>
            <select className="input" value={newLesson.trade_id} onChange={(e) => setNewLesson({ ...newLesson, trade_id: e.target.value })}>
              <option value="">اختر الحرفة</option>
              {trades.map((t) => <option key={t.id} value={t.id}>{t.name_ar}</option>)}
            </select>
          </div>
          <div>
            <label>الـ slug</label>
            <input className="input" placeholder="carpentry-measuring" value={newLesson.slug} onChange={(e) => setNewLesson({ ...newLesson, slug: e.target.value.trim().toLowerCase() })} />
          </div>
          <div>
            <label>الترتيب</label>
            <input className="input" type="number" value={newLesson.sort_order} onChange={(e) => setNewLesson({ ...newLesson, sort_order: Number(e.target.value) })} />
          </div>
          <div>
            <label>العنوان بالعربي</label>
            <input className="input" value={newLesson.title_ar} onChange={(e) => setNewLesson({ ...newLesson, title_ar: e.target.value })} />
          </div>
          <div>
            <label>العنوان بالإيطالي</label>
            <input className="input" value={newLesson.title_it} onChange={(e) => setNewLesson({ ...newLesson, title_it: e.target.value })} />
          </div>
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
          <input type="checkbox" checked={newLesson.is_free} onChange={(e) => setNewLesson({ ...newLesson, is_free: e.target.checked })} />
          درس مجاني
        </label>
        <button className="btn mt" style={{ padding: '6px 12px', fontSize: 13 }} disabled={busy === 'new-lesson'} onClick={addLesson}>
          إضافة الدرس
        </button>
      </div>
    </div>
  );
}
