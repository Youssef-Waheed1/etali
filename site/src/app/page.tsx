import Link from 'next/link';
import { PageFooter } from '@/components/AppNav';

export default function Home() {
  return (
    <main className="container" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <section className="card center hero-card">
        <h1>إيطالي</h1>
        <p style={{ fontSize: 18, color: 'var(--muted)' }}>
          تعلّم الإيطالية العملية للحرفيين — بادئًا بالنجارة. 18 درس في 9 أسابيع، كل درس موقف واحد من الورشة.
        </p>
        <p className="success-text">جرّب أول درس مجاني من غير ما تدفع.</p>
        <div className="row hero-actions">
          <Link href="/login/" className="btn">تسجيل الدخول</Link>
          <Link href="/register/" className="btn secondary">إنشاء حساب</Link>
        </div>
      </section>

      <section className="grid grid-3" style={{ marginTop: 24 }}>
        <div className="card">
          <h3>موقف واحد، لا موضوع</h3>
          <p>كل درس موقف واحد (استقبال، تسليم عمل، طلب أداة). فيديو عمودي 30–45 ثانية.</p>
        </div>
        <div className="card">
          <h3>عبارات + كروت + اختبار</h3>
          <p>6–8 عبارات إيطالية بمعناها المصري ونطقها، 12 كارت مراجعة، اختبار من 8 أسئلة.</p>
        </div>
        <div className="card">
          <h3>محتوى معتمد</h3>
          <p>لا ينشر أي إيطالي قبل اعتماد متحدث أصلي. الباسورد المؤقت يُطلب تغييره.</p>
        </div>
      </section>

      <section className="grid grid-3" style={{ marginTop: 24 }}>
        <a className="card" href="/support/" style={{ color: 'inherit', textDecoration: 'none' }}>
          <h3>الدعم</h3>
          <p>عندك سؤال عن الكورس أو الدفع؟ كلمنا على واتساب.</p>
        </a>
        <a className="card" href="/terms/" style={{ color: 'inherit', textDecoration: 'none' }}>
          <h3>الشروط والاسترجاع</h3>
          <p>شروط الاشتراك وسياسة الاسترجاع.</p>
        </a>
        <a className="card" href="/privacy/" style={{ color: 'inherit', textDecoration: 'none' }}>
          <h3>الخصوصية</h3>
          <p>البيانات اللي بنجمعها وبنستخدمها ليه.</p>
        </a>
      </section>

      <PageFooter />
    </main>
  );
}
