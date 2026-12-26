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
        <form onSubmit={submit} className="grid" style={{ gap: 12 }}>
          <input className="input" placeholder="الاسم" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className="input" type="tel" placeholder="رقم الموبايل" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          <input className="input" type="email" placeholder="البريد" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input className="input" type="password" placeholder="الباسورد (8 أحرف على الأقل)" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          {err && <p className="error">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? '...' : 'إنشاء'}</button>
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
