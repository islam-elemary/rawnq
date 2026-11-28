import { isSizeValue, sanitizeVariants } from '@/lib/variants';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { applySync, deleteProducts, getCategories, getProduct, getSettings, listAllProducts, updateProduct, upsertSupplierProducts } from '@/lib/data';
import { ConfirmDelete, SelectAll } from './BulkControls';
import { syncBatch } from '@/lib/sync';
import { priceProduct } from '@/lib/pricing';
import type { SupplierProduct } from '@/lib/suppliers/types';
import { requireAdmin } from '@/lib/admin';
import { formatEGP } from '@/lib/pricing';
import { getSupplier, suppliers } from '@/lib/suppliers';
import { ProductImage } from '@/components/ui';
import * as T from '@/lib/translate';
const { hasArabic, needsTranslation, translateItems, translationEnabled } = T;

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function importProducts(fd: FormData) {
  'use server';
  await requireAdmin();
  const supplier = getSupplier(String(fd.get('supplier') || 'shein'));
  const str = (k: string) => String(fd.get(k) ?? '').trim();
  const numOr = (k: string) => (str(k) === '' ? undefined : Number(str(k)));
  const url = str('url') || undefined;
  const keyword = str('keyword') || undefined;
  const category = str('category') || 'default';
  const max = Math.min(200, Math.max(1, Number(fd.get('max')) || 20));
  const sort = (str('sort') || 'recommended') as 'recommended' | 'price_asc' | 'price_desc';
  const minPrice = numOr('minPrice');
  const maxPrice = numOr('maxPrice');
  const minRating = numOr('minRating');
  const minReviews = numOr('minReviews');
  const minDiscount = numOr('minDiscount');
  const exclude = str('exclude').split(/[,،]/).map((w) => w.trim().toLowerCase()).filter(Boolean);
  const sizes = str('sizes').split(/[,،\s]+/).map((w) => w.trim().toUpperCase()).filter(Boolean);
  const onlyNew = fd.get('onlyNew') === 'on';

  let msg: string;
  try {
    if (!url) throw new Error(`الصق رابط قسم من ${supplier.name}`);
    const [settings, cats, existing] = await Promise.all([getSettings(), getCategories(), onlyNew ? listAllProducts() : Promise.resolve([])]);
    const margin = (cats.find((c) => c.slug === category) ?? cats.find((c) => c.slug === 'default'))?.margin ?? 0.2;
    const have = new Set(existing.map((p) => p.supplier_product_id));
    const spuCount = new Map<string, number>();
    for (const p of existing) if (p.spu) spuCount.set(p.spu, (spuCount.get(p.spu) ?? 0) + 1);
    const salePrice = (p: SupplierProduct) => priceProduct(p.cost, margin, settings, p.currency).price;

    const accept = (p: SupplierProduct) => {
      if (onlyNew && have.has(p.supplier_product_id)) return false;
      const price = salePrice(p);
      if (price < settings.min_sale_price) return false;
      if (minPrice != null && price < minPrice) return false;
      if (maxPrice != null && price > maxPrice) return false;
      if (minRating != null && (p.meta?.rating ?? 0) < minRating) return false;
      if (minReviews != null && (p.meta?.reviews ?? 0) < minReviews) return false;
      if (minDiscount != null && (p.meta?.discount ?? 0) < minDiscount) return false;
      const t = p.title_src.toLowerCase();
      if (exclude.some((w) => t.includes(w))) return false;
      return p.in_stock;
    };
    const acceptDetailed = (p: SupplierProduct) =>
      p.in_stock && (!sizes.length || p.sizes.some((sz) => sizes.includes(sz.toUpperCase())));

    const r = await supplier.importFrom({ url, keyword, max, sort, accept, acceptDetailed, maxColors: 3, existingColors: (spu) => (onlyNew ? spuCount.get(spu) ?? 0 : 0) });
    if (!r.items.length) {
      throw new Error(r.notes?.length ? `لم يُستورد شيء: ${r.notes.slice(0, 5).join(' — ')}` : `فحصت ${r.scanned} منتج ولم يطابق الفلاتر أي منتج. وسّع نطاق السعر أو خفف الشروط`);
    }
    // فحص المتغيرات قبل الحفظ: ألوان مكتوبة كمقاسات، روابط في المقاسات...
    let fixedCount = 0;
    const items = r.items.map((it) => { const s = sanitizeVariants(it); if (s.fixed) fixedCount++; return s.product; });
    const tr = await translateItems(items.map((i) => ({ title: i.title_src, colors: i.colors.map((c) => c.name) })));
    items.forEach((it, i) => {
      it.colors = it.colors.map((c, j) => ({ ...c, name: tr[i].colors[j] ?? c.name }));
      // كل لون منتج مستقل: نضيف اسم اللون للعنوان ليتميز في المتجر
      const color = it.colors[0]?.name;
      it.title_ar = color && !tr[i].title.includes(color) ? `${tr[i].title} — ${color}` : tr[i].title;
    });
    // منتجات TEMU التي لم تُقرأ مقاساتها تُستورد مخفية حتى تراجعها (حتى لا يطلبها العميل بدون مقاس)
    if (supplier.id === 'temu') for (const it of items) if (!it.sizes.length && category !== 'accessories' && category !== 'bags') it.active = false;
    const n = await upsertSupplierProducts(items, category);
    msg = `فحصت ${r.scanned} منتج، طابق الفلاتر ${r.matched}، وتم استيراد ${n}${!translationEnabled() ? ' (بدون ترجمة: أضف ANTHROPIC_API_KEY)' : T.lastTranslateError ? ` — تعذرت الترجمة: ${T.lastTranslateError}` : ' مع الترجمة للعربية'}`;
    if (fixedCount) msg += ` — تم تصحيح ${fixedCount} منتج تلقائيًا (ألوان كانت مكتوبة في خانة المقاس)`;
    if (r.notes?.length) msg += ` — لم يُستورد: ${r.notes.slice(0, 5).join(' — ')}`;
    const hidden = items.filter((i) => i.active === false).length;
    if (hidden) msg += ` — تنبيه: ${hidden} منتج من TEMU لم تُقرأ مقاساته فاستُورد «مخفيًا». افتح «فحص منتج TEMU» بأحد روابطه وأرسل صورة البيانات الخام، أو أضف المقاسات وفعّله يدويًا`;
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
    msg = T.lastTranslateError ? `خطأ في الترجمة: ${T.lastTranslateError}` : `تمت ترجمة ${todo.length} منتج`;
  } catch (e: any) {
    msg = `خطأ: ${e?.message ?? 'غير معروف'}`;
  }
  revalidatePath('/', 'layout');
  redirect(`/admin/products?m=${encodeURIComponent(msg)}`);
}

async function syncNow() {
  'use server';
  await requireAdmin();
  let msg: string;
  try {
    const r = await syncBatch(Number(process.env.SYNC_BATCH) || 20);
    msg = `تم فحص ${r.checked} منتج من المورد: تغيّر سعر ${r.priceChanged}، نفد ${r.outOfStock}، عاد للتوفر ${r.backInStock}${r.missing ? `، تعذر فحص ${r.missing}` : ''}`;
  } catch (e: any) {
    msg = `خطأ: ${e?.message ?? 'غير معروف'}`;
  }
  revalidatePath('/', 'layout');
  redirect(`/admin/products?m=${encodeURIComponent(msg)}`);
}

async function removeProducts(fd: FormData) {
  'use server';
  await requireAdmin();
  const one = String(fd.get('one') ?? '');
  const ids = one ? [one] : fd.getAll('ids').map(String).filter(Boolean);
  let msg: string;
  try {
    const n = await deleteProducts(ids);
    msg = `تم حذف ${n} منتج`;
  } catch (e: any) {
    msg = /foreign key/i.test(e?.message ?? '')
      ? 'خطأ: منتج مرتبط بطلبات سابقة — شغّل ملف supabase/migration-002-spu-delete.sql في Supabase مرة واحدة ثم أعد المحاولة'
      : `خطأ: ${e?.message ?? 'غير معروف'}`;
  }
  revalidatePath('/', 'layout');
  redirect(`/admin/products?m=${encodeURIComponent(msg)}`);
}

async function saveProduct(fd: FormData) {
  'use server';
  await requireAdmin();
  const id = String(fd.get('id'));
  const pct = Math.min(90, Math.max(0, parseFloat(String(fd.get('discount') ?? '0')) || 0));
  const until = String(fd.get('until') ?? '').trim();
  try {
  await updateProduct(id, {
    title_ar: String(fd.get('title_ar') ?? '').trim() || undefined,
    category: String(fd.get('category') ?? '') || undefined,
    active: fd.get('active') === 'on',
    ...(fd.has('cost_override') ? { cost_override: parseFloat(String(fd.get('cost_override'))) > 0 ? parseFloat(String(fd.get('cost_override'))) : null } : {}),
    ...(fd.has('sizes') ? { sizes: String(fd.get('sizes')).split(/[,،]+/).map((x) => x.trim()).filter(Boolean).slice(0, 30) } : {}),
    ...(fd.has('discount') ? { discount_pct: pct / 100, discount_until: until ? new Date(`${until}T23:59:59+02:00`).toISOString() : null } : {}),
  });
  } catch (e: any) {
    const msg0 = e?.message ?? '';
    const m = /cost_override|list_cost/.test(msg0) ? 'خطأ: شغّل ملف supabase/migration-009-costs.sql في Supabase أولاً لتفعيل «تكلفتي الفعلية»'
      : /column/i.test(msg0) ? 'خطأ: شغّل ملف supabase/migration-005-offers.sql في Supabase أولاً لتفعيل الخصومات' : `خطأ: ${msg0}`;
    redirect(`/admin/products?m=${encodeURIComponent(m)}`);
  }
  revalidatePath('/', 'layout');
}

async function fixVariants() {
  'use server';
  await requireAdmin();
  let n = 0;
  for (const p of await listAllProducts()) {
    const r = sanitizeVariants(p);
    if (!r.fixed) continue;
    await updateProduct(p.id, { colors: r.product.colors, sizes: r.product.sizes, ...(r.product.title_ar !== p.title_ar ? { title_ar: r.product.title_ar } : {}) });
    n++;
  }
  revalidatePath('/', 'layout');
  redirect(`/admin/products?m=${encodeURIComponent(n ? `تم إصلاح ${n} منتج (ألوان في خانة المقاس أو قيم غير صالحة)` : 'لا توجد أخطاء في المقاسات والألوان ✓')}`);
}

async function syncOne(fd: FormData) {
  'use server';
  await requireAdmin();
  const id = String(fd.get('id'));
  let msg: string;
  try {
    const p = await getProduct(id);
    if (!p?.supplier_url) throw new Error('لا يوجد رابط مورد لهذا المنتج');
    const sup = getSupplier(p.supplier);
    const r = (await sup.checkMany?.([p.supplier_url]))?.get(p.supplier_product_id ?? '');
    if (!r) throw new Error('لم يرجع المورد بيانات هذا المنتج — جرّب لاحقًا أو افتح رابطه');
    await applySync(id, { cost: r.cost, currency: r.currency, list_cost: r.list_cost ?? null, in_stock: r.in_stock, ...(r.sizes.filter(isSizeValue).length || !r.in_stock ? { sizes: r.sizes.filter(isSizeValue) } : {}), ...(r.images.length ? { images: r.images } : {}) });
    const changed = Math.abs(r.cost - p.cost) > 0.009;
    msg = `تم تحديث "${p.title_ar}": ${changed ? `السعر تغيّر من ${p.cost} إلى ${r.cost} ${p.currency}` : 'السعر لم يتغير'} — ${r.in_stock ? 'متوفر' : 'غير متوفر'}`;
  } catch (e: any) {
    msg = `خطأ: ${e?.message ?? 'غير معروف'}`;
  }
  revalidatePath('/', 'layout');
  redirect(`/admin/products?m=${encodeURIComponent(msg)}`);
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>استيراد من المورد</h2>
          <a href="/admin/temu-check" className="btn btn-outline btn-sm">فحص منتج TEMU</a>
        </div>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          <div className="field"><label htmlFor="supplier">المورد</label>
            <select id="supplier" name="supplier" className="input">{Object.values(suppliers).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </div>
          <div className="field" style={{ gridColumn: '1 / -1' }}><label htmlFor="url">رابط القسم أو المنتجات من المورد</label>
            <textarea id="url" name="url" className="input" dir="ltr" rows={3} style={{ fontSize: 13 }}
              placeholder={'SHEIN: رابط قسم، أو رابط منتج ‎-p-رقم.html‎ — يمكنك لصق عدة روابط منتجات، كل رابط في سطر\nTEMU: رابط قسم ‎-o3-‎ أو منتج ‎-g-‎'} />
          </div>
          
          <div className="field"><label htmlFor="category">يُضاف إلى قسم</label>
            <select id="category" name="category" className="input">{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name_ar}</option>)}</select>
          </div>
          <div className="field"><label htmlFor="max">عدد المنتجات</label><input id="max" name="max" type="number" min="1" max="200" defaultValue={20} className="input" dir="ltr" /></div>
        </div>
        <details open style={{ background: '#f7f4ec', borderRadius: 12, padding: '12px 14px' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>فلاتر الاستيراد (لاختيار منتجات محددة بدل العشوائية)</summary>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginTop: 12 }}>
            <div className="field"><label htmlFor="minPrice">سعر البيع من (ج.م)</label><input id="minPrice" name="minPrice" type="number" min="0" className="input" dir="ltr" placeholder="مثال 300" /></div>
            <div className="field"><label htmlFor="maxPrice">سعر البيع إلى (ج.م)</label><input id="maxPrice" name="maxPrice" type="number" min="0" className="input" dir="ltr" placeholder="مثال 1500" /></div>
            <div className="field"><label htmlFor="sort">الترتيب عند المورد</label>
              <select id="sort" name="sort" className="input" defaultValue="recommended">
                <option value="recommended">الأكثر ترشيحًا</option>
                <option value="price_asc">السعر: من الأقل للأعلى</option>
                <option value="price_desc">السعر: من الأعلى للأقل</option>
              </select>
            </div>
            <div className="field"><label htmlFor="minRating">أقل تقييم</label>
              <select id="minRating" name="minRating" className="input" defaultValue="">
                <option value="">أي تقييم</option>
                <option value="4">4 نجوم فأكثر</option>
                <option value="4.5">4.5 نجوم فأكثر</option>
                <option value="4.8">4.8 نجوم فأكثر</option>
              </select>
            </div>
            <div className="field"><label htmlFor="minReviews">أقل عدد تقييمات</label><input id="minReviews" name="minReviews" type="number" min="0" className="input" dir="ltr" placeholder="مثال 50" /></div>
            <div className="field"><label htmlFor="minDiscount">أقل خصم عند المورد (%)</label><input id="minDiscount" name="minDiscount" type="number" min="0" max="95" className="input" dir="ltr" placeholder="مثال 20" /></div>
            <div className="field"><label htmlFor="sizes">مقاسات مطلوبة (أي منها)</label><input id="sizes" name="sizes" className="input" dir="ltr" placeholder="M, L, XL" /></div>
            <div className="field"><label htmlFor="keyword">كلمة في اسم المنتج (إنجليزي)</label><input id="keyword" name="keyword" className="input" dir="ltr" placeholder="midi" /></div>
            <div className="field"><label htmlFor="exclude">كلمات مستبعدة (إنجليزي)</label><input id="exclude" name="exclude" className="input" dir="ltr" placeholder="sheer, bikini, lingerie" /></div>
          </div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, fontSize: 14 }}>
            <input type="checkbox" name="onlyNew" defaultChecked /> منتجات جديدة فقط (تخطّي المستورد سابقًا) — كل لون يُستورد كمنتج مستقل بسعره، بحد أقصى 3 ألوان لكل موديل (الأكثر طلبًا)
          </label>
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
            السعر هنا هو سعر البيع النهائي في متجرك بعد كل التكاليف والهامش. الفلاتر تُطبَّق قبل سحب التفاصيل، فلا تدفع إلا للمنتجات المطابقة.
          </div>
        </details>
        {m && <div className={m.startsWith('خطأ') ? 'error' : 'demo-banner'} role="status">{m}</div>}
        <button className="btn" style={{ alignSelf: 'flex-start' }}>ابدأ الاستيراد</button>
        <div className="muted" style={{ fontSize: 12 }}>المنتجات التي يقل سعر بيعها عن الحد الأدنى تُحفظ لكنها لا تظهر في المتجر.</div>
      </form>

      <section className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>كل المنتجات ({products.length})</h2>
          <div className="row-form">
            <form id="bulk-delete" action={removeProducts} />
            <form action={syncNow}>
              <button className="btn btn-sm" title="يفحص أقدم المنتجات تحديثًا (السعر والتوفر والمقاسات)">تحديث من المورد الآن</button>
            </form>
            <ConfirmDelete label="حذف المحدد" />
            <form action={translateExisting}>
              <button className="btn btn-outline btn-sm">ترجمة الأسماء غير المعرّبة ({untranslated})</button>
            </form>
            <form action={fixVariants}>
              <button className="btn btn-outline btn-sm" title="ينقل الألوان المكتوبة في خانة المقاس ويحذف القيم غير الصالحة">فحص وإصلاح المقاسات والألوان</button>
            </form>
          </div>
        </div>
        <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
          متوسط صافي الربح للقطعة: <b style={{ color: '#1e6fa8' }}>{formatEGP(avgProfit)}</b> — الربح محسوب بعد كل التكاليف (الشحن، الجمارك، التغليف، المندوب، الاحتياطي).
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th><SelectAll /></th><th></th><th>المنتج</th><th>الشراء</th><th>التكلفة الكلية</th><th>سعر البيع</th><th>صافي الربح</th><th>الحالة</th><th></th></tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td style={{ width: 28 }}><input type="checkbox" name="ids" value={p.id} form="bulk-delete" aria-label={`تحديد ${p.title_ar}`} /></td>
                  <td style={{ width: 56 }}>
                    <div style={{ width: 48 }}><ProductImage src={p.images[0]} alt="" /></div>
                    <a href={p.supplier_url ?? '#'} target="_blank" rel="noreferrer" style={{ fontSize: 11, fontWeight: 700, color: p.supplier === 'temu' ? '#c2560c' : '#0b3a5b' }}>{suppliers[p.supplier]?.name ?? p.supplier}</a>
                  </td>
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
                      <input name="sizes" className="input" dir="ltr" style={{ minHeight: 34, fontSize: 13, padding: '4px 8px', borderColor: p.sizes.length ? undefined : '#c2560c' }}
                        defaultValue={p.sizes.join(', ')} placeholder="المقاسات: S, M, L أو 40, 41, 42" aria-label="المقاسات المتاحة" title="المقاسات المتاحة — افصل بينها بفاصلة" />
                      <div className="row-form" style={{ fontSize: 13 }}>
                        <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>خصم
                          <input name="discount" type="number" min="0" max="90" step="1" className="input" dir="ltr" style={{ width: 70, minHeight: 34, padding: '4px 8px' }}
                            defaultValue={p.discount_pct ? Math.round(p.discount_pct * 100) : ''} placeholder="0" />%
                        </label>
                        <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>حتى
                          <input name="until" type="date" className="input" style={{ width: 150, minHeight: 34, padding: '4px 8px' }}
                            defaultValue={p.discount_until ? p.discount_until.slice(0, 10) : ''} />
                        </label>
                      </div>
                    </form>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>
                    <div dir="ltr" style={{ textAlign: 'right', textDecoration: p.cost_override ? 'line-through' : undefined, opacity: p.cost_override ? 0.5 : 1 }}>{p.cost} {p.currency}</div>
                    {p.list_cost && p.list_cost > p.cost ? <div className="muted" style={{ fontSize: 11 }}>قبل عرض المورد <s dir="ltr">{p.list_cost} {p.currency}</s></div> : null}
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4, fontSize: 11 }}>تكلفتي الفعلية (ج.م)
                      <input form={`f-${p.id}`} name="cost_override" type="number" min="0" step="any" className="input" dir="ltr" style={{ width: 96, minHeight: 30, padding: '2px 6px', fontSize: 12, borderColor: p.cost_override ? '#1e6fa8' : undefined }}
                        defaultValue={p.cost_override ?? ''} placeholder="تلقائي" title="اكتب ما دفعته فعلًا للقطعة بالجنيه (بعد عروض/كوبونات المورد). اتركه فارغًا لاستخدام سعر المورد" />
                    </label>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatEGP(p.unitCost)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <b>{formatEGP(p.price)}</b>
                    {p.compareAt && <div><s className="compare" style={{ marginInlineStart: 0 }}>{formatEGP(p.compareAt)}</s> <span style={{ color: '#c0262d', fontSize: 12 }}>-{Math.round((p.discountPct ?? 0) * 100)}%</span></div>}
                  </td>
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
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <button form={`f-${p.id}`} className="btn btn-outline btn-sm">حفظ</button>
                      <ConfirmDelete label="حذف" value={p.id} small />
                      <form action={syncOne}>
                        <input type="hidden" name="id" value={p.id} />
                        <button className="btn btn-outline btn-sm" style={{ width: '100%' }} title="فحص سعر وتوفر هذا المنتج من المورد (≈ سنت واحد)">تحديث</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
