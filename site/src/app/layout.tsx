import type { Metadata, Viewport } from 'next';
import '../styles/globals.css';

const SITE_URL = 'https://etali.etali-eg.workers.dev';
const TITLE = 'إيطالي — تعلّم الإيطالية للحرفيين';
const DESCRIPTION = 'كورس إيطالية عملية للحرفيين — بادئًا بالنجارة. 18 درس في 9 أسابيع، كل درس موقف واحد من الورشة: فيديو قصير، عبارات، كروت مراجعة، واختبار.';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#E9D8C4',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: 'إيطالي',
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    siteName: 'إيطالي',
    locale: 'ar_EG',
    type: 'website',
    images: [
      {
        url: '/og.png',
        width: 1200,
        height: 630,
        alt: 'إيطالي — تعلّم الإيطالية للحرفيين',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: ['/og.png'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
