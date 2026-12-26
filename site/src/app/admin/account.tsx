'use client';

import { useState } from 'react';
import { api } from '@/lib/api';

export function AccountTab() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErr('');
    if (!current) { setErr('أدخل الباسورد الحالي.'); return; }
    if (next.length < 8) { setErr('الباسورد الجديد لازم يكون 8 أحرف على الأقل.'); return; }
    if (next !== confirm) { setErr('الباسورد الجديد والتأكيد مش متطابقين.'); return; }
    setBusy(true);
    const r = await api('/api/admin/account/password', {
      method: 'POST',
      body: JSON.stringify({ current_password: current, new_password: next }),
    });
    setBusy(false);
    if (r.ok) {
      setCurrent('');
      setNext('');
      setConfirm('');
      setMsg('تم تغيير الباسورد. استخدم الباسورد الجديد في الدخول الجاي.');
    } else {
      setErr(r.error.message_ar);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 480 }}>
      <h3>تغيير باسورد حساب الأدمن</h3>
      <form onSubmit={submit} className="grid" style={{ gap: 12 }}>
        <div>
          <label>الباسورد الحالي</label>
          <input className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div>
          <label>الباسورد الجديد (8 أحرف على الأقل)</label>
          <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </div>
        <div>
          <label>تأكيد الباسورد الجديد</label>
          <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {err && <p className="error">{err}</p>}
        {msg && <p className="success-text">{msg}</p>}
        <button className="btn" disabled={busy}>{busy ? '...' : 'تغيير الباسورد'}</button>
      </form>
    </div>
  );
}
