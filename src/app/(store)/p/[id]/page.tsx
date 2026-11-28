import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStoreProduct, productReviews, relatedProducts, siblingProducts } from '@/lib/data';
import { formatEGP } from '@/lib/pricing';
import { siteUrl } from '@/lib/site';
import { RETURN_DAYS } from '@/lib/policy';
import { ProductImage, Stars } from '@/components/ui';
import AddToCart from './AddToCart';
import Gallery from './Gallery';
import ProductInfo from '@/components/ProductInfo';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const p = await getStoreProduct(id);
  if (!p) return { title: 'المنتج غير موجود', robots: { index: false } };
  const desc = `${p.title_ar} — ${p.categoryName} من رونق RAWNQ بسعر ${formatEGP(p.price)}${p.compareAt ? ` بدلًا من ${formatEGP(p.compareAt)}` : ''}. توصيل لكل محافظات مصر واسترجاع خلال ${RETURN_DAYS} يومًا.`;
  return {
    title: p.title_ar,
    description: desc,
    alternates: { canonical: `/p/${p.id}` },
    openGraph: { type: 'website', title: p.title_ar, description: desc, url: `/p/${p.id}`, images: p.images.slice(0, 4).map((u) => ({ url: u, alt: p.title_ar })) },
    twitter: { card: 'summary_large_image', title: p.title_ar, description: desc, images: p.images.slice(0, 1) },
    robots: p.in_stock ? undefined : { index: false, follow: true },
  };
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const p = await getStoreProduct(id);
  if (!p) notFound();
  const [siblings, related, reviews] = await Promise.all([siblingProducts(p), relatedProducts(p), productReviews(p)]);
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;

  const base = siteUrl();
  const until = p.discountUntil ? p.discountUntil.slice(0, 10) : new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'Product',
      name: p.title_ar, image: p.images.slice(0, 8), sku: `RQ-${p.id.slice(0, 8).toUpperCase()}`,
      description: `${p.title_ar} — ${p.categoryName}`, category: p.categoryName,
      brand: { '@type': 'Brand', name: 'RAWNQ' },
      ...(p.colors[0] ? { color: p.colors[0].name } : {}),
      ...(p.spu ? { inProductGroupWithID: p.spu } : {}),
      offers: {
        '@type': 'Offer', url: `${base}/p/${p.id}`, priceCurrency: 'EGP', price: p.price, priceValidUntil: until,
        availability: p.in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', itemCondition: 'https://schema.org/NewCondition',
        seller: { '@id': `${base}/#store` },
        shippingDetails: {
          '@type': 'OfferShippingDetails', shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'EG' },
          shippingRate: { '@type': 'MonetaryAmount', minValue: 0, maxValue: 120, currency: 'EGP' },
        },
        hasMerchantReturnPolicy: {
          '@type': 'MerchantReturnPolicy', applicableCountry: 'EG', returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
          merchantReturnDays: RETURN_DAYS, returnMethod: 'https://schema.org/ReturnByMail',
        },
      },
      ...(reviews.length ? {
        aggregateRating: { '@type': 'AggregateRating', ratingValue: avg.toFixed(1), reviewCount: reviews.length, bestRating: 5, worstRating: 1 },
        review: reviews.slice(0, 5).map((r) => ({
          '@type': 'Review', author: { '@type': 'Person', name: r.name }, datePublished: r.created_at.slice(0, 10),
          reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 }, ...(r.comment ? { reviewBody: r.comment } : {}),
        })),
      } : {}),
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${base}/` },
        { '@type': 'ListItem', position: 2, name: p.categoryName, item: `${base}/?c=${p.category}` },
        { '@type': 'ListItem', position: 3, name: p.title_ar },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <div className="pdp">
        <Gallery images={p.images} title={p.title_ar} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <nav className="muted" style={{ fontSize: 13 }} aria-label="مسار التنقل">
              <Link href="/">الرئيسية</Link> › <Link href={`/?c=${p.category}`}>{p.categoryName}</Link>
            </nav>
            <h1 style={{ margin: '4px 0', fontSize: 20, fontWeight: 600 }}>{p.title_ar}</h1>
            {reviews.length > 0 && (
              <a href="#reviews" className="prate" style={{ color: 'inherit', textDecoration: 'none' }}>
                <Stars value={avg} size={15} /> <b>{avg.toFixed(1)}</b> <span className="muted">({reviews.length} تقييم)</span>
              </a>
            )}
          </div>

          {siblings.length > 0 && (
            <div>
              <div style={{ fontWeight: 600, marginBottom: 6, fontSize: 14 }}>ألوان أخرى من نفس الموديل</div>
              <div className="swatches">
                <span className="cur" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, fontSize: 12, width: 64 }}>
                  {p.images[0] ? <img src={p.images[0]} alt="" /> : <i className="dot" style={{ background: p.colors[0]?.hex }} />}
                  {p.colors[0]?.name ?? 'الحالي'}
                </span>
                {siblings.map((s) => (
                  <Link key={s.id} href={`/p/${s.id}`} title={s.colors[0]?.name}>
                    {s.images[0] ? <img src={s.images[0]} alt={s.colors[0]?.name ?? ''} loading="lazy" /> : <i className="dot" style={{ background: s.colors[0]?.hex }} />}
                    <span>{s.colors[0]?.name ?? ''}{!s.in_stock ? ' (غير متوفر)' : ''}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <AddToCart
            product={{ id: p.id, title: p.title_ar, price: p.price, image: p.images[0], colors: p.colors, sizes: p.sizes, inStock: p.in_stock, discountPct: p.discountPct, discountUntil: p.discountUntil, compareAt: p.compareAt }}
          />
          <ProductInfo p={p} />
        </div>
      </div>

      <section className="card" id="reviews" style={{ padding: '14px 16px', marginTop: 18 }}>
        <h2 className="kufi" style={{ margin: '0 0 6px', fontSize: 18 }}>تقييمات العملاء {reviews.length > 0 && <span className="muted" style={{ fontSize: 14 }}>({reviews.length})</span>}</h2>
        {reviews.length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>لا توجد تقييمات بعد. اشترِ المنتج وقيّمه بعد الاستلام واحصل على كوبون خصم 20 ج.م 🎁</p>
        ) : (
          <>
            <div className="prate" style={{ fontSize: 15, marginBottom: 6 }}><Stars value={avg} size={18} /> <b>{avg.toFixed(1)} من 5</b></div>
            {reviews.slice(0, 20).map((r) => (
              <div className="review" key={r.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <b>{r.name} <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>✔ مشترٍ موثّق</span></b>
                  <span className="muted" style={{ fontSize: 12 }}>{new Date(r.created_at).toLocaleDateString('ar-EG')}</span>
                </div>
                <Stars value={r.rating} />
                {r.comment && <p style={{ margin: 0, fontSize: 14 }}>{r.comment}</p>}
              </div>
            ))}
          </>
        )}
      </section>

      {related.length > 0 && (
        <section style={{ marginTop: 22 }}>
          <div className="section-title"><h2 className="kufi">قد يعجبك أيضًا</h2></div>
          <div className="grid">
            {related.map((r) => (
              <Link key={r.id} href={`/p/${r.id}`} className="pcard">
                <div style={{ position: 'relative' }}>
                  <ProductImage src={r.images[0]} alt={r.title_ar} />
                  {r.discountPct && <span className="sale-badge">-{Math.round(r.discountPct * 100)}%</span>}
                </div>
                <div className="pname">{r.title_ar}</div>
                <div className="price">{formatEGP(r.price)}{r.compareAt && <s className="compare">{formatEGP(r.compareAt)}</s>}</div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
