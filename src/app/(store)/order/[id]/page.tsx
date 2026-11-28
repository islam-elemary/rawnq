import Link from 'next/link';
import type { Metadata } from 'next';
import { Icon } from '@/components/ui';
import { orderToken } from '@/lib/auth';
import { siteUrl } from '@/lib/site';

export const metadata: Metadata = { title: 'تم استلام طلبك', robots: { index: false } };

export default async function OrderDone({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pay?: string; dep?: string }> }) {
  const { id } = await params;
  const { pay, dep } = await searchParams;
  const instapay = process.env.NEXT_PUBLIC_INSTAPAY;
  const amount = Number(dep) > 0 ? `${Math.round(Number(dep)).toLocaleString('en-US')} ج.م` : 'المبلغ المطلوب';
  const wa = process.env.NEXT_PUBLIC_WHATSAPP;
  const track = Number(id) > 0 ? `/track/${id}?t=${await orderToken(Number(id))}` : null;
  return (
    <div style={{ padding: '48px 0', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
      <div style={{ width: 72, height: 72, borderRadius: 36, background: '#e6f0f8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={36} color="#1e6fa8" stroke={2.4} />
      </div>
      <h1 className="kufi" style={{ margin: 0, color: '#0b3a5b' }}>تم استلام طلبك</h1>
      <div>رقم الطلب: <b dir="ltr">#{id}</b></div>
      <p className="muted" style={{ maxWidth: 420, margin: 0 }}>
        {pay === 'cod'
          ? `لتأكيد الطلب حوّل المقدّم (${amount}) عبر InstaPay${instapay ? ` إلى ${instapay}` : ''}، والباقي يُدفع عند الاستلام.`
          : `لتأكيد الطلب حوّل ${amount} عبر InstaPay${instapay ? ` إلى ${instapay}` : ''}.`}
        {' '}ثم أرسل صورة التحويل على واتساب مع رقم الطلب. المبلغ يشمل تكلفة التوصيل.
      </p>
      {track && (
        <p style={{ margin: 0, fontSize: 14 }}>
          تابع حالة طلبك في أي وقت من <Link href={track} style={{ color: '#1e6fa8', fontWeight: 700 }}>صفحة تتبع الطلب</Link> — احفظ الرابط، وبعد الاستلام قيّم مشترياتك واحصل على كوبون خصم 20 ج.م 🎁
        </p>
      )}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        {track && <Link href={track} className="btn btn-outline">تتبع طلبك</Link>}
        <Link href="/" className="btn">متابعة التسوق</Link>
        {wa && <a className="btn btn-outline" href={`https://wa.me/${wa}?text=${encodeURIComponent(`طلب رقم ${id} — مرفق صورة التحويل${track ? `\nرابط الطلب: ${siteUrl()}${track}` : ''}`)}`} target="_blank" rel="noreferrer">أرسل التحويل على واتساب</a>}
      </div>
    </div>
  );
}
