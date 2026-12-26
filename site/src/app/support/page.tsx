'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { PageFooter } from '@/components/AppNav';

interface Config { whatsapp_support: string; instapay_handle: string; instapay_name: string; }

export default function SupportPage() {
  const [cfg, setCfg] = useState<Config | null>(null);

  useEffect(() => {
    api<Config>('/api/public/config').then((r) => { if (r.ok) setCfg(r.data); });
  }, []);

  const wa = cfg?.whatsapp_support ? `https://wa.me/${cfg.whatsapp_support.replace(/[^0-9]/g, '')}` : '';

  return (
    <main className="container" style={{ maxWidth: 640, paddingTop: 40, paddingBottom: 60 }}>
      <div className="card">
        <h2>الدعم</h2>
        <p>عندك سؤال عن الكورس أو الدفع؟ كلمنا.</p>
        {wa && (
          <p>
            <a className="btn" href={wa} target="_blank" rel="noreferrer">راسلنا على واتساب</a>
          </p>
        )}
        {!wa && <p style={{ color: 'var(--muted)' }}>رقم الدعم هيتضاف قريب.</p>}

        <h3 className="mt">أسئلة شائعة</h3>
        <p><strong>إزاي أشترك؟</strong> من صفحة «الاشتراك»، اعمل طلب دفع وحوّل على إنستاباي بالكود اللي يظهرلك. الأدمن يأكد الدفع ويفتحلك الدروس.</p>
        <p><strong>أشترك من كام جهاز؟</strong> العدد محدود. لو وصلت الحد، افتح صفحة «الأجهزة» واقفل جهاز قديم عشان تدخل من الجديد.</p>
        <p><strong>نسيت الباسورد؟</strong> من صفحة تسجيل الدخول اضغط «نسيت الباسورد؟» وهيوصلك لينك على إيميلك.</p>
      </div>
      <PageFooter />
    </main>
  );
}
