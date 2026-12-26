'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { authErrorAr, passwordProblem } from '@/lib/auth';
import { PageFooter } from '@/components/AppNav';

export default function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let done = false;
    const check = async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) { setHasSession(true); setReady(true); done = true; }
    };
    check();
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN')) {
        setHasSession(true);
        setReady(true);
        done = true;
      }
    });
    const t = setTimeout(() => { if (!done) setReady(true); }, 1500);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setMsg('');
    const problem = passwordProblem(pw, pw2);
    if (problem) { setErr(problem); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) { setErr(authErrorAr(error.message)); return; }
    setMsg('تم تغيير الباسورد.');
    try { await supabase.auth.signOut(); } catch {}
    window.location.href = '/login/?reset=1';
  }

  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: 60 }}>
      <div className="card">
        <h2>تغيير الباسورد</h2>
        {!ready && <p>جارٍ التحميل...</p>}
        {ready && !hasSession && (
          <div>
            <p className="error">اللينك منتهي أو غلط.</p>
            <a className="btn" href="/forgot-password/">اطلب لينك جديد</a>
          </div>
        )}
        {ready && hasSession && (
          <form onSubmit={submit} className="grid" style={{ gap: 14 }}>
            <div className="field">
              <label htmlFor="rp-pw">الباسورد الجديد (8 حروف على الأقل)</label>
              <input id="rp-pw" className="input" type="password" dir="ltr" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} />
            </div>
            <div className="field">
              <label htmlFor="rp-pw2">أعد كتابة الباسورد</label>
              <input id="rp-pw2" className="input" type="password" dir="ltr" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required minLength={8} />
            </div>
            {err && <p className="error" role="alert">{err}</p>}
            {msg && <p className="success-text" role="status">{msg}</p>}
            <button className="btn" disabled={busy}>{busy ? 'جاري الحفظ...' : 'حفظ الباسورد الجديد'}</button>
          </form>
        )}
        <p className="mt center"><a href="/login/">رجوع لتسجيل الدخول</a></p>
      </div>
      <PageFooter />
    </main>
  );
}
