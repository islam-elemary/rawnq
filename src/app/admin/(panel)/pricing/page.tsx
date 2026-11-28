import { revalidatePath } from 'next/cache';
import { getCategories, getSettings, updateMargin, updateSettings } from '@/lib/data';
import { requireAdmin } from '@/lib/admin';
import { priceProduct, formatEGP } from '@/lib/pricing';
import type { Settings } from '@/lib/types';
import { redirect } from 'next/navigation';
import { refreshExchangeRate } from '@/lib/fx';

export const dynamic = 'force-dynamic';

type NumKey = 'exchange_rate' | 'fx_buffer' | 'intl_shipping_per_item' | 'customs_pct' | 'packaging_per_item' | 'local_delivery_per_item' | 'returns_reserve_pct' | 'min_sale_price' | 'price_alert_pct';
const FIELDS: { key: NumKey; label: string; pct?: boolean; hint: string }[] = [
  { key: 'exchange_rate', label: 'سعر الصرف (جنيه لكل دولار)', hint: 'يتحدث تلقائيًا يوميًا من البنك الأهلي إن كان التحديث التلقائي مفعّلًا' },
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

async function fxNow() {
  'use server';
  await requireAdmin();
  let m: string;
  try {
    const r: any = await refreshExchangeRate({ manual: true });
    m = `تم تحديث سعر الصرف من ${r.old} إلى ${r.rate} ج.م — المصدر: ${r.source}`;
  } catch (e: any) {
    m = `خطأ: ${e?.message ?? 'تعذر التحديث'}`;
  }
  revalidatePath('/', 'layout');
  redirect(`/admin/pricing?m=${encodeURIComponent(m)}`);
}

async function fxToggle(fd: FormData) {
  'use server';
  await requireAdmin();
  try { await updateSettings({ fx_auto: fd.get('on') === '1' }); } catch {
    redirect(`/admin/pricing?m=${encodeURIComponent('خطأ: شغّل ملف supabase/migration-008-fx.sql في Supabase أولاً')}`);
  }
  revalidatePath('/admin/pricing');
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

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const [s, cats] = await Promise.all([getSettings(), getCategories()]);
  const auto = s.fx_auto !== false;
  const sample = priceProduct(10, cats.find((c) => c.slug === 'default')?.margin ?? 0.2, s);

  return (
    <>
      <h1 className="kufi">التسعير والهوامش</h1>
      {m && <div className={m.startsWith('خطأ') ? 'error' : 'demo-banner'} role="status">{m}</div>}
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>سعر الصرف — البنك الأهلي المصري</h2>
          <span className={`status ${auto ? 'st-at_hub' : 'st-delivered'}`}>{auto ? 'تحديث تلقائي يوميًا 10:17 ص' : 'التحديث التلقائي متوقف'}</span>
        </div>
        <div className="kpis">
          <div className="kpi dark"><span>السعر المستخدم في التسعير</span><span className="v">{s.exchange_rate} ج.م</span><span style={{ fontSize: 12 }}>+ هامش أمان {Math.round(s.fx_buffer * 100)}% = {(s.exchange_rate * (1 + s.fx_buffer)).toFixed(2)} ج.م</span></div>
          <div className="kpi"><span className="muted">آخر سعر من المصدر</span><span className="v" style={{ fontSize: 22 }}>{s.fx_sell ? `بيع ${s.fx_sell}` : '—'}</span><span className="muted" style={{ fontSize: 12 }}>{s.fx_buy ? `شراء ${s.fx_buy}` : ''}</span></div>
          <div className="kpi"><span className="muted">آخر تحديث</span><span className="v" style={{ fontSize: 18 }}>{s.fx_updated_at ? new Date(s.fx_updated_at).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }) : 'لم يتم بعد'}</span><span className="muted" style={{ fontSize: 12 }}>{s.fx_source ?? ''}</span></div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <form action={fxNow}><button className="btn">تحديث الآن من البنك الأهلي</button></form>
          <form action={fxToggle}><input type="hidden" name="on" value={auto ? '0' : '1'} /><button className="btn btn-outline">{auto ? 'إيقاف التحديث التلقائي' : 'تفعيل التحديث التلقائي'}</button></form>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          نستخدم سعر <b>البيع</b> للدولار لأنه ما تدفعه فعليًا عند الشراء. كل أسعار المتجر تتغير فورًا مع السعر الجديد. حماية: التحديث التلقائي يرفض أي قفزة أكبر من 15% ويتركها لمراجعتك.
        </p>
      </section>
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
