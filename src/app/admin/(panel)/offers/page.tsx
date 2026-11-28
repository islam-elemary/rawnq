import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { deleteCoupon, getCategories, listCoupons, saveCoupon, setCouponActive, updateCategoryDiscount, activeDiscount } from '@/lib/data';
import { requireAdmin } from '@/lib/admin';

export const dynamic = 'force-dynamic';

const toIso = (d: string) => (d ? new Date(`${d}T23:59:59+02:00`).toISOString() : null);
const back = (m: string) => redirect(`/admin/offers?m=${encodeURIComponent(m)}`);
const friendly = (e: any) =>
  /column|relation|does not exist/i.test(e?.message ?? '') ? 'شغّل ملف supabase/migration-005-offers.sql في Supabase أولاً' : e?.message ?? 'خطأ';

async function saveCategoryDiscounts(fd: FormData) {
  'use server';
  await requireAdmin();
  try {
    for (const c of await getCategories()) {
      const pct = Math.min(90, Math.max(0, parseFloat(String(fd.get(`d_${c.slug}`) ?? '0')) || 0));
      await updateCategoryDiscount(c.slug, pct / 100, toIso(String(fd.get(`u_${c.slug}`) ?? '')));
    }
  } catch (e) { back(`خطأ: ${friendly(e)}`); }
  revalidatePath('/', 'layout');
  back('تم حفظ خصومات الأقسام');
}

async function addCoupon(fd: FormData) {
  'use server';
  await requireAdmin();
  try {
    await saveCoupon({
      code: String(fd.get('code') ?? ''),
      kind: fd.get('kind') === 'fixed' ? 'fixed' : 'percent',
      value: parseFloat(String(fd.get('value') ?? '0')) || 0,
      min_order: parseFloat(String(fd.get('min_order') ?? '0')) || 0,
      expires_at: toIso(String(fd.get('expires') ?? '')),
      max_uses: String(fd.get('max_uses') ?? '') ? parseInt(String(fd.get('max_uses'))) : null,
      active: true,
    });
  } catch (e) { back(`خطأ: ${friendly(e)}`); }
  revalidatePath('/admin/offers');
  back('تم حفظ الكوبون');
}

async function couponAction(fd: FormData) {
  'use server';
  await requireAdmin();
  const code = String(fd.get('code'));
  const op = String(fd.get('op'));
  try {
    if (op === 'delete') await deleteCoupon(code);
    else await setCouponActive(code, op === 'on');
  } catch (e) { back(`خطأ: ${friendly(e)}`); }
  revalidatePath('/admin/offers');
}

export default async function OffersPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const [cats, coupons] = await Promise.all([getCategories(), listCoupons()]);
  return (
    <>
      <h1 className="kufi">العروض والتخفيضات</h1>
      {m && <div className={m.startsWith('خطأ') ? 'error' : 'demo-banner'} role="status">{m}</div>}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        عروض خاصة بمتجرك مستقلة عن المورد. يظهر للعميل السعر قبل الخصم مشطوبًا وعلامة الخصم. خصم المنتج (من صفحة المنتجات) له الأولوية على خصم القسم.
        انتبه: الخصم يُطرح من هامش ربحك — راجع عمود صافي الربح في صفحة المنتجات.
      </p>

      <form action={saveCategoryDiscounts} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>خصم على قسم كامل</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>القسم</th><th>هامش الربح</th><th>الخصم (%)</th><th>ينتهي في (اختياري)</th><th>الحالة</th></tr></thead>
            <tbody>
              {cats.map((c) => {
                const on = activeDiscount(c.discount_pct, c.discount_until);
                return (
                  <tr key={c.slug}>
                    <td><b>{c.name_ar}</b></td>
                    <td>{Math.round(c.margin * 100)}%</td>
                    <td><input name={`d_${c.slug}`} type="number" min="0" max="90" className="input" dir="ltr" style={{ width: 80, minHeight: 38 }} defaultValue={c.discount_pct ? Math.round(c.discount_pct * 100) : ''} placeholder="0" /></td>
                    <td><input name={`u_${c.slug}`} type="date" className="input" style={{ width: 160, minHeight: 38 }} defaultValue={c.discount_until ? c.discount_until.slice(0, 10) : ''} /></td>
                    <td>{on ? <span className="status st-at_hub">فعّال</span> : c.discount_pct ? <span className="status st-delivered">منتهي</span> : <span className="muted">—</span>}
                      {on >= c.margin && <div style={{ color: '#8c2f17', fontSize: 12 }}>الخصم ≥ الهامش: بيع بخسارة</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button className="btn" style={{ alignSelf: 'flex-start' }}>حفظ خصومات الأقسام</button>
      </form>

      <form action={addCoupon} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>كوبون خصم جديد</h2>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
          <div className="field"><label htmlFor="code">الكود</label><input id="code" name="code" className="input" dir="ltr" required placeholder="RAWNQ10" style={{ textTransform: 'uppercase' }} /></div>
          <div className="field"><label htmlFor="kind">النوع</label>
            <select id="kind" name="kind" className="input"><option value="percent">نسبة %</option><option value="fixed">مبلغ ثابت (ج.م)</option></select>
          </div>
          <div className="field"><label htmlFor="value">القيمة</label><input id="value" name="value" type="number" min="1" step="any" className="input" dir="ltr" required placeholder="10" /></div>
          <div className="field"><label htmlFor="min_order">أقل قيمة طلب (ج.م)</label><input id="min_order" name="min_order" type="number" min="0" className="input" dir="ltr" placeholder="0" /></div>
          <div className="field"><label htmlFor="expires">ينتهي في (اختياري)</label><input id="expires" name="expires" type="date" className="input" /></div>
          <div className="field"><label htmlFor="max_uses">أقصى عدد استخدامات (اختياري)</label><input id="max_uses" name="max_uses" type="number" min="1" className="input" dir="ltr" /></div>
        </div>
        <button className="btn" style={{ alignSelf: 'flex-start' }}>إضافة الكوبون</button>
      </form>

      <section className="panel">
        <h2>الكوبونات ({coupons.length})</h2>
        {coupons.length === 0 ? <p className="muted">لا توجد كوبونات بعد.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>الكود</th><th>الخصم</th><th>أقل طلب</th><th>الصلاحية</th><th>الاستخدام</th><th>الحالة</th><th></th></tr></thead>
              <tbody>
                {coupons.map((c) => {
                  const expired = c.expires_at && new Date(c.expires_at).getTime() < Date.now();
                  return (
                    <tr key={c.code}>
                      <td dir="ltr"><b>{c.code}</b></td>
                      <td>{c.kind === 'percent' ? `${c.value}%` : `${Math.round(c.value)} ج.م`}</td>
                      <td>{c.min_order ? `${Math.round(c.min_order)} ج.م` : '—'}</td>
                      <td>{c.expires_at ? new Date(c.expires_at).toLocaleDateString('ar-EG') : 'مفتوح'}</td>
                      <td>{c.uses}{c.max_uses ? ` / ${c.max_uses}` : ''}</td>
                      <td>{!c.active ? <span className="status st-delivered">موقوف</span> : expired ? <span className="status st-refused">منتهي</span> : <span className="status st-at_hub">فعّال</span>}</td>
                      <td>
                        <div className="row-form">
                          <form action={couponAction}><input type="hidden" name="code" value={c.code} /><input type="hidden" name="op" value={c.active ? 'off' : 'on'} />
                            <button className="btn btn-outline btn-sm">{c.active ? 'إيقاف' : 'تفعيل'}</button></form>
                          <form action={couponAction}><input type="hidden" name="code" value={c.code} /><input type="hidden" name="op" value="delete" />
                            <button className="btn btn-outline btn-sm" style={{ color: '#8c2f17' }}>حذف</button></form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
