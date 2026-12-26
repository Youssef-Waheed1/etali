'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import type { MeResponse } from '@shared/api';

interface LessonRow { id: string; title_ar: string; is_free: boolean; is_published: boolean; trade_id: string; sort_order: number; }

export default function AppPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [err, setErr] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) { router.push('/login/'); return; }
      const r = await api<MeResponse>('/api/me');
      if (!r.ok) { setErr(r.error.message_ar); return; }
      setMe(r.data);
      const { data: ls } = await supabase
        .from('lessons')
        .select('id, title_ar, is_free, is_published, trade_id, sort_order')
        .order('sort_order', { ascending: true });
      setLessons((ls as LessonRow[]) ?? []);
    })();
  }, [router]);

  async function changePw() {
    if (newPw.length < 8) { setPwMsg('الباسورد قصير'); return; }
    const { error } = await supabase.auth.updateUser({ password: newPw });
    if (error) { setPwMsg(error.message); return; }
    await api('/api/me/password-changed', { method: 'POST' });
    setPwMsg('تم تغيير الباسورد.');
    setMe((m) => (m ? { ...m, profile: { ...m.profile, must_change_password: false } } : m));
  }

  if (err) return <main className="container mt"><p className="error">{err}</p></main>;
  if (!me) return <main className="container mt"><p>جارٍ التحميل...</p></main>;

  if (me.profile.must_change_password) {
    return (
      <main className="container" style={{ maxWidth: 420, paddingTop: 40 }}>
        <div className="card">
          <h2>تغيير الباسورد المؤقت</h2>
          <p>أدخل باسورد جديد (8 أحرف على الأقل).</p>
          <input className="input" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          <button className="btn mt" onClick={changePw}>حفظ</button>
          {pwMsg && <p className="mt success-text">{pwMsg}</p>}
        </div>
      </main>
    );
  }

  const isStaff = me.profile.role === 'owner' || me.profile.role === 'admin';
  const subActive = me.subscription.active;

  return (
    <main className="container" style={{ paddingTop: 24, paddingBottom: 60 }}>
      <div className="card mb">
        <h2>مرحباً، {me.profile.name}</h2>
        <div className="row">
          {isStaff
            ? <span className="badge success">أدمن — كل الدروس مفتوحة</span>
            : <span className="badge muted">اشتراك: {subActive ? 'فعال' : 'غير فعال'}</span>}
          {!isStaff && me.subscription.ends_at && <span className="badge muted">ينتهي: {new Date(me.subscription.ends_at).toLocaleDateString('ar')}</span>}
          <span className="badge muted">الأجهزة: {me.devices_count}/{me.max_devices}</span>
        </div>
        {isStaff && (
          <div className="mt">
            <a className="btn secondary" href="/admin/">لوحة الأدمن</a>
          </div>
        )}
        {!subActive && !isStaff && (
          <div className="mt">
            <a className="btn" href="/pay/">اشترك الآن</a>
          </div>
        )}
      </div>

      <h3>الدروس</h3>
      <div className="grid grid-2">
        {lessons.map((l) => {
          const locked = !isStaff && !l.is_free && !subActive && !me.free_lessons_enabled;
          // free_lessons_enabled يتحكم في ظهور «مجاني» — عرض الدرس إذا كان منشورًا (RLS يفلتر)
          return (
            <div key={l.id} className="card">
              <h4>{l.title_ar}</h4>
              <div className="row">
                {l.is_free && <span className="badge success">مجاني</span>}
                {isStaff && !l.is_published && <span className="badge muted">مسودة</span>}
                {locked && <span className="badge muted">مقفل</span>}
              </div>
              <div className="mt">
                <a className="btn secondary" href={`/lesson/?id=${l.id}`}>فتح</a>
              </div>
            </div>
          );
        })}
      </div>
      {lessons.length === 0 && <p className="mt">لا توجد دروس متاحة بعد.</p>}
    </main>
  );
}
