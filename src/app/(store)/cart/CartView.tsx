'use client';
import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useCart, type CartLine } from '@/components/cart';
import { Icon, ProductImage } from '@/components/ui';
import { formatEGP } from '@/lib/pricing';
import {
  COD_DEPOSIT, COD_MAX, COD_MIN, FREE_SHIPPING_MIN, GOVERNORATES, MENOUFIA, OTHER_CITY, UNCLAIMED_DAYS,
  codEligibility, shippingQuote, type PaymentMethod, type ShippingZone,
} from '@/lib/policy';
import { checkCoupon, placeOrder } from './actions';

export default function CartView({ areas, zones, instapay, me }: { areas: string[]; zones: ShippingZone[]; instapay?: string; me?: { name: string; phone: string } }) {
  const cart = useCart();
  const router = useRouter();
  const [err, setErr] = useState('');
  const [removed, setRemoved] = useState<CartLine[]>([]);
  const [pending, start] = useTransition();
  const [gov, setGov] = useState('');
  const [city, setCity] = useState('');
  const [pay, setPay] = useState<PaymentMethod>('instapay');
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState<{ code: string; discount: number; label: string } | null>(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [checking, startCheck] = useTransition();

  const goods = cart.total;
  // إعادة التحقق من الكوبون إذا تغيّرت السلة
  useEffect(() => {
    if (!coupon) return;
    checkCoupon(coupon.code, goods).then((r) => {
      if (r.ok) setCoupon({ code: r.code, discount: r.discount, label: r.label });
      else { setCoupon(null); setCouponMsg(r.error); }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goods]);

  if (cart.lines.length === 0) {
    return (
      <div style={{ padding: '48px 0', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
        <h1 className="kufi" style={{ margin: 0, color: '#0b3a5b' }}>السلة فارغة</h1>
        {removed.length > 0 && (
          <div className="undo-bar" role="status">
            <span>تم حذف {removed.length === 1 ? `«${removed[0].title}»` : `${removed.length} منتجات`} من السلة</span>
            <button type="button" onClick={() => { cart.restore(removed); setRemoved([]); }}>تراجع</button>
          </div>
        )}
        <Link href="/" className="btn">ابدأ التسوق</Link>
      </div>
    );
  }

  // الخصم يُعاد حسابه نسبيًا إذا تغيّرت السلة بعد تطبيق الكوبون
  const couponDiscount = coupon ? Math.min(goods, coupon.discount) : 0;
  const subtotal = goods - couponDiscount;
  const area = gov === MENOUFIA ? city : gov;
  const quote = shippingQuote(subtotal, gov, area, zones, areas);
  const free = quote.free;
  const fee = area ? quote.fee : 0;
  const grand = subtotal + fee;
  const cod = codEligibility(subtotal, area, areas);
  const method: PaymentMethod = pay === 'cod' && !cod.ok ? 'instapay' : pay;
  const deposit = method === 'cod' ? Math.ceil(grand * COD_DEPOSIT) : grand;
  const remainingForFree = Math.max(0, FREE_SHIPPING_MIN + 1 - subtotal);

  function submit(fd: FormData) {
    setErr('');
    if (!gov) return setErr('اختر المحافظة');
    if (gov === MENOUFIA && !city) return setErr('اختر المركز أو المدينة');
    start(async () => {
      const r = await placeOrder({
        customer_name: String(fd.get('name') ?? ''),
        phone: String(fd.get('phone') ?? ''),
        governorate: gov,
        area,
        payment_method: method,
        coupon: coupon?.code,
        address: String(fd.get('address') ?? ''),
        notes: String(fd.get('notes') ?? ''),
        items: cart.lines.map((l) => ({ product_id: l.product_id, color: l.color, size: l.size, qty: l.qty })),
      });
      if (r.ok) { cart.clear(); router.push(`/order/${r.id}?pay=${method}&dep=${deposit}`); }
      else setErr(r.error);
    });
  }

  return (
    <div style={{ display: 'grid', gap: 24, paddingTop: 18, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
      <section>
        <h1 className="kufi" style={{ margin: '0 0 8px', fontSize: 24, color: '#0b3a5b' }}>سلة المشتريات</h1>
        {cart.lines.map((l) => (
          <div key={l.key} className="cart-line">
            <ProductImage src={l.image} alt={l.title} />
            <div>
              <div className="pname">{l.title}</div>
              <div className="muted" style={{ fontSize: 13 }}>{[l.color, l.size].filter((x): x is string => !!x && x.length < 40 && !/https?:|\.jpe?g|\.png|\.webp/i.test(x)).join(' · ')}</div>
              <div className="price">{formatEGP(l.price)}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <div className="qty">
                <button type="button" aria-label="زيادة" onClick={() => cart.setQty(l.key, l.qty + 1)}>+</button>
                <span>{l.qty}</span>
                <button type="button" aria-label="تقليل" onClick={() => cart.setQty(l.key, l.qty - 1)}>−</button>
              </div>
              <button type="button" className="remove-line" aria-label={`حذف ${l.title} من السلة`}
                onClick={() => { setRemoved([l]); cart.setQty(l.key, 0); }}>
                🗑 حذف
              </button>
            </div>
          </div>
        ))}
        {removed.length > 0 && (
          <div className="undo-bar" role="status">
            <span>تم حذف {removed.length === 1 ? `«${removed[0].title}»` : `${removed.length} منتجات`} من السلة</span>
            <button type="button" onClick={() => { cart.restore(removed); setRemoved([]); }}>تراجع</button>
          </div>
        )}
        {cart.lines.length > 1 && (
          <button type="button" className="remove-line" style={{ marginTop: 10 }} onClick={() => { setRemoved(cart.lines); cart.clear(); }}>
            إفراغ السلة بالكامل
          </button>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 0 8px', fontSize: 18, fontWeight: 700 }}>
          <span>إجمالي المنتجات</span><span style={{ color: '#0b3a5b' }}>{formatEGP(goods)}</span>
        </div>

        {/* عرض الشحن المجاني */}
        <div className="info-box" style={{ background: free ? '#e6f0f8' : '#fff' }}>
          <div style={{ fontWeight: 700, color: '#1e6fa8' }}>
            <Icon name="truck" size={18} color="#1e6fa8" />
            {free ? 'مبروك! طلبك مؤهل للشحن المجاني' : `عرض: شحن مجاني للطلبات فوق ${FREE_SHIPPING_MIN.toLocaleString('en-US')} ج.م`}
          </div>
          {!free && (
            <>
              <div className="muted">أضف منتجات بقيمة {formatEGP(remainingForFree)} لتحصل على الشحن مجاناً.</div>
              <div style={{ height: 6, background: '#e4ddcb', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, (subtotal / FREE_SHIPPING_MIN) * 100)}%`, height: '100%', background: '#1e6fa8' }} />
              </div>
            </>
          )}
          <div>
            <b>مكان الشحن:</b>{' '}
            {area ? `${gov}${gov === MENOUFIA ? ` — ${city}` : ''}` : 'اختر المحافظة في بيانات التوصيل'}
            {area && (
              <span> — تكلفة التوصيل: <b style={{ color: free ? '#1e6fa8' : undefined }}>{free ? 'مجاناً' : quote.zone ? formatEGP(fee) : 'تُحدد على واتساب'}</b></span>
            )}
          </div>
        </div>

        {/* شروط الدفع عند الاستلام */}
        <div className="info-box" style={{ marginTop: 12, fontSize: 13, lineHeight: 1.8 }}>
          <div style={{ fontWeight: 700 }}><Icon name="cash" size={18} color="#1e6fa8" />الدفع عند الاستلام</div>
          <p style={{ margin: 0 }}>
            خدمة الدفع عند الاستلام متاحة فقط عندما يكون السعر الإجمالي للبضاعة المختارة بعد الخصم أكثر من {COD_MIN} جنيه وأقل من {COD_MAX.toLocaleString('en-US')} جنيه، لعملائنا في {areas.join(' و')} فقط.
          </p>
          <div style={{ display: 'block' }}>
            <b>ملاحظة:</b>
            <ol style={{ margin: '4px 0 0', paddingInlineStart: 20 }}>
              <li>الدفع عند الاستلام لا توجد له تكلفة إضافية.</li>
              <li>يُدفع {COD_DEPOSIT * 100}% من قيمة الطلب مقدماً عند التأكيد، والباقي عند الاستلام.</li>
              <li>إذا لم يتم استلام الطلب خلال {UNCLAIMED_DAYS} يوماً بعد وصوله سيرجع إلينا تلقائياً بسبب فشل التوصيل عدة مرات.</li>
            </ol>
          </div>
        </div>
      </section>

      <form action={submit} className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14, alignSelf: 'start' }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>بيانات التوصيل</h2>
        <div className="field"><label htmlFor="name">الاسم</label><input id="name" name="name" className="input" required autoComplete="name" defaultValue={me?.name} /></div>
        <div className="field"><label htmlFor="phone">رقم الموبايل (واتساب)</label><input id="phone" name="phone" className="input" required inputMode="tel" dir="ltr" placeholder="01xxxxxxxxx" autoComplete="tel" defaultValue={me?.phone} /></div>
        <div className="field">
          <label htmlFor="gov">المحافظة</label>
          <select id="gov" className="input" required value={gov} onChange={(e) => { setGov(e.target.value); setCity(''); }}>
            <option value="" disabled>اختر المحافظة</option>
            {GOVERNORATES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        {gov === MENOUFIA && (
          <div className="field">
            <label htmlFor="city">المركز / المدينة</label>
            <select id="city" className="input" required value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="" disabled>اختر</option>
              {areas.map((a) => <option key={a} value={a}>{a}</option>)}
              <option value={OTHER_CITY}>{OTHER_CITY}</option>
            </select>
          </div>
        )}
        <div className="field"><label htmlFor="address">العنوان بالتفصيل</label><textarea id="address" name="address" className="input" rows={2} required /></div>
        <div className="field"><label htmlFor="notes">ملاحظات (اختياري)</label><input id="notes" name="notes" className="input" /></div>

        <div className="field">
          <label htmlFor="coupon">كود الخصم (اختياري)</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input id="coupon" className="input" dir="ltr" value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="RAWNQ10" style={{ flex: 1 }} />
            {coupon ? (
              <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 46 }} onClick={() => { setCoupon(null); setCouponMsg(''); }}>إلغاء</button>
            ) : (
              <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 46 }} disabled={checking || !couponInput.trim()}
                onClick={() => startCheck(async () => {
                  const r = await checkCoupon(couponInput, goods);
                  if (r.ok) { setCoupon({ code: r.code, discount: r.discount, label: r.label }); setCouponMsg(`تم تطبيق ${r.label}`); }
                  else { setCoupon(null); setCouponMsg(r.error); }
                })}>{checking ? '...' : 'تطبيق'}</button>
            )}
          </div>
          {couponMsg && <span style={{ fontSize: 13, color: coupon ? '#1e6fa8' : '#8c2f17' }}>{couponMsg}</span>}
        </div>

        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>طريقة الدفع</legend>
          <label className="card" style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'flex-start', opacity: cod.ok ? 1 : 0.55 }}>
            <input type="radio" name="pay" checked={method === 'cod'} disabled={!cod.ok} onChange={() => setPay('cod')} />
            <span>
              <b>الدفع عند الاستلام</b>
              <div className="muted" style={{ fontSize: 13 }}>
                {cod.ok ? `مقدّم ${COD_DEPOSIT * 100}% (${formatEGP(Math.ceil(grand * COD_DEPOSIT))}) عند التأكيد، والباقي عند الاستلام` : area ? cod.reason : 'اختر المحافظة أولاً'}
              </div>
            </span>
          </label>
          <label className="card" style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <input type="radio" name="pay" checked={method === 'instapay'} onChange={() => setPay('instapay')} />
            <span>
              <b>إنستاباي (InstaPay)</b>
              <div className="muted" style={{ fontSize: 13 }}>
                تحويل قيمة الطلب{instapay ? ` إلى ${instapay}` : ''}، ويتم التأكيد بعد التحقق من استلام المبلغ
              </div>
            </span>
          </label>
        </fieldset>

        <div className="info-box" style={{ background: '#e6f0f8', border: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>المنتجات</span><span>{formatEGP(goods)}</span></div>
          {coupon && (
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#c0262d' }}>
              <span>كوبون {coupon.code} ({coupon.label})</span><span>-{formatEGP(couponDiscount)}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>التوصيل</span>
            <span>{!area ? 'اختر المحافظة' : free ? 'مجاناً' : formatEGP(fee)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, borderTop: '1px solid #c9dcee', paddingTop: 6 }}>
            <span>الإجمالي</span><span>{formatEGP(grand)}</span>
          </div>
          <div>
            المطلوب الآن: <b>{formatEGP(deposit)}</b>
            {method === 'cod' && <> — والباقي {formatEGP(grand - deposit)} عند الاستلام</>}
          </div>
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          بإتمام الطلب أنت توافق على <Link href="/policy" style={{ color: '#1e6fa8' }}>سياسة الدفع والتوصيل والاسترجاع والإلغاء</Link>.
        </div>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="btn" disabled={pending} style={{ minHeight: 52 }}>{pending ? 'جاري إرسال الطلب...' : `تأكيد الطلب — ${formatEGP(grand)}`}</button>
      </form>
    </div>
  );
}
