import type { Metadata } from 'next';
import Link from 'next/link';
import { orderToken } from '@/lib/auth';
import { currentCustomer } from '@/lib/customer';
import { listReturns, listStoreProducts, ordersByPhone, returnDeadline } from '@/lib/data';
import { formatEGP } from '@/lib/pricing';
import { RETURN_DAYS } from '@/lib/policy';
import { CUSTOMER_STEPS, RETURN_REASONS, RETURN_STATUS_LABELS } from '@/lib/types';
import { ProductImage } from '@/components/ui';
import { loginAction, logoutAction, returnAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'حسابي', robots: { index: false, follow: false } };

type SP = { e?: string; ok?: string; n?: string; p?: string; next?: string };

function customerStatus(s: string) {
  if (s === 'cancelled') return 'ملغي';
  if (s === 'refused') return 'لم يتم الاستلام';
  if (s === 'returned') return 'مرتجع';
  return CUSTOMER_STEPS.find((x) => x.statuses.includes(s as any))?.label ?? s;
}

export default async function Account({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const me = await currentCustomer();
  const wa = process.env.NEXT_PUBLIC_WHATSAPP;

  if (!me) {
    return (
      <div style={{ maxWidth: 420, margin: '0 auto', padding: '28px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h1 className="kufi" style={{ margin: 0, color: '#0b3a5b' }}>تسجيل الدخول</h1>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          ادخل باسمك ورقم الواتساب فقط — بدون كلمة مرور. من حسابك تتابع طلباتك وتطلب الاسترجاع أو الاستبدال بنفسك.
        </p>
        {sp.e && <div className="error" role="alert">{sp.e}</div>}
        <form action={loginAction} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input type="hidden" name="next" value={sp.next ?? ''} />
          <div className="field"><label htmlFor="lname">الاسم</label><input id="lname" name="name" className="input" required autoComplete="name" defaultValue={sp.n} /></div>
          <div className="field"><label htmlFor="lphone">رقم الواتساب</label><input id="lphone" name="phone" className="input" required inputMode="tel" dir="ltr" placeholder="01xxxxxxxxx" autoComplete="tel" defaultValue={sp.p} /></div>
          <button className="btn">دخول</button>
        </form>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>إن كان لك طلبات سابقة، اكتب نفس الاسم الأول ونفس الرقم المستخدمين في الطلب.</p>
      </div>
    );
  }

  const [orders, returns, store] = await Promise.all([ordersByPhone(me.phone), listReturns(me.phone), listStoreProducts()]);
  const img = new Map(store.map((p) => [p.id, p.images[0]]));
  const tokens = new Map(await Promise.all(orders.map(async (o) => [o.id, await orderToken(o.id)] as const)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '16px 0', maxWidth: 720, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <h1 className="kufi" style={{ margin: 0, color: '#0b3a5b' }}>أهلًا {me.name.split(' ')[0] || 'بك'} 👋</h1>
          <div className="muted" dir="ltr" style={{ fontSize: 13, textAlign: 'right' }}>{me.phone}</div>
        </div>
        <form action={logoutAction}><button className="btn btn-outline btn-sm">تسجيل الخروج</button></form>
      </div>

      {sp.ok && <div className="demo-banner" role="status">{sp.ok}</div>}
      {sp.e && <div className="error" role="alert">{sp.e}</div>}

      {returns.length > 0 && (
        <section className="card" id="returns" style={{ padding: '12px 16px' }}>
          <h2 style={{ fontSize: 16, margin: '0 0 8px' }}>طلبات الاسترجاع والاستبدال</h2>
          {returns.map((r) => (
            <div key={r.id} className="review">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <b>{r.kind === 'exchange' ? 'استبدال' : 'استرجاع'} #{r.id}</b>
                <span className={`status ${r.status === 'rejected' ? 'st-refused' : ['refunded', 'exchanged'].includes(r.status) ? 'st-delivered' : 'st-confirmed'}`}>{RETURN_STATUS_LABELS[r.status]}</span>
              </div>
              <div style={{ fontSize: 13 }}>{r.qty}× {r.title} — طلب #{r.order_id}</div>
              <div className="muted" style={{ fontSize: 12 }}>{r.reason}{r.note ? ` — ${r.note}` : ''} · {new Date(r.created_at).toLocaleDateString('ar-EG')}</div>
            </div>
          ))}
        </section>
      )}

      <h2 className="kufi" style={{ margin: '6px 0 0', fontSize: 18 }}>طلباتي ({orders.length})</h2>
      {orders.length === 0 && (
        <p className="muted">لا توجد طلبات بهذا الرقم بعد. <Link href="/" style={{ color: '#1e6fa8' }}>ابدأ التسوق</Link></p>
      )}
      {orders.map((o) => {
        const dl = returnDeadline(o);
        const canReturn = dl && dl.getTime() > Date.now();
        const reqd = (pid: string) => returns.filter((r) => r.order_id === o.id && r.product_id === pid && r.status !== 'rejected').reduce((a, r) => a + r.qty, 0);
        return (
          <section key={o.id} id={`o${o.id}`} className="card" style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div><b dir="ltr">#{o.id}</b> <span className="muted" style={{ fontSize: 12 }}>{new Date(o.created_at).toLocaleDateString('ar-EG')}</span></div>
              <span className={`status st-${o.status}`}>{customerStatus(o.status)}</span>
            </div>
            {o.items.map((it, i) => {
              const left = it.qty - reqd(it.product_id);
              return (
                <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{ width: 56, flex: 'none' }}><ProductImage src={img.get(it.product_id)} alt={it.title} /></div>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                    <div>{it.title}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{[it.color, it.size, `× ${it.qty}`].filter(Boolean).join(' — ')} — {formatEGP(it.unit_price)}</div>
                    {canReturn && left > 0 && (
                      <details>
                        <summary style={{ color: '#1e6fa8', cursor: 'pointer', fontWeight: 600 }}>طلب استرجاع أو استبدال</summary>
                        <form action={returnAction} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                          <input type="hidden" name="order" value={o.id} />
                          <input type="hidden" name="product" value={it.product_id} />
                          <div style={{ display: 'flex', gap: 14 }}>
                            <label><input type="radio" name="kind" value="refund" defaultChecked /> استرداد المبلغ</label>
                            <label><input type="radio" name="kind" value="exchange" /> استبدال (مقاس/لون)</label>
                          </div>
                          <select name="reason" className="input" required defaultValue="">
                            <option value="" disabled>سبب الطلب</option>
                            {RETURN_REASONS.map((r) => <option key={r}>{r}</option>)}
                          </select>
                          {left > 1 && (
                            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>الكمية
                              <input name="qty" type="number" min={1} max={left} defaultValue={1} className="input" style={{ width: 80, minHeight: 38 }} />
                            </label>
                          )}
                          <textarea name="note" className="input" rows={2} maxLength={500} placeholder="تفاصيل إضافية (اختياري) — مثل المقاس المطلوب للاستبدال" />
                          <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }}>إرسال الطلب</button>
                        </form>
                      </details>
                    )}
                    {left <= 0 && <div style={{ color: '#1e6fa8', fontSize: 12 }}>✔ تم تقديم طلب استرجاع</div>}
                  </div>
                </div>
              );
            })}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', borderTop: '1px solid #e8edf1', paddingTop: 8 }}>
              <span style={{ fontSize: 13 }}>الإجمالي: <b>{formatEGP(o.total + (o.shipping_fee ?? 0))}</b></span>
              <div style={{ display: 'flex', gap: 8 }}>
                {o.status === 'delivered' && <Link className="btn btn-gold btn-sm" href={`/track/${o.id}?t=${tokens.get(o.id)}#review`}>⭐ قيّم</Link>}
                <Link className="btn btn-outline btn-sm" href={`/track/${o.id}?t=${tokens.get(o.id)}`}>تفاصيل وتتبع</Link>
              </div>
            </div>
            {o.status === 'delivered' && (
              <div className="muted" style={{ fontSize: 12 }}>
                {canReturn ? `الاسترجاع متاح حتى ${dl!.toLocaleDateString('ar-EG')} (${RETURN_DAYS} يومًا من الاستلام)` : `انتهت مدة الاسترجاع (${RETURN_DAYS} يومًا من الاستلام)`}
              </div>
            )}
          </section>
        );
      })}

      {wa && <a className="btn btn-outline" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">تحتاج مساعدة؟ تواصل معنا على واتساب</a>}
    </div>
  );
}
