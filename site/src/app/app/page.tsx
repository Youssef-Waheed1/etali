'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { authErrorAr, passwordProblem } from '@/lib/auth';
import { AppNav, PageFooter } from '@/components/AppNav';
import type { MeResponse } from '@shared/api';

interface LessonRow { id: string; title_ar: string; title_it?: string; is_free: boolean; is_published: boolean; trade_id: string; sort_order: number; }

export default function AppPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [err, setErr] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [loadingLessons, setLoadingLessons] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) { router.push('/login/'); return; }
      const r = await api<MeResponse>('/api/me');
      if (!r.ok) {
        if (r.error.code === 'AUTH_REQUIRED' || r.error.code === 'SESSION_REVOKED') {
          try { await supabase.auth.signOut(); } catch {}
          router.push('/login/');
          return;
        }
        setErr(r.error.message_ar);
        return;
      }
      setMe(r.data);
      const { data: ls } = await supabase
        .from('lessons')
        .select('id, title_ar, title_it, is_free, is_published, trade_id, sort_order')
        .order('sort_order', { ascending: true });
      setLessons((ls as LessonRow[]) ?? []);
      setLoadingLessons(false);
    })();
  }, [router]);

  async function changePw() {
    setPwErr('');
    setPwMsg('');
    const problem = passwordProblem(newPw, newPw2);
    if (problem) { setPwErr(problem); return; }
    const { error } = await supabase.auth.updateUser({ password: newPw });
    if (error) { setPwErr(authErrorAr(error.message)); return; }
    await api('/api/me/password-changed', { method: 'POST' });
    setPwMsg('تم تغيير الباسورد.');
    setNewPw('');
    setNewPw2('');
    setMe((m) => (m ? { ...m, profile: { ...m.profile, must_change_password: false } } : m));
  }

  if (err) return <main className="container mt"><p className="error">{err}</p><a href="/login/">تسجيل الدخول</a></main>;
  if (!me) return <main className="container mt"><p>جارٍ التحميل...</p></main>;

  if (me.profile.must_change_password) {
    return (
      <main className="container" style={{ maxWidth: 420, paddingTop: 40 }}>
        <div className="card">
          <h2>تغيير الباسورد المؤقت</h2>
          <p>أدخل باسورد جديد (8 أحرف على الأقل).</p>
          <input className="input" type="password" placeholder="الباسورد الجديد" autoComplete="new-password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          <input className="input mt" type="password" placeholder="تأكيد الباسورد" autoComplete="new-password" value={newPw2} onChange={(e) => setNewPw2(e.target.value)} />
          {pwErr && <p className="error">{pwErr}</p>}
          {pwMsg && <p className="success-text">{pwMsg}</p>}
          <button className="btn mt" onClick={changePw}>حفظ</button>
        </div>
      </main>
    );
  }

  const isStaff = me.profile.role === 'owner' || me.profile.role === 'admin';
  const subActive = me.subscription.active;
  const pending = me.last_payment?.status === 'pending' ? me.last_payment : null;

  return (
    <main className="container" style={{ paddingTop: 24, paddingBottom: 60 }}>
      <AppNav isStaff={isStaff} active="lessons" />

      <div className="card mb">
        <h2>مرحباً، {me.profile.name}</h2>
        <div className="row">
          {isStaff
            ? <span className="badge success">أدمن — كل الدروس مفتوحة</span>
            : <span className="badge muted">اشتراك: {subActive ? 'فعال' : 'غير فعال'}</span>}
          {!isStaff && me.subscription.ends_at && <span className="badge muted">ينتهي: {new Date(me.subscription.ends_at).toLocaleDateString('ar-EG')}</span>}
          <span className="badge muted">الأجهزة: {me.devices_count}/{me.max_devices}</span>
        </div>
      </div>

      {pending && (
        <div className="card mb" style={{ borderColor: 'var(--primary)' }}>
          <strong>طلبك مستني تأكيد التحويل.</strong>
          <p style={{ marginTop: 6 }}>
            كود الدفع: <strong>{pending.code}</strong> — المبلغ: <strong>{money(pending.amount_piastres, pending.currency)}</strong>
          </p>
          <a className="btn" href="/pay/">عرض تعليمات التحويل</a>
        </div>
      )}

      {!subActive && !isStaff && !pending && (
        <div className="card mb">
          <p>مشتركتش لسه. اشترك عشان تفتح كل الدروس.</p>
          <a className="btn" href="/pay/">اشترك الآن</a>
        </div>
      )}

      <h3>الدروس</h3>
      {loadingLessons && <p>جارٍ التحميل...</p>}
      <div className="grid grid-2">
        {lessons.map((l) => {
          const freeAvailable = l.is_free && me.free_lessons_enabled;
          const locked = !isStaff && !subActive && !freeAvailable;
          return (
            <div key={l.id} className="card">
              <h4>{l.title_ar}</h4>
              {l.title_it && <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: -6 }}>{l.title_it}</p>}
              <div className="row">
                {freeAvailable && <span className="badge success">مجاني</span>}
                {subActive && !freeAvailable && !isStaff && <span className="badge success">مفتوح باشتراكك</span>}
                {isStaff && !l.is_published && <span className="badge muted">مسودة</span>}
                {locked && <span className="badge muted">مقفل</span>}
              </div>
              <div className="mt">
                <a className="btn secondary" href={`/lesson/?id=${l.id}`}>{locked ? 'اشترك للفتح' : 'فتح الدرس'}</a>
              </div>
            </div>
          );
        })}
      </div>
      {!loadingLessons && lessons.length === 0 && (
        <div className="card"><p style={{ margin: 0 }}>لا توجد دروس متاحة بعد.</p></div>
      )}
      <PageFooter />
    </main>
  );
}

function money(amount: number, currency: string) {
  const label = currency === 'EUR' ? 'يورو' : 'جنيه';
  return `${(amount / 100).toLocaleString('ar-EG', { maximumFractionDigits: 2 })} ${label}`;
}
