'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { authErrorAr } from '@/lib/auth';
import { deviceLabelFromUA } from '@/lib/device';
import { PageFooter } from '@/components/AppNav';
import { WhatsAppAuth } from '@/components/WhatsAppAuth';

function clientKey(): string {
  let k = localStorage.getItem('client_key');
  if (!k) {
    k = crypto.randomUUID().replace(/-/g, '');
    localStorage.setItem('client_key', k);
  }
  return k;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [tab, setTab] = useState<'email' | 'whatsapp'>('email');

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('registered')) setInfo('تم إنشاء الحساب. سجل الدخول دلوقتي.');
    if (q.get('reset')) setInfo('تم تغيير الباسورد. سجل الدخول بالباسورد الجديد.');
    if (q.get('loggedout')) setInfo('خرجت من الحساب.');
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setInfo('');
    // نتأكد إن مفيش جلسة قديمة من حساب تاني
    try { await supabase.auth.signOut(); } catch {}

    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.session) {
      setErr(authErrorAr(error?.message));
      setBusy(false);
      return;
    }
    const r = await api<{ device_id: string; role: string }>('/api/session/start', {
      method: 'POST',
      body: JSON.stringify({
        access_token: data.session.access_token,
        client_key: clientKey(),
        label: deviceLabelFromUA(),
      }),
    });
    setBusy(false);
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

  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: 60 }}>
      <div className="card">
        <h2>تسجيل الدخول</h2>
        {info && <p className="success-text">{info}</p>}
        <div className="row" style={{ marginBottom: 16, gap: 8 }}>
          <button type="button" className={`btn ${tab === 'email' ? '' : 'secondary'}`} style={{ padding: '8px 14px', fontSize: 14 }} onClick={() => setTab('email')}>بالإيميل</button>
          <button type="button" className={`btn ${tab === 'whatsapp' ? '' : 'secondary'}`} style={{ padding: '8px 14px', fontSize: 14 }} onClick={() => setTab('whatsapp')}>بالواتساب</button>
        </div>
        {tab === 'whatsapp' ? (
          <WhatsAppAuth mode="login" />
        ) : (
        <form onSubmit={submit} className="grid" style={{ gap: 14 }}>
          <div className="field">
            <label htmlFor="login-email">الإيميل</label>
            <input id="login-email" className="input" type="email" inputMode="email" dir="ltr" autoCapitalize="none" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="login-pw">الباسورد</label>
            <div className="pw-wrap">
              <input id="login-pw" className="input" type={showPw ? 'text' : 'password'} dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" className="pw-toggle" onClick={() => setShowPw((v) => !v)}>
                {showPw ? 'إخفاء' : 'إظهار'}
              </button>
            </div>
          </div>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? 'جاري الدخول...' : 'دخول'}</button>
        </form>
        )}
        <p className="mt center"><a href="/forgot-password/">نسيت الباسورد؟</a></p>
        <p className="center"><a href="/register/">إنشاء حساب جديد</a></p>
        <p className="center"><a href="/">الصفحة الرئيسية</a></p>
      </div>
      <PageFooter />
    </main>
  );
}
