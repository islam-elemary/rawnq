import Link from 'next/link';
import { POLICY_SUMMARY, sizeGuideFor } from '@/lib/policy';
import type { PricedProduct } from '@/lib/types';

/** أسفل كل منتج: المواصفات العامة + مرجع المقاسات + مختصر سياسة المتجر */
export default function ProductInfo({ p }: { p: PricedProduct }) {
  const guide = sizeGuideFor(p.category);
  const specs: [string, string][] = [
    ['القسم', p.categoryName],
    ['الألوان المتاحة', p.colors.length ? (p.colors.some((c) => c.image) ? `${p.colors.length} ألوان` : p.colors.map((c) => c.name).join('، ')) : '—'],
    ['المقاسات المتاحة', p.sizes.length ? p.sizes.join('، ') : 'مقاس واحد'],
    ['كود المنتج', `RQ-${p.id.slice(0, 8).toUpperCase()}`],
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <details className="card" open style={{ padding: '12px 16px' }}>
        <summary style={{ fontWeight: 700, cursor: 'pointer' }}>المواصفات العامة</summary>
        <table style={{ marginTop: 8 }}>
          <tbody>
            {specs.map(([k, v]) => (
              <tr key={k}><td className="muted" style={{ width: 130 }}>{k}</td><td>{v}</td></tr>
            ))}
          </tbody>
        </table>
      </details>

      <details className="card" id="size-guide" style={{ padding: '12px 16px' }}>
        <summary style={{ fontWeight: 700, cursor: 'pointer' }}>مرجع المقاسات — {guide.title}</summary>
        <div className="table-wrap" style={{ marginTop: 8 }}>
          <table>
            <thead><tr>{guide.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {guide.rows.map((r) => (
                <tr key={r[0]}>{r.map((c, i) => <td key={i} dir={i === 0 ? 'ltr' : undefined}>{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: '8px 0 0' }}>
          القياسات بالسنتيمتر وهي مرجع عام وقد تختلف قليلاً حسب الموديل. إذا كنت بين مقاسين ننصح بالمقاس الأكبر، أو راسلنا على واتساب لمساعدتك.
        </p>
      </details>

      <details className="card" style={{ padding: '12px 16px' }}>
        <summary style={{ fontWeight: 700, cursor: 'pointer' }}>الدفع والتوصيل والاسترجاع</summary>
        <ul style={{ margin: '8px 0 0', paddingInlineStart: 20, lineHeight: 1.9, fontSize: 14 }}>
          {POLICY_SUMMARY.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <Link href="/policy" style={{ color: '#1e6fa8', fontSize: 13 }}>اقرأ السياسة كاملة</Link>
      </details>
    </div>
  );
}
