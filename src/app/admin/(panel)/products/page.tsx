import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCategories, listAllProducts, updateProduct, upsertSupplierProducts } from '@/lib/data';
import { requireAdmin } from '@/lib/admin';
import { formatEGP } from '@/lib/pricing';
import { getSupplier, suppliers } from '@/lib/suppliers';
import { ProductImage } from '@/components/ui';
import { hasArabic, needsTranslation, translateItems, translationEnabled } from '@/lib/translate';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function importProducts(fd: FormData) {
  'use server';
  await requireAdmin();
  const supplier = getSupplier(String(fd.get('supplier') || 'shein'));
  const url = String(fd.get('url') ?? '').trim() || undefined;
  const keyword = String(fd.get('keyword') ?? '').trim() || undefined;
  const category = String(fd.get('category') || 'default');
  const max = Math.min(200, Math.max(1, Number(fd.get('max')) || 20));
  let msg: string;
  try {
    if (!url && !keyword) throw new Error('اكتب رابط قسم أو كلمة بحث');
    const items = await supplier.importFrom({ url, keyword, max });
    const tr = await translateItems(items.map((i) => ({ title: i.title_src, colors: i.colors.map((c) => c.name) })));
    items.forEach((it, i) => {
      it.title_ar = tr[i].title;
      it.colors = it.colors.map((c, j) => ({ ...c, name: tr[i].colors[j] ?? c.name }));
    });
    const n = await upsertSupplierProducts(items, category);
    msg = `تم استيراد/تحديث ${n} منتج${translationEnabled() ? ' مع الترجمة للعربية' : ' (بدون ترجمة: أضف ANTHROPIC_API_KEY)'}`;
  } catch (e: any) {
    msg = `خطأ: ${e?.message ?? 'غير معروف'}`;
  }
  revalidatePath('/', 'layout');
  redirect(`/admin/products?m=${encodeURIComponent(msg)}`);
}

async function translateExisting() {
  'use server';
  await requireAdmin();
  let msg: string;
  try {
    if (!translationEnabled()) throw new Error('أضف ANTHROPIC_API_KEY في Vercel أولًا');
    const todo = (await listAllProducts()).filter((p) => needsTranslation(p.title_ar, p.colors)).slice(0, 100);
    const tr = await translateItems(todo.map((p) => ({ title: p.title_ar, colors: p.colors.map((c) => c.name) })));
    for (let i = 0; i < todo.length; i++) {
      await updateProduct(todo[i].id, {
        // اسم عدّلته يدويًا بالعربية يبقى كما هو — تُترجم الألوان فقط
        title_ar: hasArabic(todo[i].title_ar) ? todo[i].title_ar : tr[i].title,
        colors: todo[i].colors.map((c, j) => ({ ...c, name: tr[i].colors[j] ?? c.name })),
      });
    }
    msg = `تمت ترجمة ${todo.length} منتج`;
  } catch (e: any) {
    msg = `خطأ: ${e?.message ?? 'غير معروف'}`;
  }
  revalidatePath('/', 'layout');
  redirect(`/admin/products?m=${encodeURIComponent(msg)}`);
}

async function saveProduct(fd: FormData) {
  'use server';
  await requireAdmin();
  const id = String(fd.get('id'));
  await updateProduct(id, {
    title_ar: String(fd.get('title_ar') ?? '').trim() || undefined,
    category: String(fd.get('category') ?? '') || undefined,
    active: fd.get('active') === 'on',
  });
  revalidatePath('/', 'layout');
}

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const [products, cats] = await Promise.all([listAllProducts(), getCategories()]);
  const untranslated = products.filter((p) => needsTranslation(p.title_ar, p.colors)).length;
  const live = products.filter((p) => p.active && p.in_stock && p.sellable);
  const avgProfit = live.length ? live.reduce((a, p) => a + (p.price - p.unitCost), 0) / live.length : 0;

  return (
    <>
      <h1 className="kufi">المنتجات والاستيراد</h1>

      <form action={importProducts} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>استيراد من المورد</h2>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          <div className="field"><label htmlFor="supplier">المورد</label>
            <select id="supplier" name="supplier" className="input">{Object.values(suppliers).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </div>
          <div className="field"><label htmlFor="url">رابط قسم من SHEIN</label><input id="url" name="url" className="input" dir="ltr" placeholder="https://..." /></div>
          <div className="field"><label htmlFor="keyword">فلتر على اسم المنتج (اختياري)</label><input id="keyword" name="keyword" className="input" dir="ltr" placeholder="midi (اختياري)" /></div>
          <div className="field"><label htmlFor="category">يُضاف إلى قسم</label>
            <select id="category" name="category" className="input">{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name_ar}</option>)}</select>
          </div>
          <div className="field"><label htmlFor="max">عدد المنتجات</label><input id="max" name="max" type="number" min="1" max="200" defaultValue={20} className="input" dir="ltr" /></div>
        </div>
        {m && <div className={m.startsWith('خطأ') ? 'error' : 'demo-banner'} role="status">{m}</div>}
        <button className="btn" style={{ alignSelf: 'flex-start' }}>ابدأ الاستيراد</button>
        <div className="muted" style={{ fontSize: 12 }}>المنتجات التي يقل سعر بيعها عن الحد الأدنى تُحفظ لكنها لا تظهر في المتجر.</div>
      </form>

      <section className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>كل المنتجات ({products.length})</h2>
          <form action={translateExisting}>
            <button className="btn btn-outline btn-sm">ترجمة الأسماء غير المعرّبة ({untranslated})</button>
          </form>
        </div>
        <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
          متوسط صافي الربح للقطعة: <b style={{ color: '#1e6fa8' }}>{formatEGP(avgProfit)}</b> — الربح محسوب بعد كل التكاليف (الشحن، الجمارك، التغليف، المندوب، الاحتياطي).
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th></th><th>المنتج</th><th>الشراء</th><th>التكلفة الكلية</th><th>سعر البيع</th><th>صافي الربح</th><th>الحالة</th><th></th></tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td style={{ width: 56 }}><div style={{ width: 48 }}><ProductImage src={p.images[0]} alt="" /></div></td>
                  <td style={{ minWidth: 260 }} colSpan={1}>
                    <form action={saveProduct} id={`f-${p.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <input type="hidden" name="id" value={p.id} />
                      <input name="title_ar" className="input" style={{ minHeight: 38, fontSize: 14 }} defaultValue={p.title_ar} aria-label="اسم المنتج" />
                      <div className="row-form">
                        <select name="category" className="input" style={{ minHeight: 36, width: 'auto', fontSize: 13 }} defaultValue={p.category} aria-label="القسم">
                          {cats.map((c) => <option key={c.slug} value={c.slug}>{c.name_ar}</option>)}
                        </select>
                        <label style={{ fontSize: 13, display: 'flex', gap: 4, alignItems: 'center' }}>
                          <input type="checkbox" name="active" defaultChecked={p.active} /> معروض
                        </label>
                      </div>
                    </form>
                  </td>
                  <td dir="ltr" style={{ whiteSpace: 'nowrap' }}>{p.cost} {p.currency}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatEGP(p.unitCost)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}><b>{formatEGP(p.price)}</b></td>
                  <td style={{ whiteSpace: 'nowrap', color: p.price - p.unitCost >= 0 ? '#1e6fa8' : '#8c2f17' }}>
                    <b>{formatEGP(p.price - p.unitCost)}</b>
                    <div style={{ fontSize: 12 }}>{p.price > 0 ? Math.round(((p.price - p.unitCost) / p.price) * 100) : 0}%</div>
                  </td>
                  <td>
                    {!p.in_stock ? <span className="status st-refused">نفد</span>
                      : !p.sellable ? <span className="status st-pending_confirmation">أقل من الحد الأدنى</span>
                      : !p.active ? <span className="status st-delivered">مخفي</span>
                      : <span className="status st-at_hub">في المتجر</span>}
                  </td>
                  <td><button form={`f-${p.id}`} className="btn btn-outline btn-sm">حفظ</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
