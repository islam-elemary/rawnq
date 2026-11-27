import Link from 'next/link';
import { CartProvider, CartBadge } from '@/components/cart';
import { Icon, Logo } from '@/components/ui';
import { getAreas } from '@/lib/data';

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const areas = await getAreas();
  const wa = process.env.NEXT_PUBLIC_WHATSAPP;
  return (
    <CartProvider>
      <header className="store-header">
        <div className="container">
          <div className="row">
            <Link href="/" aria-label="رونق — الرئيسية"><Logo size={28} /></Link>
            <Link href="/cart" className="icon-btn" aria-label="السلة">
              <Icon name="bag" color="#f7f4ec" />
              <CartBadge />
            </Link>
          </div>
          <form action="/" className="search" role="search">
            <Icon name="search" size={18} color="#566575" stroke={2} />
            <input name="q" placeholder="ابحث عن فستان، قميص، شنطة..." aria-label="بحث" />
          </form>
        </div>
      </header>
      <div className="notice">توصيل إلى {areas.join(' و')} — الدفع عند الاستلام</div>
      <main className="container">{children}</main>
      <footer className="footer">© رونق RAWNQ — أزياء تليق بك</footer>
      <nav className="bottom-nav" aria-label="التنقل">
        <Link href="/"><Icon name="home" />الرئيسية</Link>
        <Link href="/#categories"><Icon name="grid" />الأقسام</Link>
        <Link href="/cart"><Icon name="bag" />السلة</Link>
        {wa ? (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><Icon name="chat" />واتساب</a>
        ) : (
          <a href="#" aria-disabled="true"><Icon name="chat" />واتساب</a>
        )}
      </nav>
    </CartProvider>
  );
}
