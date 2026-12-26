'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { MeResponse, PaymentClaimResponse } from '@shared/api';

interface Plan { id: string; name_ar: string; months: number; price_piastres: number; currency: string; }

function money(amount: number, currency: string) {
  const label = currency === 'EUR' ? 'يورو' : 'جنيه';
  const value = Number.isInteger(amount / 100) ? (amount / 100).toLocaleString('ar') : (amount / 100).toLocaleString('ar', { minimumFractionDigits: 2 });
  return `${value} ${label}`;
}

export default function PayPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [instructions, setInstructions] = useState<{ instapay_handle: string; instapay_name: string; whatsapp_support: string } | null>(null);
  const [selected, setSelected] = useState<string>('');
  const [claim, setClaim] = useState<PaymentClaimResponse | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: s } = await (await import('@/lib/supabase')).supabase.auth.getSession();
      if (!s.session) { router.push('/login/'); return; }
      const meR = await api<MeResponse>('/api/me');
      if (meR.ok && (meR.data.profile.role === 'owner' || meR.data.profile.role === 'admin')) {
        setIsStaff(true);
        setLoading(false);
        return;
      }
      const r = await api<{ instructions: typeof instructions; plans: Plan[] }>('/api/payments/instructions');
      if (r.ok) {
        setInstructions(r.data.instructions);
        setPlans(r.data.plans);
        if (r.data.plans.length) setSelected(r.data.plans[0].id);
      } else setErr(r.error.message_ar);
      setLoading(false);
    })();
  }, [router]);

  async function doClaim() {
    if (!selected) return;
    setBusy(true);
    setErr('');
    const r = await api<PaymentClaimResponse>('/api/payments/claim', {
      method: 'POST',
      body: JSON.stringify({ plan_id: selected }),
    });
    setBusy(false);
    if (r.ok) setClaim(r.data);
    else setErr(r.error.message_ar);
  }

  if (loading) return <main className="container" style={{ maxWidth: 640, paddingTop: 24 }}><p>جارٍ التحميل...</p></main>;

  if (isStaff) {
    return (
      <main className="container" style={{ maxWidth: 640, paddingTop: 24 }}>
        <div className="card">
          <h2>حسابك أدمن</h2>
          <p>كل الدروس مفتوحة لك. مش محتاج اشتراك.</p>
          <div className="row mt">
            <a className="btn" href="/app/">الدروس</a>
            <a className="btn secondary" href="/admin/">لوحة الأدمن</a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="container" style={{ maxWidth: 640, paddingTop: 24 }}>
      <h2>الاشتراك</h2>
      {err && <p className="error">{err}</p>}

      <div className="card mb">
        <h3>الخطط المتاحة</h3>
        <div className="grid" style={{ gap: 8 }}>
          {plans.map((p) => (
            <label key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: 10, border: '1px solid var(--border)', borderRadius: 10, cursor: 'pointer' }}>
              <input type="radio" checked={selected === p.id} onChange={() => setSelected(p.id)} />
              <span>{p.name_ar} — {p.months} شهور — {money(p.price_piastres, p.currency)}</span>
            </label>
          ))}
        </div>
        {!claim && <button className="btn mt" disabled={busy || !selected} onClick={doClaim}>{busy ? '...' : 'إنشاء طلب دفع'}</button>}
      </div>

      {claim && (
        <div className="card">
          <h3>تعليمات الدفع</h3>
          <p>حوّل <strong>{money(claim.payment.amount_piastres, claim.payment.currency)}</strong> إلى:</p>
          <p>InstaPay: <strong>{claim.instructions.instapay_handle}</strong></p>
          <p>الاسم: <strong>{claim.instructions.instapay_name}</strong></p>
          <p>أدخل في «المرجع/ملاحظة» الكود: <strong>{claim.payment.code}</strong></p>
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>الكود فريد لحسابك. بعد التحويل، الأدمن سيؤكد الدفع.</p>
          {claim.instructions.whatsapp_support && (
            <p>دعم: <a href={`https://wa.me/${claim.instructions.whatsapp_support}`}>{claim.instructions.whatsapp_support}</a></p>
          )}
        </div>
      )}
    </main>
  );
}
