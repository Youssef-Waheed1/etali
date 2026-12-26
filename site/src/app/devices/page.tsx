'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { DeviceInfo } from '@shared/api';

export default function DevicesPage() {
  const router = useRouter();
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const stored = sessionStorage.getItem('device_limit');
    if (stored) {
      try {
        const j = JSON.parse(stored);
        if (Array.isArray(j.error?.devices)) setDevices(j.error.devices);
      } catch {}
    }
    api<{ devices: DeviceInfo[] }>('/api/devices').then((r) => {
      if (r.ok) setDevices(r.data.devices);
    });
  }, []);

  async function revoke(id: string) {
    const r = await api('/api/devices/revoke', {
      method: 'POST',
      body: JSON.stringify({ device_id: id }),
    });
    if (r.ok) {
      setDevices((d) => d.filter((x) => x.id !== id));
      setMsg('تم إيقاف الجهاز. يمكنك إعادة الدخول.');
    } else {
      setMsg(r.error.message_ar);
    }
  }

  return (
    <main className="container" style={{ maxWidth: 600, paddingTop: 40 }}>
      <div className="card">
        <h2>الأجهزة</h2>
        <p>وصلت الحد المسموح من الأجهزة. اقفل جهازًا لفتح مكان جديد.</p>
        <div className="grid" style={{ gap: 10, marginTop: 16 }}>
          {devices.map((d) => (
            <div key={d.id} className="card" style={{ padding: 14 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <strong>{d.label || 'جهاز'}</strong>
                  <div style={{ fontSize: 13, color: 'var(--muted)' }}>آخر ظهور: {new Date(d.last_seen_at).toLocaleString('ar')}</div>
                </div>
                <button className="btn secondary" onClick={() => revoke(d.id)}>إيقاف</button>
              </div>
            </div>
          ))}
        </div>
        {msg && <p className="mt success-text">{msg}</p>}
        <div className="mt">
          <button className="btn" onClick={() => router.push('/login/')}>إعادة الدخول</button>
        </div>
      </div>
    </main>
  );
}
