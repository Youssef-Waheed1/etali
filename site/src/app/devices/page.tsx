'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { authErrorAr } from '@/lib/auth';
import { deviceLabelFromUA, friendlyDeviceName } from '@/lib/device';
import { PageFooter } from '@/components/AppNav';
import type { DeviceInfo } from '@shared/api';

function clientKey(): string {
  let k = localStorage.getItem('client_key');
  if (!k) {
    k = crypto.randomUUID().replace(/-/g, '');
    localStorage.setItem('client_key', k);
  }
  return k;
}

export default function DevicesPage() {
  const router = useRouter();
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);

  const loadDevices = useCallback(async () => {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) { router.push('/login/'); return null; }
    const r = await api<{ devices: DeviceInfo[] }>('/api/session/devices', {
      method: 'POST',
      body: JSON.stringify({ access_token: s.session.access_token, client_key: clientKey() }),
    });
    if (r.ok) {
      setDevices(r.data.devices);
      return r.data.devices;
    }
    return null;
  }, [router]);

  useEffect(() => {
    (async () => {
      // لو الصفحة اتفتحت من رسالة الحد، نعرض الأجهزة اللي جت مع الرسالة فورًا
      const stored = sessionStorage.getItem('device_limit');
      if (stored) {
        try {
          const j = JSON.parse(stored);
          if (Array.isArray(j.error?.devices)) {
            setDevices(j.error.devices.map((d: DeviceInfo) => ({ ...d, is_current: false })));
          }
        } catch {}
      }
      await loadDevices();
      setLoading(false);
    })();
  }, [loadDevices]);

  // محاولة الدخول تاني بعد ما نقفل جهاز
  const tryLogin = useCallback(async () => {
    setBusy('login');
    setErr('');
    setMsg('');
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) { router.push('/login/'); return; }
    const r = await api<{ device_id: string; role: string }>('/api/session/start', {
      method: 'POST',
      body: JSON.stringify({
        access_token: s.session.access_token,
        client_key: clientKey(),
        label: deviceLabelFromUA(),
      }),
    });
    setBusy('');
    if (r.ok) {
      sessionStorage.removeItem('device_limit');
      router.push(r.data.role === 'owner' || r.data.role === 'admin' ? '/admin/' : '/app/');
      return true;
    }
    if (r.error.code === 'DEVICE_LIMIT') {
      sessionStorage.setItem('device_limit', JSON.stringify(r.error));
      const list = r.error.devices as DeviceInfo[] | undefined;
      if (Array.isArray(list)) setDevices(list.map((d) => ({ ...d, is_current: false })));
      setErr('لسه وصلت الحد المسموح. اقفل جهاز من القائمة وجرب تاني.');
      return false;
    }
    setErr(r.error.message_ar);
    return false;
  }, [router]);

  async function revoke(id: string) {
    setBusy(id);
    setErr('');
    setMsg('');
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) { router.push('/login/'); return; }
    const r = await api('/api/session/revoke-device', {
      method: 'POST',
      body: JSON.stringify({ access_token: s.session.access_token, device_id: id }),
    });
    if (!r.ok) {
      setBusy('');
      setErr(r.error.message_ar);
      return;
    }
    setDevices((d) => d.filter((x) => x.id !== id));
    setMsg('تم إيقاف الجهاز. جاري الدخول...');
    const ok = await tryLogin();
    if (!ok) await loadDevices();
  }

  async function signOut() {
    try { await api('/api/session/end', { method: 'POST' }); } catch {}
    try { await supabase.auth.signOut(); } catch {}
    sessionStorage.removeItem('device_limit');
    router.push('/login/?loggedout=1');
  }

  return (
    <main className="container" style={{ maxWidth: 600, paddingTop: 40, paddingBottom: 60 }}>
      <div className="card">
        <h2>الأجهزة</h2>
        <p>مسموح بعدد أجهزة محدود مع كل حساب. لو وصلت الحد، اقفل جهاز قديم عشان تقدر تدخل من جهاز جديد.</p>
        {msg && <p className="success-text">{msg}</p>}
        {err && <p className="error">{err}</p>}
        {loading && <p>جارٍ التحميل...</p>}
        {!loading && devices.length === 0 && <p>مفيش أجهزة مسجلة.</p>}
        <div className="grid" style={{ gap: 10, marginTop: 16 }}>
          {devices.map((d) => (
            <div key={d.id} className="card" style={{ padding: 14 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <strong>{friendlyDeviceName(d.label)}</strong>{' '}
                  {d.is_current && <span className="badge success">الجهاز الحالي</span>}
                  <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                    آخر ظهور: {d.last_seen_at ? new Date(d.last_seen_at).toLocaleString('ar-EG') : '—'}
                  </div>
                </div>
                <button className="btn secondary" disabled={busy === d.id} onClick={() => revoke(d.id)}>
                  {busy === d.id ? '...' : 'إيقاف'}
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="row mt">
          <button className="btn" disabled={busy === 'login'} onClick={() => tryLogin()}>
            {busy === 'login' ? '...' : 'إعادة الدخول'}
          </button>
          <button className="btn secondary" onClick={signOut}>تسجيل خروج</button>
        </div>
      </div>
      <PageFooter />
    </main>
  );
}
