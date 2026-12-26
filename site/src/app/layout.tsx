import type { Metadata } from 'next';
import '../styles/globals.css';

export const metadata: Metadata = {
  title: 'إيطالي — تعلّم الإيطالية للحرفيين',
  description: 'كورس إيطالية عملية للحرفيين Mexican — بادئًا بالنجارة.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
