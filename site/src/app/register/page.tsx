'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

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
    setBusy(true);
    setErr('');
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name, phone } },
    });
    setBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    router.push('/login/');
  }

  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: 60 }}>
      <div className="card">
        <h2>إنشاء حساب</h2>
        <form onSubmit={submit} className="grid" style={{ gap: 12 }}>
          <input className="input" placeholder="الاسم" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className="input" placeholder="رقم الموبايل" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          <input className="input" type="email" placeholder="البريد" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input className="input" type="password" placeholder="الباسورد (8 أحرف على الأقل)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          {err && <p className="error">{err}</p>}
          <button className="btn" disabled={busy}>{busy ? '...' : 'إنشاء'}</button>
        </form>
        <p className="mt center"><a href="/login/">لديك حساب؟</a></p>
      </div>
    </main>
  );
}
