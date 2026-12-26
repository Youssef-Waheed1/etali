'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { friendlyDeviceName } from '@/lib/device';
import { AppNav } from '@/components/AppNav';
import type { MeResponse } from '@shared/api';
import { ContentTab } from './content';
import { AccountTab } from './account';

interface Student { id: string; name: string; phone: string | null; status: string; must_change_password: boolean; subscription_ends_at: string | null; devices: { id: string; label: string; slot: number; last_seen_at: string }[]; }
interface Payment { id: string; user_id: string; plan_id: string; amount_piastres: number; currency: string; code: string; status: string; created_at: string; profile: { name: string; phone: string | null } | null; }
interface Plan { id: string; name_ar: string; months: number; price_piastres: number; currency: string; is_active: boolean; sort_order: number; }

type Modal =
  | { kind: 'confirm'; paymentId: string }
  | { kind: 'reject'; paymentId: string }
  | { kind: 'reset'; studentId: string; phone: string | null }
  | null;

function money(amount: number, currency: string) {
  const label = currency === 'EUR' ? 'يورو' : 'جنيه';
  return `${(amount / 100).toLocaleString('ar-EG', { maximumFractionDigits: 2 })} ${label}`;
}

export default function AdminPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [tab, setTab] = useState<'overview' | 'students' | 'payments' | 'content' | 'settings' | 'account'>('overview');
  const [overview, setOverview] = useState<Record<string, number> | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<Record<string, unknown> | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [msg, setMsg] = useState('');
  const [msgErr, setMsgErr] = useState('');
  const [modal, setModal] = useState<Modal>(null);
  const [modalText, setModalText] = useState('');
  const [modalErr, setModalErr] = useState('');
  const [modalBusy, setModalBusy] = useState(false);
  const [newPlan, setNewPlan] = useState({ id: '', name_ar: '', months: 1, price: 0, currency: 'EGP' });

  function say(text: string, isErr = false) {
    if (isErr) { setMsgErr(text); setMsg(''); } else { setMsg(text); setMsgErr(''); }
  }

  useEffect(() => {
    (async () => {
      const { data: s } = await (await import('@/lib/supabase')).supabase.auth.getSession();
      if (!s.session) { router.push('/login/'); return; }
      const r = await api<MeResponse>('/api/me');
      if (!r.ok || (r.data.profile.role !== 'owner' && r.data.profile.role !== 'admin')) {
        say('غير مصرح', true);
        return;
      }
      setMe(r.data);
      loadOverview();
    })();
  }, [router]);

  async function loadOverview() { const r = await api<Record<string, number>>('/api/admin/overview'); if (r.ok) setOverview(r.data); }
  async function loadStudents() { const r = await api<{ students: Student[] }>('/api/admin/students'); if (r.ok) setStudents(r.data.students); }
  async function loadPayments() { const r = await api<{ payments: Payment[] }>('/api/admin/payments?status=pending'); if (r.ok) setPayments(r.data.payments); }
  async function loadSettings() { const r = await api<{ settings: Record<string, unknown>; plans: Plan[] }>('/api/admin/settings'); if (r.ok) { setSettings(r.data.settings); setSettingsDraft({ ...r.data.settings }); setPlans(r.data.plans); } }

  useEffect(() => {
    if (!me) return;
    if (tab === 'overview') loadOverview();
    if (tab === 'students') loadStudents();
    if (tab === 'payments') loadPayments();
    if (tab === 'settings') loadSettings();
  }, [tab, me]);

  async function studentAction(id: string, action: string, extra: Record<string, unknown> = {}) {
    const r = await api('/api/admin/students', { method: 'POST', body: JSON.stringify({ student_id: id, action, ...extra }) });
    if (r.ok) { say('تم'); loadStudents(); } else say(r.error.message_ar, true);
  }

  async function saveSettings(patch: Record<string, unknown>) {
    const r = await api('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(patch) });
    if (r.ok) { say('تم الحفظ'); loadSettings(); } else say(r.error.message_ar, true);
  }

  function updatePlan(id: string, patch: Partial<Plan>) {
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  async function savePlan(p: Plan) {
    const r = await api('/api/admin/plans', { method: 'POST', body: JSON.stringify(p) });
    if (r.ok) { say('تم حفظ الخطة'); loadSettings(); } else say(r.error.message_ar, true);
  }

  async function addPlan() {
    const id = newPlan.id.trim().toLowerCase();
    if (!/^[a-z0-9-]{2,40}$/.test(id)) { say('اكتب ID للخطة بحروف إنجليزي صغيرة وأرقام (مثال: monthly).', true); return; }
    if (!newPlan.name_ar.trim()) { say('اكتب اسم الخطة.', true); return; }
    if (newPlan.months < 1) { say('المدة لازم تكون شهر على الأقل.', true); return; }
    if (newPlan.price < 0) { say('السعر غلط.', true); return; }
    const r = await api('/api/admin/plans', {
      method: 'POST',
      body: JSON.stringify({
        id,
        name_ar: newPlan.name_ar.trim(),
        months: Math.trunc(newPlan.months),
        price_piastres: Math.round(newPlan.price * 100),
        currency: newPlan.currency,
        is_active: true,
        sort_order: plans.length,
      }),
    });
    if (r.ok) { say('تمت إضافة الخطة'); setNewPlan({ id: '', name_ar: '', months: 1, price: 0, currency: 'EGP' }); loadSettings(); }
    else say(r.error.message_ar, true);
  }

  function openModal(m: Modal) {
    setModal(m);
    setModalText('');
    setModalErr('');
  }

  async function submitModal() {
    if (!modal) return;
    setModalErr('');
    if (modal.kind === 'confirm') {
      const ref = modalText.trim();
      if (!ref) { setModalErr('أدخل مرجع التحويل.'); return; }
      setModalBusy(true);
      const r = await api('/api/admin/payments', { method: 'POST', body: JSON.stringify({ payment_id: modal.paymentId, action: 'confirm', reference: ref }) });
      setModalBusy(false);
      if (r.ok) { setModal(null); say('تم تأكيد الدفع وتفعيل الاشتراك.'); loadPayments(); }
      else setModalErr(r.error.message_ar);
      return;
    }
    if (modal.kind === 'reject') {
      setModalBusy(true);
      const r = await api('/api/admin/payments', { method: 'POST', body: JSON.stringify({ payment_id: modal.paymentId, action: 'reject', reason: modalText.trim() }) });
      setModalBusy(false);
      if (r.ok) { setModal(null); say('تم رفض الدفعة.'); loadPayments(); }
      else setModalErr(r.error.message_ar);
      return;
    }
    if (modal.kind === 'reset') {
      const confirmPhone = modalText.trim();
      if (!confirmPhone) { setModalErr('أدخل رقم الموبايل المسجل.'); return; }
      if (confirmPhone !== (modal.phone ?? '')) { setModalErr('الرقم مش مطابق للمسجل.'); return; }
      setModalBusy(true);
      const r = await api<{ temporary_password: string }>('/api/admin/students/reset-password', {
        method: 'POST',
        body: JSON.stringify({ student_id: modal.studentId, confirm_phone: confirmPhone }),
      });
      setModalBusy(false);
      if (r.ok) { setModal(null); say(`تم إعادة الباسورد. الباسورد المؤقت: ${r.data.temporary_password}`); loadStudents(); }
      else setModalErr(r.error.message_ar);
    }
  }

  if (msgErr === 'غير مصرح') return <main className="container mt"><p className="error">404 — غير مصرح</p><a href="/login/">تسجيل الدخول</a></main>;
  if (!me) return <main className="container mt"><p>جارٍ التحميل...</p></main>;

  const modalTitle = modal?.kind === 'confirm' ? 'تأكيد الدفع' : modal?.kind === 'reject' ? 'رفض الدفعة' : modal?.kind === 'reset' ? 'إعادة باسورد الطالب' : '';
  const modalHint = modal?.kind === 'confirm'
    ? 'أدخل مرجع التحويل من إنستاباي (رقم العملية).'
    : modal?.kind === 'reject'
      ? 'سبب الرفض (اختياري).'
      : 'أدخل رقم الموبايل المسجل للطالب للتأكيد.';

  return (
    <main className="container" style={{ paddingTop: 24, paddingBottom: 60 }}>
      <AppNav isStaff active="admin" />
      <h2>إدارة الكورس</h2>
      {msg && <p className="success-text">{msg}</p>}
      {msgErr && <p className="error">{msgErr}</p>}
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
                  <div style={{ fontSize: 13 }}>
                    حالة: {s.status === 'active' ? 'نشط' : 'موقوف'} · اشتراك: {s.subscription_ends_at ? new Date(s.subscription_ends_at).toLocaleDateString('ar-EG') : 'لا'}
                  </div>
                  <div style={{ fontSize: 13 }}>أجهزة: {s.devices.length}</div>
                </div>
                <div className="row">
                  {s.status === 'active'
                    ? <button className="btn secondary" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => studentAction(s.id, 'suspend')}>إيقاف</button>
                    : <button className="btn" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => studentAction(s.id, 'activate')}>تفعيل</button>}
                  <button className="btn secondary" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => studentAction(s.id, 'revoke_all_devices')}>إيقاف الأجهزة</button>
                  <button className="btn secondary" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => openModal({ kind: 'reset', studentId: s.id, phone: s.phone })}>إعادة باسورد</button>
                </div>
              </div>
              {s.devices.map((d) => (
                <div key={d.id} style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  · {friendlyDeviceName(d.label)} — آخر ظهور {d.last_seen_at ? new Date(d.last_seen_at).toLocaleString('ar-EG') : '—'} —{' '}
                  <button style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontFamily: 'inherit' }} onClick={() => studentAction(s.id, 'revoke_device', { device_id: d.id })}>إيقاف</button>
                </div>
              ))}
            </div>
          ))}
          {students.length === 0 && <p>لا يوجد طلاب بعد.</p>}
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
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{new Date(p.created_at).toLocaleString('ar-EG')}</div>
                </div>
                <div className="row">
                  <button className="btn" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => openModal({ kind: 'confirm', paymentId: p.id })}>تأكيد</button>
                  <button className="btn secondary" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => openModal({ kind: 'reject', paymentId: p.id })}>رفض</button>
                </div>
              </div>
            </div>
          ))}
          {payments.length === 0 && <p>لا توجد دفعات معلقة.</p>}
        </div>
      )}

      {tab === 'content' && <ContentTab />}

      {tab === 'account' && <AccountTab />}

      {tab === 'settings' && settingsDraft && (
        <div className="card">
          <h3>الإعدادات</h3>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
            <input type="checkbox" checked={Boolean(settingsDraft.free_lessons_enabled)} onChange={(e) => setSettingsDraft((d) => (d ? { ...d, free_lessons_enabled: e.target.checked } : d))} />
            تفعيل الدروس المجانية
          </label>
          <div className="mb">
            <label>أقصى عدد أجهزة</label>
            <input className="input" type="number" min={1} max={10} value={Number(settingsDraft.max_devices ?? 2)} onChange={(e) => setSettingsDraft((d) => (d ? { ...d, max_devices: Number(e.target.value) } : d))} />
          </div>
          <div className="mb">
            <label>InstaPay handle</label>
            <input className="input" value={String(settingsDraft.instapay_handle ?? '')} onChange={(e) => setSettingsDraft((d) => (d ? { ...d, instapay_handle: e.target.value } : d))} />
          </div>
          <div className="mb">
            <label>InstaPay name</label>
            <input className="input" value={String(settingsDraft.instapay_name ?? '')} onChange={(e) => setSettingsDraft((d) => (d ? { ...d, instapay_name: e.target.value } : d))} />
          </div>
          <div className="mb">
            <label>WhatsApp support (رقم بالكود الدولي بدون +، مثال: 2010...)</label>
            <input className="input" value={String(settingsDraft.whatsapp_support ?? '')} onChange={(e) => setSettingsDraft((d) => (d ? { ...d, whatsapp_support: e.target.value } : d))} />
          </div>
          <button className="btn mt" onClick={() => saveSettings({
            free_lessons_enabled: settingsDraft.free_lessons_enabled,
            max_devices: Number(settingsDraft.max_devices),
            instapay_handle: String(settingsDraft.instapay_handle ?? ''),
            instapay_name: String(settingsDraft.instapay_name ?? ''),
            whatsapp_support: String(settingsDraft.whatsapp_support ?? ''),
          })}>حفظ الإعدادات</button>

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

          <h4 className="mt">إضافة خطة جديدة</h4>
          <div className="grid grid-2" style={{ gap: 10 }}>
            <div>
              <label>ID الخطة (إنجليزي، مثال: monthly)</label>
              <input className="input" value={newPlan.id} onChange={(e) => setNewPlan({ ...newPlan, id: e.target.value })} />
            </div>
            <div>
              <label>اسم الخطة</label>
              <input className="input" placeholder="اشتراك شهري" value={newPlan.name_ar} onChange={(e) => setNewPlan({ ...newPlan, name_ar: e.target.value })} />
            </div>
            <div>
              <label>المدة (شهور)</label>
              <input className="input" type="number" min={1} value={newPlan.months} onChange={(e) => setNewPlan({ ...newPlan, months: Number(e.target.value) })} />
            </div>
            <div>
              <label>السعر</label>
              <input className="input" type="number" min={0} step="0.01" value={newPlan.price} onChange={(e) => setNewPlan({ ...newPlan, price: Number(e.target.value) })} />
            </div>
            <div>
              <label>العملة</label>
              <select className="input" value={newPlan.currency} onChange={(e) => setNewPlan({ ...newPlan, currency: e.target.value })}>
                <option value="EGP">جنيه (EGP)</option>
                <option value="EUR">يورو (EUR)</option>
              </select>
            </div>
          </div>
          <button className="btn mt" style={{ padding: '6px 12px', fontSize: 13 }} onClick={addPlan}>إضافة الخطة</button>
        </div>
      )}

      {modal && (
        <div className="modal-backdrop" onClick={() => { if (!modalBusy) setModal(null); }}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>{modalTitle}</h3>
            <p style={{ fontSize: 14, color: 'var(--muted)' }}>{modalHint}</p>
            {modal.kind === 'confirm' ? (
              <input className="input" autoFocus placeholder="مرجع التحويل" value={modalText} onChange={(e) => setModalText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submitModal(); }} />
            ) : (
              <input className="input" autoFocus placeholder={modal.kind === 'reset' ? 'رقم الموبايل' : 'سبب الرفض'} value={modalText} onChange={(e) => setModalText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submitModal(); }} />
            )}
            {modalErr && <p className="error" style={{ marginTop: 8 }}>{modalErr}</p>}
            <div className="row mt" style={{ justifyContent: 'flex-end' }}>
              <button className="btn secondary" disabled={modalBusy} onClick={() => setModal(null)}>إلغاء</button>
              <button className="btn" disabled={modalBusy} onClick={submitModal}>{modalBusy ? '...' : (modal.kind === 'confirm' ? 'تأكيد الدفع' : modal.kind === 'reject' ? 'رفض' : 'إعادة الباسورد')}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
