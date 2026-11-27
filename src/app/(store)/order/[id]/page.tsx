import Link from 'next/link';
import { Icon } from '@/components/ui';

export default async function OrderDone({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const wa = process.env.NEXT_PUBLIC_WHATSAPP;
  return (
    <div style={{ padding: '48px 0', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
      <div style={{ width: 72, height: 72, borderRadius: 36, background: '#e6f0f8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={36} color="#1e6fa8" stroke={2.4} />
      </div>
      <h1 className="kufi" style={{ margin: 0, color: '#0b3a5b' }}>تم استلام طلبك</h1>
      <div>رقم الطلب: <b dir="ltr">#{id}</b></div>
      <p className="muted" style={{ maxWidth: 420, margin: 0 }}>
        سنتواصل معك قريبًا على واتساب لتأكيد الطلب. الدفع نقدًا عند الاستلام.
      </p>
      <div style={{ display: 'flex', gap: 10 }}>
        <Link href="/" className="btn">متابعة التسوق</Link>
        {wa && <a className="btn btn-outline" href={`https://wa.me/${wa}?text=${encodeURIComponent(`استفسار عن الطلب رقم ${id}`)}`} target="_blank" rel="noreferrer">واتساب</a>}
      </div>
    </div>
  );
}
