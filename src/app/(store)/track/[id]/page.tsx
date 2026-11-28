import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { verifyOrderToken } from '@/lib/auth';
import { getOrder, listCoupons, listStoreProducts, orderReviews } from '@/lib/data';
import { formatEGP } from '@/lib/pricing';
import { REVIEW_COUPON_DAYS, REVIEW_COUPON_MIN_ORDER, REVIEW_COUPON_VALUE } from '@/lib/policy';
import { CUSTOMER_STEPS } from '@/lib/types';
import { ProductImage } from '@/components/ui';
import { reviewAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'تتبع طلبك', robots: { index: false, follow: false } };

export default async function Track({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; ok?: string; e?: string; coupon?: string }> }) {
  const { id: sid } = await params;
  const { t, ok, e, coupon } = await searchParams;
  const id = Number(sid);
  if (!(await verifyOrderToken(id, t))) notFound();
  const o = await getOrder(id);
  if (!o) notFound();
  const [reviews, store, coupons] = await Promise.all([orderReviews(id), listStoreProducts(), listCoupons()]);
  const products = new Map(store.map((p) => [p.id, p]));
  const stopped = ['refused', 'returned', 'cancelled'].includes(o.status);
  const cur = CUSTOMER_STEPS.findIndex((s) => s.statuses.includes(o.status));
  const delivered = o.status === 'delivered';
  const items = o.items.filter((it, i, a) => a.findIndex((x) => x.product_id === it.product_id) === i);
  const reviewed = new Set(reviews.map((r) => r.product_id));
  const myCoupon = coupon || reviews.find((r) => r.coupon_code)?.coupon_code;
  const cinfo = myCoupon ? coupons.find((c) => c.code === myCoupon) : undefined;
  const wa = process.env.NEXT_PUBLIC_WHATSAPP;
  const grand = o.total + (o.shipping_fee ?? 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '16px 0', maxWidth: 640, margin: '0 auto' }}>
      <h1 className="kufi" style={{ margin: 0, color: '#0b3a5b' }}>طلب رقم <span dir="ltr">#{o.id}</span></h1>
      <div className="muted" style={{ fontSize: 13 }}>بتاريخ {new Date(o.created_at).toLocaleDateString('ar-EG')} — احفظ هذا الرابط لمتابعة طلبك.</div>

      <section className="card" style={{ padding: '12px 16px' }}>
        <h2 style={{ fontSize: 16, margin: '0 0 4px' }}>حالة الطلب</h2>
        {stopped ? (
          <p style={{ margin: 0, color: '#8c2f17', fontWeight: 700 }}>{o.status === 'cancelled' ? 'تم إلغاء الطلب' : o.status === 'returned' ? 'تم استرجاع الطلب' : 'لم يتم استلام الطلب'}</p>
        ) : (
          <div className="steps">
            {CUSTOMER_STEPS.map((s, i) => (
              <div key={s.label} className={`step ${i <= cur ? 'done' : ''} ${i === cur ? 'now' : ''}`}><i />{s.label}</div>
            ))}
          </div>
        )}
      </section>

      <section className="card" style={{ padding: '12px 16px' }} id="review">
        <h2 style={{ fontSize: 16, margin: '0 0 8px' }}>{delivered ? 'قيّم مشترياتك' : 'المنتجات'}</h2>
        {delivered && !myCoupon && (
          <p style={{ margin: '0 0 10px', fontSize: 14, background: '#fffaf0', padding: 10, borderRadius: 10 }}>
            🎁 قيّم أي منتج واحصل فورًا على كوبون خصم <b>{REVIEW_COUPON_VALUE} ج.م</b> على طلبك القادم (بقيمة {REVIEW_COUPON_MIN_ORDER} ج.م أو أكثر)، صالح لمدة {REVIEW_COUPON_DAYS} أيام.
          </p>
        )}
        {e && <div className="error" role="alert" style={{ marginBottom: 10 }}>{e}</div>}
        {myCoupon && (
          <div className="coupon-box" style={{ marginBottom: 12 }}>
            <div>{ok ? 'شكرًا لتقييمك! 💙 هدية رونق لك:' : 'كوبون الشكر الخاص بك:'}</div>
            <b className="code" dir="ltr">{myCoupon}</b>
            <div style={{ fontSize: 14 }}>خصم {REVIEW_COUPON_VALUE} ج.م على طلب بقيمة {REVIEW_COUPON_MIN_ORDER} ج.م أو أكثر — استخدام مرة واحدة
              {cinfo?.expires_at && <> — ينتهي {new Date(cinfo.expires_at).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })}</>}
              {cinfo && cinfo.max_uses != null && cinfo.uses >= cinfo.max_uses && <b style={{ color: '#8c2f17' }}> (تم استخدامه)</b>}
            </div>
            <Link href="/" className="btn btn-gold" style={{ alignSelf: 'center' }}>تسوّق الآن واستخدم الكوبون</Link>
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {items.map((it) => {
            const p = products.get(it.product_id);
            const done = reviewed.has(it.product_id);
            return (
              <div key={it.product_id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', borderTop: '1px solid #e8edf1', paddingTop: 12 }}>
                <div style={{ width: 72, flex: 'none' }}><ProductImage src={p?.images[0]} alt={it.title} /></div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 14 }}>{p ? <Link href={`/p/${p.id}`}>{it.title}</Link> : it.title}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{[it.color, it.size, `× ${it.qty}`].filter(Boolean).join(' — ')} — {formatEGP(it.unit_price)}</div>
                  {delivered && (done ? <div style={{ color: '#1e6fa8', fontSize: 13 }}>✔ تم التقييم، شكرًا لك</div> : (
                    <form action={reviewAction} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <input type="hidden" name="order" value={o.id} />
                      <input type="hidden" name="t" value={t} />
                      <input type="hidden" name="product" value={it.product_id} />
                      <fieldset className="star-input" style={{ border: 0, padding: 0, margin: 0 }}>
                        <legend className="muted" style={{ fontSize: 12, padding: 0 }}>تقييمك</legend>
                        {[5, 4, 3, 2, 1].map((n) => (
                          <span key={n} style={{ display: 'contents' }}>
                            <input type="radio" id={`r-${it.product_id}-${n}`} name="rating" value={n} required />
                            <label htmlFor={`r-${it.product_id}-${n}`} title={`${n} نجوم`}>★</label>
                          </span>
                        ))}
                      </fieldset>
                      <textarea name="comment" className="input" rows={2} maxLength={600} placeholder="رأيك في الخامة والمقاس والجودة (اختياري)" />
                      <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }}>إرسال التقييم</button>
                    </form>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card" style={{ padding: '12px 16px', fontSize: 14, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>المنتجات</span><b>{formatEGP(o.total + (o.discount ?? 0))}</b></div>
        {o.discount ? <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>خصم الكوبون</span><b>-{formatEGP(o.discount)}</b></div> : null}
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>التوصيل</span><b>{o.free_shipping ? 'مجاني' : formatEGP(o.shipping_fee ?? 0)}</b></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #e8edf1', paddingTop: 6 }}><span>الإجمالي</span><b>{formatEGP(grand)}</b></div>
      </section>

      {wa && <a className="btn btn-outline" href={`https://wa.me/${wa}?text=${encodeURIComponent(`استفسار عن طلب رقم ${o.id}`)}`} target="_blank" rel="noreferrer">تواصل معنا على واتساب</a>}
    </div>
  );
}
