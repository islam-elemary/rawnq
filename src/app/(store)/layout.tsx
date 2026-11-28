import Link from 'next/link';
import { CartProvider, CartBadge } from '@/components/cart';
import { Icon, Logo, SLOGAN_EN, TAGLINE_AR } from '@/components/ui';
import { SITE_DESC, siteUrl } from '@/lib/site';

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const wa = process.env.NEXT_PUBLIC_WHATSAPP;
  const base = siteUrl();
  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'OnlineStore', '@id': `${base}/#store`,
      name: 'رَوْنَق RAWNQ', alternateName: ['رونق', 'RAWNQ', 'Rawnq'], url: base, logo: `${base}/icon.svg`,
      description: SITE_DESC, slogan: 'Elegance • Beauty • Distinction',
      address: { '@type': 'PostalAddress', addressLocality: 'أشمون', addressRegion: 'المنوفية', addressCountry: 'EG' },
      areaServed: { '@type': 'Country', name: 'Egypt' }, currenciesAccepted: 'EGP', paymentAccepted: 'InstaPay, Cash on delivery',
      ...(wa ? { contactPoint: { '@type': 'ContactPoint', telephone: `+${wa}`, contactType: 'customer service', availableLanguage: ['ar'] }, sameAs: [`https://wa.me/${wa}`] } : {}),
    },
    {
      '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${base}/#website`, name: 'رَوْنَق RAWNQ', url: base, inLanguage: 'ar-EG',
      potentialAction: { '@type': 'SearchAction', target: `${base}/?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
    },
  ];
  return (
    <CartProvider>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <header className="store-header">
        <div className="container">
          <div className="row">
            <Link href="/" aria-label="رَوْنَق RAWNQ — الرئيسية"><Logo size={40} full /></Link>
            <div style={{ display: 'flex', gap: 6 }}>
              <Link href="/account" className="icon-btn" aria-label="حسابي"><Icon name="user" color="#f7f4ec" /></Link>
              <Link href="/cart" className="icon-btn" aria-label="السلة">
                <Icon name="bag" color="#f7f4ec" />
                <CartBadge />
              </Link>
            </div>
          </div>
          <form action="/" className="search" role="search">
            <Icon name="search" size={18} color="#566575" stroke={2} />
            <input name="q" placeholder="ابحث عن فستان، قميص، شنطة..." aria-label="بحث" />
          </form>
        </div>
      </header>
      <main className="container">{children}</main>
      <footer className="footer">
        <div><Link href="/policy" style={{ color: '#1e6fa8' }}>سياسة الدفع والتوصيل والاسترجاع والإلغاء</Link></div>
        <div>© رَوْنَق RAWNQ — {TAGLINE_AR}</div>
        <div dir="ltr" style={{ letterSpacing: 1.5, fontSize: 12 }}>{SLOGAN_EN}</div>
      </footer>
      <nav className="bottom-nav" aria-label="التنقل">
        <Link href="/"><Icon name="home" />الرئيسية</Link>
        <Link href="/#categories"><Icon name="grid" />الأقسام</Link>
        <Link href="/cart"><Icon name="bag" />السلة</Link>
        <Link href="/account"><Icon name="user" />حسابي</Link>
        {wa ? (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><Icon name="chat" />واتساب</a>
        ) : (
          <a href="#" aria-disabled="true"><Icon name="chat" />واتساب</a>
        )}
      </nav>
    </CartProvider>
  );
}
