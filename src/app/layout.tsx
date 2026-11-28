import type { Metadata, Viewport } from 'next';
import './globals.css';
import { BRAND, SITE_DESC, siteUrl } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: 'رَوْنَق RAWNQ | متجر أزياء أونلاين في مصر — Elegance • Beauty • Distinction', template: `%s | ${BRAND}` },
  description: SITE_DESC,
  applicationName: BRAND,
  keywords: ['رونق', 'RAWNQ', 'متجر ملابس اونلاين', 'ملابس نسائي', 'فساتين', 'ملابس رجالي', 'ملابس اطفال', 'شنط', 'اكسسوارات', 'تسوق اونلاين مصر', 'المنوفية', 'أشمون'],
  alternates: { canonical: '/' },
  openGraph: { type: 'website', locale: 'ar_EG', siteName: BRAND, title: 'رَوْنَق RAWNQ — اسم واحد، أناقة بلغات العالم', description: SITE_DESC, url: '/' },
  twitter: { card: 'summary_large_image', title: 'رَوْنَق RAWNQ', description: SITE_DESC },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: '#0b3a5b', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar-EG" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Reem+Kufi:wght@500;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
