'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { deviceLabelFromUA } from '@/lib/device';

function clientKey(): string {
  let k = localStorage.getItem('client_key');
  if (!k) {
    k = crypto.randomUUID().replace(/-/g, '');
    localStorage.setItem('client_key', k);
  }
  return k;
}

type SendRes = { sent: boolean; expires_in: number; phone: string };
type VerifyRes = { token_hash: string; email: string; is_new: boolean };

export function WhatsAppAuth({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setErr('');
    setInfo('');
    if (!phone.trim()) { setErr('أدخل رقم موبايلك (واتساب).'); return; }
    if (mode === 'register' && !name.trim()) { setErr('أدخل اسمك.'); return; }
    setBusy(true);
    const r = await api<SendRes>('/api/auth/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify({ phone: phone.trim() }),
    });
    setBusy(false);
    if (!r.ok) {
      setErr(r.error.message_ar);
      if (typeof r.error.telegram_bot_url === 'string') {
        setInfo(r.error.telegram_bot_url);
      }
      return;
    }
    setStep('code');
    setInfo('بعتنالك كود على واتساب. اكتب الكود هنا.');
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setInfo('');
    if (code.trim().length < 4) { setErr('اكتب الكود اللي وصلك على واتساب.'); return; }
    setBusy(true);
    try { await supabase.auth.signOut(); } catch {}

    const r = await api<VerifyRes>('/api/auth/whatsapp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone: phone.trim(), code: code.trim(), name: name.trim() }),
    });
    if (!r.ok) {
      setBusy(false);
      setErr(r.error.message_ar);
      return;
    }
    const { data: s, error: verifyErr } = await supabase.auth.verifyOtp({
      token_hash: r.data.token_hash,
      type: 'magiclink',
    });
    if (verifyErr || !s.session) {
      setBusy(false);
      setErr('تعذر إتمام الدخول. جرب تاني.');
      return;
    }
    const start = await api<{ device_id: string; role: string }>('/api/session/start', {
      method: 'POST',
      body: JSON.stringify({
        access_token: s.session.access_token,
        client_key: clientKey(),
        label: deviceLabelFromUA(),
      }),
    });
    setBusy(false);
    if (!start.ok) {
      if (start.error.code === 'DEVICE_LIMIT') {
        sessionStorage.setItem('device_limit', JSON.stringify(start.error));
        router.push('/devices/');
        return;
      }
      setErr(start.error.message_ar);
      return;
    }
    const role = start.data.role;
    router.push(role === 'owner' || role === 'admin' ? '/admin/' : '/app/');
  }

  return (
    <div className="grid" style={{ gap: 12 }}>
      {step === 'phone' && (
        <form onSubmit={sendCode} className="grid" style={{ gap: 14 }}>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="wa-name">الاسم</label>
              <input id="wa-name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
          )}
          <div className="field">
            <label htmlFor="wa-phone">رقم الموبايل (واتساب)</label>
            <input id="wa-phone" className="input" type="tel" inputMode="tel" dir="ltr" placeholder="01xxxxxxxxx" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            <p className="hint">هيوصلك كود على واتساب على الرقم ده.</p>
          </div>
          {err && <p className="error" role="alert">{err}</p>}
          {info && (
            <p className="hint">
              {info.startsWith('http') ? (
                <a href={info} target="_blank" rel="noreferrer">افتح رابط تيليگرام لربط الحساب</a>
              ) : info}
            </p>
          )}
          <button className="btn" disabled={busy}>{busy ? 'جاري الإرسال...' : 'أرسل الكود على واتساب'}</button>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={verifyCode} className="grid" style={{ gap: 14 }}>
          <p className="hint" style={{ margin: 0 }}>الكود اتبعت على واتساب للرقم: <strong dir="ltr">{phone.trim()}</strong></p>
          <div className="field">
            <label htmlFor="wa-code">الكود</label>
            <input id="wa-code" className="input" type="text" inputMode="numeric" dir="ltr" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
          </div>
          {err && <p className="error" role="alert">{err}</p>}
          {info && <p className="success-text">{info}</p>}
          <button className="btn" disabled={busy}>{busy ? 'جاري التحقق...' : mode === 'register' ? 'تأكيد وإنشاء الحساب' : 'تأكيد ودخول'}</button>
          <button type="button" className="btn secondary" disabled={busy} onClick={sendCode}>إرسال كود جديد</button>
          <button type="button" className="btn secondary" disabled={busy} onClick={() => { setStep('phone'); setCode(''); setErr(''); setInfo(''); }}>تغيير الرقم</button>
        </form>
      )}
    </div>
  );
}
