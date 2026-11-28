import { revalidatePath } from 'next/cache';
import { getAreas, getShippingZones, updateZoneFee } from '@/lib/data';
import { requireAdmin } from '@/lib/admin';
import { FREE_SHIPPING_MIN } from '@/lib/policy';

export const dynamic = 'force-dynamic';

async function saveFees(fd: FormData) {
  'use server';
  await requireAdmin();
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith('z_')) continue;
    const n = parseFloat(String(v));
    if (!isNaN(n)) await updateZoneFee(k.slice(2), n);
  }
  revalidatePath('/', 'layout');
}

export default async function ShippingPage() {
  const [zones, areas] = await Promise.all([getShippingZones(), getAreas()]);
  return (
    <>
      <h1 className="kufi">أسعار التوصيل</h1>
      <form action={saveFees} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          السعر الذي يدفعه العميل ويظهر له في السلة حسب محافظته. الشحن مجاني تلقائياً للطلبات فوق {FREE_SHIPPING_MIN.toLocaleString('en-US')} ج.م (وتتحمله أنت).
        </p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>المنطقة</th><th>المحافظات</th><th>سعر التوصيل (ج.م)</th></tr></thead>
            <tbody>
              {zones.map((z) => (
                <tr key={z.slug}>
                  <td><b>{z.name_ar}</b></td>
                  <td className="muted" style={{ fontSize: 13 }}>{z.slug === 'courier' ? areas.join('، ') : z.governorates.join('، ')}</td>
                  <td>
                    <input name={`z_${z.slug}`} type="number" min="0" step="1" className="input" dir="ltr"
                      style={{ width: 110, minHeight: 40 }} defaultValue={z.fee} aria-label={`سعر ${z.name_ar}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="btn" style={{ alignSelf: 'flex-start' }}>حفظ الأسعار</button>
      </form>
    </>
  );
}
