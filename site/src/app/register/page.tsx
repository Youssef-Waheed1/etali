'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { authErrorAr, passwordProblem } from '@/lib/auth';
import { deviceLabelFromUA } from '@/lib/device';
import { PageFooter } from '@/components/AppNav';
import { WhatsAppAuth } from '@/components/WhatsAppAuth';

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [tab, setTab] = useState<'email' | 'whatsapp'>('email');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [busyResend, setBusyResend] = useState(false);

  function clientKey(): string {
    let k = localStorage.getItem('client_key');
    if (!k) { k = crypto.randomUUID().replace(/-/g, ''); localStorage.setItem('client_key', k); }
    return k;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const pwErr = passwordProblem(password);
    if (pwErr) { setErr(pwErr); return; }
    if (!/^[0-9+\-\s]{8,20}$/.test(phone.trim())) { setErr('أدخل رقم موبايل صحيح.'); return; }
    if (!name.trim()) { setErr('أدخل الاسم.'); return; }
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { name: name.trim(), phone: phone.trim() } },
    });
    setBusy(false);
    if (error) {
      setErr(authErrorAr(error.message));
      return;
    }
    // إذا فعّل سوبابيز تأكيد الإيميل، نطلب من المستخدم تحقق بريده
    if (!data.session) {
      setConfirmEmail(email.trim());
      return;
    }
    // تأكيد تلقائي: نبدأ الجلسة
    const r = await api<{ device_id: string; role: string }>('/api/session/start', {
      method: 'POST',
      body: JSON.stringify({
        access_token: data.session.access_token,
        client_key: clientKey(),
        label: deviceLabelFromUA(),
      }),
    });
    if (!r.ok) {
      if (r.error.code === 'DEVICE_LIMIT') {
        sessionStorage.setItem('device_limit', JSON.stringify(r.error));
        router.push('/devices/');
        return;
      }
      setErr(r.error.message_ar);
      return;
    }
    const role = r.data.role;
    router.push(role === 'owner' || role === 'admin' ? '/admin/' : '/app/');
  }

  async function resendConfirm() {
    setBusyResend(true);
    try { await supabase.auth.resend({ type: 'signup', email: confirmEmail }); } catch {}
    setBusyResend(false);
    setErr('');
  }

  if (confirmEmail) {
    return (
      <main className="container" style={{ maxWidth: 420, paddingTop: 60 }}>
        <div className="card">
          <h2>تأكيد الإيميل</h2>
          <p>تم إنشاء الحساب. بعتنالك رابط تأكيد على:</p>
          <p><strong dir="ltr">{confirmEmail}</strong></p>
          <p style={{ fontSize: 14, color: 'var(--muted)' }}>افتح بريدك (و مجلد Spam) وانقر على الرابط، ثم سجّل الدخول.</p>
          <button className="btn mt" disabled={busyResend} onClick={resendConfirm}>{busyResend ? '...' : 'إعادة إرسال الرابط'}</button>
          <p className="mt center"><a href="/login/">لديك حساب؟ سجل الدخول</a></p>
        </div>
        <PageFooter />
      </main>
    );
  }

  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: 60 }}>
      <div className="card">
        <h2>إنشاء حساب</h2>
        <div className="row" style={{ marginBottom: 16, gap: 8 }}>
          <button type="button" className={`btn ${tab === 'email' ? '' : 'secondary'}`} style={{ padding: '8px 14px', fontSize: 14 }} onClick={() => setTab('email')}>بالإيميل</button>
          <button type="button" className={`btn ${tab === 'whatsapp' ? '' : 'secondary'}`} style={{ padding: '8px 14px', fontSize: 14 }} onClick={() => setTab('whatsapp')}>بالواتساب</button>
        </div>
        {tab === 'whatsapp' ? (
          <WhatsAppAuth mode="register" />
        ) : (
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
        )}
        <p className="mt center" style={{ fontSize: 13, color: 'var(--muted)' }}>
          بإنشائك الحساب أنت موافق على <a href="/terms/">الشروط</a> و<a href="/privacy/">الخصوصية</a>.
        </p>
        <p className="center"><a href="/login/">لديك حساب؟ سجل الدخول</a></p>
      </div>
      <PageFooter />
    </main>
  );
}
