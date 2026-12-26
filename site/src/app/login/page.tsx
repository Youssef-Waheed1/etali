'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';

function clientKey(): string {
  const k = localStorage.getItem('client_key');
  if (k) return k;
  const v = crypto.randomUUID().replace(/-/g, '');
  localStorage.setItem('client_key', v);
  return v;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      setErr(error?.message ?? 'فشل الدخول');
      setBusy(false);
      return;
    }
    const r = await api('/api/session/start', {
      method: 'POST',
      body: JSON.stringify({
        access_token: data.session.access_token,
        client_key: clientKey(),
        label: navigator.userAgent.slice(0, 80),
      }),
    });
    setBusy(false);
    if (!r.ok) {
      if (r.error.code === 'DEVICE_LIMIT') {
        // خزن الأجهزة في sessionStorage عشان صفحة devices
        sessionStorage.setItem('device_limit', JSON.stringify(r.error));
        router.push('/devices/');
        return;
      }
      setErr(r.error.message_ar);
      return;
    }
    router.push('/app/');
  }

  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: 60 }}>
      <div className="card">
        <h2>تسجيل الدخول</h2>
        <form onSubmit={submit} className="grid" style={{ gap: 12 }}>
          <input className="input" type="email" placeholder="البريد" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input className="input" type="password" placeholder="الباسورد" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {err && <p className="error">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? '...' : 'دخول'}</button>
        </form>
        <p className="mt center"><a href="/register/">إنشاء حساب جديد</a></p>
      </div>
    </main>
  );
}
