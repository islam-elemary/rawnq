import type { Metadata } from 'next';
import { POLICY } from '@/lib/policy';

export const metadata: Metadata = {
  title: 'سياسة الدفع والتوصيل والاسترجاع والإلغاء',
  description: 'سياسة متجر رونق: الدفع بإنستاباي أو عند الاستلام، التوصيل لكل محافظات مصر، شحن مجاني للطلبات فوق 1000 ج.م، والاسترجاع خلال 15 يومًا.',
  alternates: { canonical: '/policy' },
};

export default function PolicyPage() {
  const wa = process.env.NEXT_PUBLIC_WHATSAPP;
  return (
    <article style={{ maxWidth: 760, margin: '0 auto', padding: '24px 0', lineHeight: 1.9 }}>
      <h1 className="kufi" style={{ color: '#0b3a5b', fontSize: 26, marginTop: 0 }}>سياسة الدفع والتوصيل والاسترجاع والإلغاء</h1>
      {POLICY.map((s) => (
        <section key={s.title} className="card" style={{ padding: '16px 20px', marginBottom: 14 }}>
          <h2 style={{ fontSize: 18, margin: '0 0 8px', color: '#0b3a5b' }}>{s.title}</h2>
          <ol style={{ margin: 0, paddingInlineStart: 22 }}>
            {s.items.map((t, i) => (i === 0 && t.endsWith(':') ? <p key={i} style={{ margin: '0 0 6px' }}>{t}</p> : <li key={i}>{t}</li>))}
          </ol>
        </section>
      ))}
      {wa && (
        <a className="btn" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">تواصل معنا على واتساب</a>
      )}
    </article>
  );
}
