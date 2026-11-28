import type { Metadata } from 'next';
import Link from 'next/link';
import { getCategories, listStoreProducts, ratingStats, statFor } from '@/lib/data';
import { formatEGP } from '@/lib/pricing';
import { ProductImage, Stars } from '@/components/ui';
import { normalizeAr } from '@/lib/site';
import HeroReel from '@/components/HeroReel';
import type { PricedProduct } from '@/lib/types';

/** صور البانر المتحرك: منتجات متوفرة متنوعة الأقسام (بالتناوب) */
function heroPicks(all: PricedProduct[]) {
  const by = new Map<string, PricedProduct[]>();
  for (const p of all) if (p.in_stock && p.images[0]) by.set(p.category, [...(by.get(p.category) ?? []), p]);
  const order = ['women', 'men', 'bags', 'kids', 'accessories', 'sale'].filter((c) => by.has(c)).concat([...by.keys()].filter((c) => !['women', 'men', 'bags', 'kids', 'accessories', 'sale'].includes(c)));
  const out: { id: string; image: string; title: string }[] = [];
  for (let i = 0; out.length < 10 && order.some((c) => (by.get(c)?.length ?? 0) > i); i++)
    for (const c of order) { const p = by.get(c)?.[i]; if (p && out.length < 10) out.push({ id: p.id, image: p.images[0], title: p.title_ar }); }
  return out;
}

export const dynamic = 'force-dynamic';

const PAGE = 40;
type SP = { c?: string; q?: string; page?: string };

const CAT_SEO: Record<string, string> = {
  women: 'ملابس نسائية أونلاين — فساتين، بلوزات، تنانير وعبايات بأحدث الموديلات',
  men: 'ملابس رجالية أونلاين — قمصان، تيشيرتات، بناطيل وجواكت',
  kids: 'ملابس أطفال أونلاين — أطقم وفساتين وملابس بناتي وولادي',
  accessories: 'إكسسوارات حريمي — سلاسل، أقراط، ساعات ونظارات',
  bags: 'شنط حريمي أونلاين — شنط يد وكتف وكروس',
  sale: 'عروض وتصفيات على الملابس والإكسسوارات',
  offers: 'عروض وتخفيضات رونق',
};

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const { c, q, page } = await searchParams;
  if (q) return { title: `نتائج البحث: ${q}`, robots: { index: false, follow: true } };
  if (!c) return { alternates: { canonical: '/' } };
  const cat = (await getCategories()).find((x) => x.slug === c);
  const title = CAT_SEO[c] ?? cat?.name_ar ?? 'المنتجات';
  const p = Number(page) > 1 ? `&page=${page}` : '';
  return {
    title,
    description: `${title} من رونق RAWNQ بأسعار مميزة. توصيل لكل محافظات مصر، شحن مجاني فوق 1000 ج.م، واسترجاع خلال 15 يومًا.`,
    alternates: { canonical: `/?c=${c}${p}` },
  };
}

export default async function Home({ searchParams }: { searchParams: Promise<SP> }) {
  const { c, q, page } = await searchParams;
  const [cats, all0, stats] = await Promise.all([getCategories(), listStoreProducts(c === 'offers' ? undefined : c), ratingStats()]);
  const all = c === 'offers' ? all0.filter((p) => p.compareAt) : all0;
  const hasOffers = c === 'offers' || all0.some((p) => p.compareAt);
  const query = q?.trim();
  // بحث مرن: كل كلمة لازم تظهر في اسم المنتج أو القسم، مع تطبيع الحروف العربية
  const words = query ? normalizeAr(query).split(' ').filter(Boolean) : [];
  const products = words.length
    ? all.filter((p) => { const t = normalizeAr(`${p.title_ar} ${p.categoryName} ${p.colors.map((x) => x.name).join(' ')}`); return words.every((w) => t.includes(w)); })
    : all;
  const visibleCats = cats.filter((x) => x.slug !== 'default');
  const pg = Math.max(1, Number(page) || 1);
  const pages = Math.max(1, Math.ceil(products.length / PAGE));
  const shown = products.slice((pg - 1) * PAGE, pg * PAGE);
  const href = (n: number) => { const u = new URLSearchParams(); if (c) u.set('c', c); if (query) u.set('q', query); if (n > 1) u.set('page', String(n)); const s = u.toString(); return s ? `/?${s}` : '/'; };

  return (
    <>
      <div className="chips" id="categories">
        <Link href="/" className={`chip ${!c ? 'on' : ''}`}>الكل</Link>
        {hasOffers && <Link href="/?c=offers" className={`chip ${c === 'offers' ? 'on' : ''}`} style={c === 'offers' ? undefined : { color: '#8c2f17', borderColor: '#e3b5a8' }}>العروض</Link>}
        {visibleCats.map((x) => (
          <Link key={x.slug} href={`/?c=${x.slug}`} className={`chip ${c === x.slug ? 'on' : ''}`}>{x.name_ar}</Link>
        ))}
      </div>

      {!c && !query && pg === 1 && (
        <HeroReel picks={heroPicks(all)} />
      )}

      <div className="trust">
        <span>🚚 توصيل لكل المحافظات</span>
        <span>🎁 شحن مجاني فوق 1000 ج.م</span>
        <span>↩️ استرجاع خلال 15 يومًا</span>
        <span>✅ فحص كل قطعة قبل الشحن</span>
      </div>

      <div className="section-title">
        {c || query ? (
          <h1 className="kufi" style={{ fontSize: 20 }}>
            {query ? `نتائج البحث: ${query}` : c === 'offers' ? 'العروض والتخفيضات' : cats.find((x) => x.slug === c)?.name_ar ?? 'المنتجات'}
          </h1>
        ) : <h2 className="kufi">وصل حديثًا</h2>}
        <span className="muted" style={{ fontSize: 13 }}>{products.length} منتج</span>
      </div>

      {shown.length === 0 ? (
        <div className="muted" style={{ padding: '20px 0' }}>
          {query ? <>لم نجد نتائج لـ «{query}». جرّب كلمة أخرى مثل: فستان، قميص، شنطة — أو <Link href="/" style={{ color: '#1e6fa8' }}>تصفح كل المنتجات</Link>.</> : 'لا توجد منتجات هنا حاليًا.'}
        </div>
      ) : (
        <div className="grid">
          {shown.map((p, i) => {
            const st = statFor(stats, p);
            return (
              <Link key={p.id} href={`/p/${p.id}`} className="pcard">
                <div style={{ position: 'relative' }}>
                  <ProductImage src={p.images[0]} alt={`${p.title_ar} — ${p.categoryName}`} eager={i < 4} />
                  {!p.in_stock && <div className="oos"><span>غير متوفر</span></div>}
                  {p.in_stock && p.discountPct && <span className="sale-badge">-{Math.round(p.discountPct * 100)}%</span>}
                </div>
                <div className="pname">{p.title_ar}</div>
                {st && <div className="prate"><Stars value={st.avg} size={12} /> <span className="muted">({st.count})</span></div>}
                <div className="price">
                  {formatEGP(p.price)}
                  {p.compareAt && <s className="compare">{formatEGP(p.compareAt)}</s>}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {pages > 1 && (
        <nav className="pager" aria-label="الصفحات">
          {pg > 1 && <Link href={href(pg - 1)} className="btn btn-outline btn-sm">السابق</Link>}
          <span className="muted">صفحة {pg} من {pages}</span>
          {pg < pages && <Link href={href(pg + 1)} className="btn btn-outline btn-sm">التالي</Link>}
        </nav>
      )}
    </>
  );
}
