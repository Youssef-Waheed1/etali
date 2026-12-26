'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { authErrorAr, passwordProblem } from '@/lib/auth';
import { PageFooter } from '@/components/AppNav';

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const pwErr = passwordProblem(password);
    if (pwErr) { setErr(pwErr); return; }
    if (!/^[0-9+\-\s]{8,20}$/.test(phone.trim())) { setErr('أدخل رقم موبايل صحيح.'); return; }
    if (!name.trim()) { setErr('أدخل الاسم.'); return; }
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { name: name.trim(), phone: phone.trim() } },
    });
    setBusy(false);
    if (error) {
      setErr(authErrorAr(error.message));
      return;
    }
    router.push('/login/?registered=1');
  }

  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: 60 }}>
      <div className="card">
        <h2>إنشاء حساب</h2>
        <form onSubmit={submit} className="grid" style={{ gap: 14 }}>
          <div className="field">
            <label htmlFor="reg-name">الاسم</label>
            <input id="reg-name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="reg-phone">رقم الموبايل (واتساب)</label>
            <input id="reg-phone" className="input" type="tel" inputMode="tel" dir="ltr" placeholder="01xxxxxxxxx" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="reg-email">الإيميل</label>
            <input id="reg-email" className="input" type="email" inputMode="email" dir="ltr" autoCapitalize="none" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="reg-pw">الباسورد (8 حروف على الأقل)</label>
            <div className="pw-wrap">
              <input id="reg-pw" className="input" type={showPw ? 'text' : 'password'} dir="ltr" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
              <button type="button" className="pw-toggle" onClick={() => setShowPw((v) => !v)}>
                {showPw ? 'إخفاء' : 'إظهار'}
              </button>
            </div>
            <p className="hint">اكتب باسورد سهل تفتكره، ومتشاركوش مع حد.</p>
          </div>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? 'جاري الإنشاء...' : 'إنشاء الحساب'}</button>
        </form>
        <p className="mt center" style={{ fontSize: 13, color: 'var(--muted)' }}>
          بإنشائك الحساب أنت موافق على <a href="/terms/">الشروط</a> و<a href="/privacy/">الخصوصية</a>.
        </p>
        <p className="center"><a href="/login/">لديك حساب؟ سجل الدخول</a></p>
      </div>
      <PageFooter />
    </main>
  );
}
