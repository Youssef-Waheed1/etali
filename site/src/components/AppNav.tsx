'use client';

import { logoutAndGo } from '@/lib/auth';

type Tab = 'lessons' | 'pay' | 'devices' | 'admin';

export function AppNav({ isStaff, active }: { isStaff?: boolean; active?: Tab }) {
  const items: { href: string; label: string; key: Tab }[] = [
    { href: '/app/', label: 'الدروس', key: 'lessons' },
    { href: '/pay/', label: 'الاشتراك', key: 'pay' },
    { href: '/devices/', label: 'الأجهزة', key: 'devices' },
  ];
  if (isStaff) items.push({ href: '/admin/', label: 'إدارة الكورس', key: 'admin' });

  return (
    <nav className="topnav">
      {items.map((it) => (
        <a key={it.key} href={it.href} className={`navlink ${active === it.key ? 'active' : ''}`}>
          {it.label}
        </a>
      ))}
      <button type="button" className="navlink navlogout" onClick={() => logoutAndGo()}>
        تسجيل خروج
      </button>
    </nav>
  );
}

export function PageFooter() {
  return (
    <footer className="footer">
      <a href="/support/">الدعم</a>
      <span>·</span>
      <a href="/terms/">الشروط والاسترجاع</a>
      <span>·</span>
      <a href="/privacy/">الخصوصية</a>
    </footer>
  );
}
