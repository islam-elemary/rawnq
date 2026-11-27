'use client';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '@/components/cart';
import { ProductImage } from '@/components/ui';
import { formatEGP } from '@/lib/pricing';
import { placeOrder } from './actions';

export default function CartView({ areas }: { areas: string[] }) {
  const cart = useCart();
  const router = useRouter();
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();

  if (cart.lines.length === 0) {
    return (
      <div style={{ padding: '48px 0', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
        <h1 className="kufi" style={{ margin: 0, color: '#0b3a5b' }}>السلة فارغة</h1>
        <Link href="/" className="btn">ابدأ التسوق</Link>
      </div>
    );
  }

  function submit(fd: FormData) {
    setErr('');
    start(async () => {
      const r = await placeOrder({
        customer_name: String(fd.get('name') ?? ''),
        phone: String(fd.get('phone') ?? ''),
        area: String(fd.get('area') ?? ''),
        address: String(fd.get('address') ?? ''),
        notes: String(fd.get('notes') ?? ''),
        items: cart.lines.map((l) => ({ product_id: l.product_id, color: l.color, size: l.size, qty: l.qty })),
      });
      if (r.ok) { cart.clear(); router.push(`/order/${r.id}`); }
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
              <div className="muted" style={{ fontSize: 13 }}>{[l.color, l.size].filter(Boolean).join(' · ')}</div>
              <div className="price">{formatEGP(l.price)}</div>
            </div>
            <div className="qty">
              <button type="button" aria-label="زيادة" onClick={() => cart.setQty(l.key, l.qty + 1)}>+</button>
              <span>{l.qty}</span>
              <button type="button" aria-label="تقليل" onClick={() => cart.setQty(l.key, l.qty - 1)}>−</button>
            </div>
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 0', fontSize: 18, fontWeight: 700 }}>
          <span>الإجمالي</span><span style={{ color: '#0b3a5b' }}>{formatEGP(cart.total)}</span>
        </div>
        <div className="muted" style={{ fontSize: 13 }}>السعر شامل التوصيل — بدون أي رسوم إضافية.</div>
      </section>

      <form action={submit} className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14, alignSelf: 'start' }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>بيانات التوصيل</h2>
        <div className="field"><label htmlFor="name">الاسم</label><input id="name" name="name" className="input" required autoComplete="name" /></div>
        <div className="field"><label htmlFor="phone">رقم الموبايل</label><input id="phone" name="phone" className="input" required inputMode="tel" dir="ltr" placeholder="01xxxxxxxxx" autoComplete="tel" /></div>
        <div className="field">
          <label htmlFor="area">المنطقة</label>
          <select id="area" name="area" className="input" required defaultValue="">
            <option value="" disabled>اختر المنطقة</option>
            {areas.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="address">العنوان بالتفصيل</label><textarea id="address" name="address" className="input" rows={2} required /></div>
        <div className="field"><label htmlFor="notes">ملاحظات (اختياري)</label><input id="notes" name="notes" className="input" /></div>
        <div className="info-box" style={{ background: '#e6f0f8', border: 0 }}>
          <div>الدفع نقدًا عند الاستلام. سنتواصل معك على واتساب لتأكيد الطلب قبل تجهيزه.</div>
        </div>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="btn" disabled={pending} style={{ minHeight: 52 }}>{pending ? 'جاري إرسال الطلب...' : `تأكيد الطلب — ${formatEGP(cart.total)}`}</button>
      </form>
    </div>
  );
}
