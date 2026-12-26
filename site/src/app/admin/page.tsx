'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { MeResponse } from '@shared/api';
import { ContentTab } from './content';
import { AccountTab } from './account';

interface Student { id: string; name: string; phone: string | null; status: string; must_change_password: boolean; subscription_ends_at: string | null; devices: { id: string; label: string; slot: number; last_seen_at: string }[]; }
interface Payment { id: string; user_id: string; plan_id: string; amount_piastres: number; currency: string; code: string; status: string; created_at: string; profile: { name: string; phone: string | null } | null; }
interface Plan { id: string; name_ar: string; months: number; price_piastres: number; currency: string; is_active: boolean; sort_order: number; }

function money(amount: number, currency: string) {
  const label = currency === 'EUR' ? 'يورو' : 'جنيه';
  return `${(amount / 100).toLocaleString('ar', { maximumFractionDigits: 2 })} ${label}`;
}

export default function AdminPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [tab, setTab] = useState<'overview' | 'students' | 'payments' | 'content' | 'settings' | 'account'>('overview');
  const [overview, setOverview] = useState<Record<string, number> | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => {
      const { data: s } = await (await import('@/lib/supabase')).supabase.auth.getSession();
      if (!s.session) { router.push('/login/'); return; }
      const r = await api<MeResponse>('/api/me');
      if (!r.ok || (r.data.profile.role !== 'owner' && r.data.profile.role !== 'admin')) {
        setMsg('غير مصرح'); return;
      }
      setMe(r.data);
      loadOverview();
    })();
  }, [router]);

  async function loadOverview() { const r = await api<Record<string, number>>('/api/admin/overview'); if (r.ok) setOverview(r.data); }
  async function loadStudents() { const r = await api<{ students: Student[] }>('/api/admin/students'); if (r.ok) setStudents(r.data.students); }
  async function loadPayments() { const r = await api<{ payments: Payment[] }>('/api/admin/payments?status=pending'); if (r.ok) setPayments(r.data.payments); }
  async function loadSettings() { const r = await api<{ settings: Record<string, unknown>; plans: Plan[] }>('/api/admin/settings'); if (r.ok) { setSettings(r.data.settings); setPlans(r.data.plans); } }

  useEffect(() => {
    if (!me) return;
    if (tab === 'overview') loadOverview();
    if (tab === 'students') loadStudents();
    if (tab === 'payments') loadPayments();
    if (tab === 'settings') loadSettings();
  }, [tab, me]);

  async function studentAction(id: string, action: string, extra: Record<string, unknown> = {}) {
    const r = await api('/api/admin/students', { method: 'POST', body: JSON.stringify({ student_id: id, action, ...extra }) });
    if (r.ok) { setMsg('تم'); loadStudents(); } else setMsg(r.error.message_ar);
  }

  async function resetPw(id: string, phone: string | null) {
    const confirm = prompt('أدخل رقم الموبايل المسجل للتأكيد:');
    if (confirm === null) return;
    if (confirm !== phone) { setMsg('الرقم مش مطابق'); return; }
    const r = await api<{ temporary_password: string }>('/api/admin/students/reset-password', {
      method: 'POST',
      body: JSON.stringify({ student_id: id, confirm_phone: confirm }),
    });
    if (r.ok) setMsg(`الباسورد المؤقت: ${r.data.temporary_password}`);
    else setMsg(r.error.message_ar);
  }

  async function confirmPayment(id: string) {
    const ref = prompt('أدخل مرجع التحويل:');
    if (!ref) return;
    const r = await api('/api/admin/payments', { method: 'POST', body: JSON.stringify({ payment_id: id, action: 'confirm', reference: ref }) });
    if (r.ok) { setMsg('تم التأكيد'); loadPayments(); } else setMsg(r.error.message_ar);
  }

  async function rejectPayment(id: string) {
    const reason = prompt('سبب الرفض (اختياري):') ?? '';
    const r = await api('/api/admin/payments', { method: 'POST', body: JSON.stringify({ payment_id: id, action: 'reject', reason }) });
    if (r.ok) { setMsg('تم الرفض'); loadPayments(); } else setMsg(r.error.message_ar);
  }

  async function saveSettings(patch: Record<string, unknown>) {
    const r = await api('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(patch) });
    if (r.ok) { setMsg('تم الحفظ'); loadSettings(); } else setMsg(r.error.message_ar);
  }

  function updatePlan(id: string, patch: Partial<Plan>) {
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  async function savePlan(p: Plan) {
    const r = await api('/api/admin/plans', { method: 'POST', body: JSON.stringify(p) });
    if (r.ok) { setMsg('تم حفظ الخطة'); loadSettings(); } else setMsg(r.error.message_ar);
  }

  if (msg === 'غير مصرح') return <main className="container mt"><p className="error">404 — غير مصرح</p></main>;
  if (!me) return <main className="container mt"><p>جارٍ التحميل...</p></main>;

  return (
    <main className="container" style={{ paddingTop: 24, paddingBottom: 60 }}>
      <h2>لوحة الأدمن</h2>
      {msg && <p className="success-text">{msg}</p>}
      <div className="row mt mb">
        {([
          ['overview', 'نظرة'], ['students', 'طلاب'], ['payments', 'دفعات'],
          ['content', 'المحتوى'], ['settings', 'إعدادات'], ['account', 'الحساب'],
        ] as const).map(([t, label]) => (
          <button key={t} className={`btn ${tab === t ? '' : 'secondary'}`} style={{ padding: '8px 14px', fontSize: 14 }} onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && overview && (
        <div className="grid grid-2">
          <div className="card center"><h3>{overview.students}</h3><p>طلاب</p></div>
          <div className="card center"><h3>{overview.pending_payments}</h3><p>دفعات معلقة</p></div>
          <div className="card center"><h3>{overview.published_lessons}</h3><p>دروس منشورة</p></div>
          <div className="card center"><h3>{overview.active_subscriptions}</h3><p>اشتراكات فعالة</p></div>
        </div>
      )}

      {tab === 'students' && (
        <div className="grid" style={{ gap: 10 }}>
          {students.map((s) => (
            <div key={s.id} className="card" style={{ padding: 14 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <strong>{s.name}</strong> <span style={{ color: 'var(--muted)', fontSize: 13 }}>({s.phone})</span>
                  <div style={{ fontSize: 13 }}>حالة: {s.status} · اشتراك: {s.subscription_ends_at ? new Date(s.subscription_ends_at).toLocaleDateString('ar') : 'لا'}</div>
                  <div style={{ fontSize: 13 }}>أجهزة: {s.devices.length}</div>
                </div>
                <div className="row">
                  {s.status === 'active'
                    ? <button className="btn secondary" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => studentAction(s.id, 'suspend')}>إيقاف</button>
                    : <button className="btn" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => studentAction(s.id, 'activate')}>تفعيل</button>}
                  <button className="btn secondary" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => studentAction(s.id, 'revoke_all_devices')}>إيقاف الأجهزة</button>
                  <button className="btn secondary" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => resetPw(s.id, s.phone)}>إعادة باسورد</button>
                </div>
              </div>
              {s.devices.map((d) => (
                <div key={d.id} style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  · {d.label} (مقعد {d.slot}) — <button style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer' }} onClick={() => studentAction(s.id, 'revoke_device', { device_id: d.id })}>إيقاف</button>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {tab === 'payments' && (
        <div className="grid" style={{ gap: 10 }}>
          {payments.map((p) => (
            <div key={p.id} className="card" style={{ padding: 14 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <strong>{p.profile?.name}</strong> ({p.profile?.phone})
                  <div style={{ fontSize: 13 }}>كود: {p.code} · مبلغ: {money(p.amount_piastres, p.currency)}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{new Date(p.created_at).toLocaleString('ar')}</div>
                </div>
                <div className="row">
                  <button className="btn" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => confirmPayment(p.id)}>تأكيد</button>
                  <button className="btn secondary" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => rejectPayment(p.id)}>رفض</button>
                </div>
              </div>
            </div>
          ))}
          {payments.length === 0 && <p>لا توجد دفعات معلقة.</p>}
        </div>
      )}

      {tab === 'content' && <ContentTab />}

      {tab === 'account' && <AccountTab />}

      {tab === 'settings' && settings && (
        <div className="card">
          <h3>الإعدادات</h3>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
            <input type="checkbox" checked={Boolean(settings.free_lessons_enabled)} onChange={(e) => saveSettings({ free_lessons_enabled: e.target.checked })} />
            تفعيل الدروس المجانية
          </label>
          <div className="mb">
            <label>max_devices</label>
            <input className="input" type="number" defaultValue={Number(settings.max_devices)} onBlur={(e) => saveSettings({ max_devices: Number(e.target.value) })} />
          </div>
          <div className="mb">
            <label>InstaPay handle</label>
            <input className="input" defaultValue={String(settings.instapay_handle ?? '')} onBlur={(e) => saveSettings({ instapay_handle: e.target.value })} />
          </div>
          <div className="mb">
            <label>InstaPay name</label>
            <input className="input" defaultValue={String(settings.instapay_name ?? '')} onBlur={(e) => saveSettings({ instapay_name: e.target.value })} />
          </div>
          <div className="mb">
            <label>WhatsApp support</label>
            <input className="input" defaultValue={String(settings.whatsapp_support ?? '')} onBlur={(e) => saveSettings({ whatsapp_support: e.target.value })} />
          </div>
          <h4>الخطط</h4>
          <div className="grid" style={{ gap: 12 }}>
            {plans.map((p) => (
              <div key={p.id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12 }}>
                <div className="mb">
                  <label>اسم الخطة</label>
                  <input className="input" value={p.name_ar} onChange={(e) => updatePlan(p.id, { name_ar: e.target.value })} />
                </div>
                <div className="grid grid-2" style={{ gap: 10 }}>
                  <div>
                    <label>المدة (شهور)</label>
                    <input className="input" type="number" min={1} value={p.months} onChange={(e) => updatePlan(p.id, { months: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label>السعر</label>
                    <input className="input" type="number" min={0} step="0.01" value={p.price_piastres / 100} onChange={(e) => updatePlan(p.id, { price_piastres: Math.round(Number(e.target.value) * 100) })} />
                  </div>
                  <div>
                    <label>العملة</label>
                    <select className="input" value={p.currency} onChange={(e) => updatePlan(p.id, { currency: e.target.value })}>
                      <option value="EUR">يورو (EUR)</option>
                      <option value="EGP">جنيه (EGP)</option>
                    </select>
                  </div>
                  <div>
                    <label>مفعّلة</label>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', height: 40 }}>
                      <input type="checkbox" checked={p.is_active} onChange={(e) => updatePlan(p.id, { is_active: e.target.checked })} />
                      تظهر للطلاب
                    </label>
                  </div>
                </div>
                <button className="btn mt" style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => savePlan(p)}>حفظ الخطة</button>
              </div>
            ))}
            {plans.length === 0 && <p>لا توجد خطط.</p>}
          </div>
        </div>
      )}
    </main>
  );
}
