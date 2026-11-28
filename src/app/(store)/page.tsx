import Link from 'next/link';
import { getCategories, listStoreProducts } from '@/lib/data';
import { formatEGP } from '@/lib/pricing';
import { ProductImage, SLOGAN_EN, Star, TAGLINE_AR } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ c?: string; q?: string }> }) {
  const { c, q } = await searchParams;
  const [cats, all0] = await Promise.all([getCategories(), listStoreProducts(c === 'offers' ? undefined : c)]);
  const all = c === 'offers' ? all0.filter((p) => p.compareAt) : all0;
  const hasOffers = c === 'offers' || all0.some((p) => p.compareAt);
  const query = q?.trim();
  const products = query ? all.filter((p) => p.title_ar.includes(query)) : all;
  const visibleCats = cats.filter((x) => x.slug !== 'default');

  return (
    <>
      <div className="chips" id="categories">
        <Link href="/" className={`chip ${!c ? 'on' : ''}`}>الكل</Link>
        {hasOffers && <Link href="/?c=offers" className={`chip ${c === 'offers' ? 'on' : ''}`} style={c === 'offers' ? undefined : { color: '#8c2f17', borderColor: '#e3b5a8' }}>العروض</Link>}
        {visibleCats.map((x) => (
          <Link key={x.slug} href={`/?c=${x.slug}`} className={`chip ${c === x.slug ? 'on' : ''}`}>{x.name_ar}</Link>
        ))}
      </div>

      {!c && !query && (
        <section className="hero">
          <div style={{ position: 'absolute', left: -30, bottom: -40, opacity: 0.18 }}><Star size={170} /></div>
          <div>
            <h1 className="kufi">{TAGLINE_AR}</h1>
            <div dir="ltr" style={{ letterSpacing: 2, fontSize: 13, color: '#d9b45a', margin: '4px 0 6px', textAlign: 'right' }}>{SLOGAN_EN}</div>
            <p>تشكيلات مختارة بعناية — ملابس نسائية ورجالية وأطفال وإكسسوارات</p>
          </div>
          <Link href="/?c=women" className="btn btn-gold" style={{ alignSelf: 'flex-start' }}>تسوّق الآن</Link>
        </section>
      )}

      <div className="section-title">
        <h2 className="kufi">
          {query ? `نتائج البحث: ${query}` : c === 'offers' ? 'العروض والتخفيضات' : c ? cats.find((x) => x.slug === c)?.name_ar ?? 'المنتجات' : 'وصل حديثًا'}
        </h2>
        <span className="muted" style={{ fontSize: 13 }}>{products.length} منتج</span>
      </div>

      {products.length === 0 ? (
        <p className="muted">لا توجد منتجات هنا حاليًا.</p>
      ) : (
        <div className="grid">
          {products.map((p) => (
            <Link key={p.id} href={`/p/${p.id}`} className="pcard">
              <div style={{ position: 'relative' }}>
                <ProductImage src={p.images[0]} alt={p.title_ar} />
                {!p.in_stock && <div className="oos"><span>غير متوفر</span></div>}
                {p.in_stock && p.discountPct && <span className="sale-badge">-{Math.round(p.discountPct * 100)}%</span>}
              </div>
              <div className="pname">{p.title_ar}</div>
              <div className="price">
                {formatEGP(p.price)}
                {p.compareAt && <s className="compare">{formatEGP(p.compareAt)}</s>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
