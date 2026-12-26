'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { AppNav, PageFooter } from '@/components/AppNav';
import type { MeResponse, PaymentClaimResponse } from '@shared/api';

interface Plan { id: string; name_ar: string; months: number; price_piastres: number; currency: string; }

function money(amount: number, currency: string) {
  const label = currency === 'EUR' ? 'يورو' : 'جنيه';
  const value = Number.isInteger(amount / 100) ? (amount / 100).toLocaleString('ar-EG') : (amount / 100).toLocaleString('ar-EG', { minimumFractionDigits: 2 });
  return `${value} ${label}`;
}

function waLink(phone: string, text?: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const base = `https://wa.me/${digits}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export default function PayPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [instructions, setInstructions] = useState<{ instapay_handle: string; instapay_name: string; whatsapp_support: string } | null>(null);
  const [selected, setSelected] = useState<string>('');
  const [claim, setClaim] = useState<PaymentClaimResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const doClaim = useCallback(async (planId: string) => {
    if (!planId) return;
    setBusy(true);
    setErr('');
    const r = await api<PaymentClaimResponse>('/api/payments/claim', {
      method: 'POST',
      body: JSON.stringify({ plan_id: planId }),
    });
    setBusy(false);
    if (r.ok) {
      setClaim(r.data);
      setPending(true);
    } else setErr(r.error.message_ar);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: s } = await (await import('@/lib/supabase')).supabase.auth.getSession();
      if (!s.session) { router.push('/login/'); return; }
      const meR = await api<MeResponse>('/api/me');
      if (!meR.ok) {
        if (meR.error.code === 'AUTH_REQUIRED' || meR.error.code === 'SESSION_REVOKED') { router.push('/login/'); return; }
        setErr(meR.error.message_ar); setLoading(false); return;
      }
      const role = meR.data.profile.role;
      if (role === 'owner' || role === 'admin') {
        setIsStaff(true);
        setLoading(false);
        return;
      }
      const r = await api<{ instructions: typeof instructions; plans: Plan[] }>('/api/payments/instructions');
      if (r.ok) {
        setInstructions(r.data.instructions);
        setPlans(r.data.plans);
        const last = meR.data.last_payment;
        if (last && last.status === 'pending') {
          setPending(true);
          // نجيب تعليمات الطلب المعلق من السيرفر (نفس الطلب، مش طلب جديد)
          const planId = last.plan_id || r.data.plans[0]?.id || '';
          if (planId) {
            setSelected(planId);
            await doClaim(planId);
          }
        } else if (r.data.plans.length) {
          setSelected(r.data.plans[0].id);
        }
      } else setErr(r.error.message_ar);
      setLoading(false);
    })();
  }, [router, doClaim]);

  if (loading) return <main className="container" style={{ maxWidth: 640, paddingTop: 24 }}><p>جارٍ التحميل...</p></main>;

  if (isStaff) {
    return (
      <main className="container" style={{ maxWidth: 640, paddingTop: 24, paddingBottom: 60 }}>
        <AppNav isStaff active="pay" />
        <div className="card">
          <h2>حسابك أدمن</h2>
          <p>كل الدروس مفتوحة لك. مش محتاج اشتراك.</p>
          <div className="row mt">
            <a className="btn" href="/app/">الدروس</a>
            <a className="btn secondary" href="/admin/">لوحة الأدمن</a>
          </div>
        </div>
        <PageFooter />
      </main>
    );
  }

  return (
    <main className="container" style={{ maxWidth: 640, paddingTop: 24, paddingBottom: 60 }}>
      <AppNav active="pay" />
      <h2>الاشتراك</h2>
      {err && <p className="error">{err}</p>}
      {msg && <p className="success-text">{msg}</p>}

      {pending && claim && (
        <div className="card mb" style={{ borderColor: 'var(--primary)' }}>
          <strong>طلبك مستني تأكيد التحويل.</strong>
          <p>بعد ما تحوّل المبلغ، الأدمن هيراجع ويأكد الاشتراك. مش محتاج تعمل طلب تاني.</p>
        </div>
      )}

      {!pending && (
        <div className="card mb">
          <h3>الخطط المتاحة</h3>
          <div className="grid" style={{ gap: 8 }}>
            {plans.map((p) => (
              <label key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: 10, border: '1px solid var(--border)', borderRadius: 10, cursor: 'pointer' }}>
                <input type="radio" checked={selected === p.id} onChange={() => setSelected(p.id)} />
                <span>{p.name_ar} — {p.months} شهور — {money(p.price_piastres, p.currency)}</span>
              </label>
            ))}
            {plans.length === 0 && <p>مفيش خطط متاحة دلوقتي.</p>}
          </div>
          <button className="btn mt" disabled={busy || !selected} onClick={() => doClaim(selected)}>
            {busy ? '...' : 'إنشاء طلب دفع'}
          </button>
        </div>
      )}

      {claim && (
        <div className="card">
          <h3>تعليمات الدفع</h3>
          {claim.payment.existing && !pending && (
            <p className="success-text">عندك طلب معلق بالفعل بنفس الكود.</p>
          )}
          <p>حوّل <strong>{money(claim.payment.amount_piastres, claim.payment.currency)}</strong> إلى:</p>
          <p>InstaPay: <strong>{claim.instructions.instapay_handle}</strong></p>
          <p>الاسم: <strong>{claim.instructions.instapay_name}</strong></p>
          <p>أدخل في «المرجع/ملاحظة» الكود: <strong>{claim.payment.code}</strong></p>
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>الكود فريد لحسابك. بعد التحويل، الأدمن سيؤكد الدفع وتظهر حالة الاشتراك هنا.</p>
          <div className="card mb" style={{ background: '#F4EBE0' }}>
            <strong>أرسل إثبات التحويل:</strong>
            <p style={{ marginTop: 6, fontSize: 14 }}>1. حوّل المبلغ بالكود أعلاه.</p>
            <p style={{ fontSize: 14 }}>2. صوّر التحويل (screenshot).</p>
            <p style={{ fontSize: 14 }}>3. أرسل الصورة على واتساب مع الكود.</p>
          </div>
          {claim.instructions.whatsapp_support && (
            <p>
              <a
                className="btn"
                href={waLink(
                  claim.instructions.whatsapp_support,
                  `سلام، حولت ${money(claim.payment.amount_piastres, claim.payment.currency)} — كود: ${claim.payment.code}. أرفقت صورة التحويل.`
                )}
                target="_blank"
                rel="noreferrer"
              >
                📸 أرسل صورة التحويل على واتساب
              </a>
            </p>
          )}
        </div>
      )}
      <PageFooter />
    </main>
  );
}
