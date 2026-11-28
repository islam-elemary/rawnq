import Link from 'next/link';
import { temuParse, temuRaw } from '@/lib/suppliers/temu-apify';
import { formatEGP, priceProduct } from '@/lib/pricing';
import { getCategories, getSettings } from '@/lib/data';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** تشخيص سحب TEMU: يعرض ما ترجعه أداة السحب لمنتج واحد وكيف قرأه النظام */
export default async function TemuCheck({ searchParams }: { searchParams: Promise<{ url?: string }> }) {
  const { url } = await searchParams;
  let raw: any = null;
  let err = '';
  if (url) {
    try { raw = await temuRaw(url); if (!raw) err = 'لم ترجع الأداة أي بيانات لهذا الرابط'; } catch (e: any) { err = e?.message ?? 'خطأ'; }
  }
  const parsed = raw ? temuParse(raw) : [];
  const [settings, cats] = await Promise.all([getSettings(), getCategories()]);
  const margin = cats.find((c) => c.slug === 'default')?.margin ?? 0.2;
  const sample = raw
    ? JSON.stringify({ keys: Object.keys(raw), currency: raw.currency, price: raw.price, skus_count: Array.isArray(raw.skus) ? raw.skus.length : raw.skus, skus_sample: Array.isArray(raw.skus) ? raw.skus.slice(0, 3) : raw.skus, specifications: raw.specifications }, null, 2).slice(0, 6000)
    : '';
  return (
    <>
      <h1 className="kufi">فحص سحب منتج من TEMU</h1>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>الصق رابط منتج (‎-g-رقم.html‎) لترى ما يسحبه النظام من ألوان ومقاسات وأسعار قبل الاستيراد. التكلفة: سحب منتج واحد.</p>
      <form className="panel" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <input name="url" defaultValue={url} className="input" dir="ltr" placeholder="https://www.temu.com/...-g-601099512345678.html" style={{ flex: 1, minWidth: 260 }} required />
        <button className="btn">فحص</button>
        <Link href="/admin/products" className="btn btn-outline">رجوع</Link>
      </form>
      {err && <div className="error" role="alert">{err}</div>}
      {raw && (
        <>
          <section className="panel">
            <h2>كيف قرأه النظام ({parsed.length} {parsed.length === 1 ? 'منتج' : 'منتجات — منتج لكل لون'})</h2>
            <div className="table-wrap">
              <table>
                <thead><tr><th>اللون</th><th>المقاسات المتوفرة</th><th>التكلفة $</th><th>سعر البيع المتوقع</th><th>متوفر</th></tr></thead>
                <tbody>
                  {parsed.map((p) => (
                    <tr key={p.supplier_product_id}>
                      <td>{p.colors[0]?.name ?? <span style={{ color: '#8c2f17' }}>لم يُقرأ</span>}</td>
                      <td dir="ltr">{p.sizes.length ? p.sizes.join(' · ') : <span style={{ color: '#8c2f17' }}>لم تُقرأ</span>}</td>
                      <td dir="ltr">{p.cost}</td>
                      <td>{formatEGP(priceProduct(p.cost, margin, settings, p.currency).price)}</td>
                      <td>{p.in_stock ? 'نعم' : 'لا'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel">
            <h2>البيانات الخام (صوّرها وأرسلها للدعم إن لم تُقرأ الألوان أو المقاسات)</h2>
            <pre dir="ltr" style={{ whiteSpace: 'pre-wrap', fontSize: 11, background: '#f4f6f8', padding: 12, borderRadius: 10, maxHeight: 520, overflow: 'auto' }}>{sample}</pre>
          </section>
        </>
      )}
    </>
  );
}
