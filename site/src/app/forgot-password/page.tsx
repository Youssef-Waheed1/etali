'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { authErrorAr } from '@/lib/auth';
import { PageFooter } from '@/components/AppNav';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setMsg('');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password/`,
    });
    setBusy(false);
    if (error) { setErr(authErrorAr(error.message)); return; }
    setMsg('لو الإيميل ده مسجل عندنا، هتوصلك رسالة فيها لينك تغيير الباسورد. افتح اللينك من نفس الجهاز.');
  }

  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: 60 }}>
      <div className="card">
        <h2>نسيت الباسورد</h2>
        <p>اكتب إيميلك وهنبعتلك لينك تغيّر منه الباسورد.</p>
        <form onSubmit={submit} className="grid" style={{ gap: 14 }}>
          <div className="field">
            <label htmlFor="fp-email">الإيميل اللي سجلت بيه</label>
            <input id="fp-email" className="input" type="email" inputMode="email" dir="ltr" autoCapitalize="none" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          {err && <p className="error" role="alert">{err}</p>}
          {msg && <p className="success-text" role="status">{msg}</p>}
          <button className="btn" disabled={busy}>{busy ? 'جاري الإرسال...' : 'ابعت لينك التغيير'}</button>
        </form>
        <p className="mt center"><a href="/login/">رجوع لتسجيل الدخول</a></p>
      </div>
      <PageFooter />
    </main>
  );
}
