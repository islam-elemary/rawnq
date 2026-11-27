import { revalidatePath } from 'next/cache';
import { getCategories, getSettings, updateMargin, updateSettings } from '@/lib/data';
import { requireAdmin } from '@/lib/admin';
import { priceProduct, formatEGP } from '@/lib/pricing';
import type { Settings } from '@/lib/types';

export const dynamic = 'force-dynamic';

const FIELDS: { key: keyof Settings; label: string; pct?: boolean; hint: string }[] = [
  { key: 'exchange_rate', label: 'سعر الصرف (جنيه لكل وحدة من عملة المورد)', hint: 'حدّثه بالسعر الرسمي الحالي' },
  { key: 'fx_buffer', label: 'هامش أمان سعر الصرف', pct: true, hint: 'لحماية الربح من تقلب الجنيه' },
  { key: 'intl_shipping_per_item', label: 'الشحن الدولي لكل قطعة (جنيه)', hint: 'من فواتير SHEIN الفعلية' },
  { key: 'customs_pct', label: 'الجمارك والضرائب', pct: true, hint: 'نسبة من تكلفة المنتج' },
  { key: 'packaging_per_item', label: 'التغليف باسم رونق لكل قطعة (جنيه)', hint: '' },
  { key: 'local_delivery_per_item', label: 'تكلفة المندوب لكل قطعة (جنيه)', hint: 'تكلفة المندوب الشهرية ÷ عدد القطع المتوقع' },
  { key: 'returns_reserve_pct', label: 'احتياطي الرفض والمرتجعات', pct: true, hint: '' },
  { key: 'min_sale_price', label: 'أقل سعر بيع مسموح (جنيه)', hint: 'المنتجات الأرخص لا تظهر في المتجر' },
  { key: 'price_alert_pct', label: 'تنبيه ارتفاع سعر الشراء', pct: true, hint: '' },
];

async function saveSettings(fd: FormData) {
  'use server';
  await requireAdmin();
  const patch: Partial<Settings> = {};
  for (const f of FIELDS) {
    const v = parseFloat(String(fd.get(f.key) ?? ''));
    if (!isNaN(v) && v >= 0) (patch as any)[f.key] = f.pct ? v / 100 : v;
  }
  await updateSettings(patch);
  revalidatePath('/', 'layout');
}

async function saveMargins(fd: FormData) {
  'use server';
  await requireAdmin();
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith('m_')) continue;
    const n = parseFloat(String(v));
    if (!isNaN(n)) await updateMargin(k.slice(2), n / 100);
  }
  revalidatePath('/', 'layout');
}

export default async function PricingPage() {
  const [s, cats] = await Promise.all([getSettings(), getCategories()]);
  const sample = priceProduct(10, cats.find((c) => c.slug === 'default')?.margin ?? 0.2, s);

  return (
    <>
      <h1 className="kufi">التسعير والهوامش</h1>
      <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', alignItems: 'start' }}>
        <form action={saveSettings} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>مكونات التكلفة</h2>
          {FIELDS.map((f) => (
            <div key={f.key} className="field">
              <label htmlFor={f.key}>{f.label}{f.pct ? ' (%)' : ''}</label>
              <input id={f.key} name={f.key} className="input" type="number" step="any" min="0" dir="ltr"
                defaultValue={f.pct ? +(s[f.key] * 100).toFixed(2) : s[f.key]} />
              {f.hint && <span className="muted" style={{ fontSize: 12 }}>{f.hint}</span>}
            </div>
          ))}
          <button className="btn">حفظ الإعدادات</button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <form action={saveMargins} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2>هامش الربح حسب القسم (على سعر البيع)</h2>
            {cats.map((c) => (
              <div key={c.slug} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <label htmlFor={`m_${c.slug}`}>{c.name_ar}</label>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input id={`m_${c.slug}`} name={`m_${c.slug}`} type="number" min="0" max="89" step="0.5" className="input" dir="ltr"
                    style={{ width: 90, minHeight: 40 }} defaultValue={+(c.margin * 100).toFixed(1)} />%
                </span>
              </div>
            ))}
            <button className="btn">حفظ الهوامش</button>
          </form>

          <section className="panel">
            <h2>مثال حي بالإعدادات الحالية</h2>
            <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>منتج سعره 10 بعملة المورد، بالهامش الافتراضي:</div>
            <table>
              <tbody>
                <tr><td>التكلفة بالجنيه (بعد هامش أمان الصرف)</td><td>{formatEGP(sample.costEgp)}</td></tr>
                <tr><td>التكلفة الكلية (شحن، جمارك، تغليف، مندوب، احتياطي)</td><td>{formatEGP(sample.totalCost)}</td></tr>
                <tr><td><b>سعر البيع بعد التقريب</b></td><td><b>{formatEGP(sample.price)}</b></td></tr>
                <tr><td>الربح للقطعة</td><td style={{ color: '#1e6fa8' }}>{formatEGP(sample.profit)} ({Math.round(sample.marginOnSale * 100)}%)</td></tr>
              </tbody>
            </table>
          </section>
        </div>
      </div>
    </>
  );
}
