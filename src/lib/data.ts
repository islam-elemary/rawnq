import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { priceProduct, isSellable } from './pricing.ts';
import { cache } from 'react';
import type {
  Category, Coupon, Customer, NewOrderInput, Order, OrderStatus, PricedProduct, Product, RatingStat, Review, ReturnRequest, ReturnStatus, Settings,
} from './types.ts';
import { RETURN_REASONS, RETURN_STATUS_LABELS } from './types.ts';
import type { SupplierProduct } from './suppliers/types.ts';
import { RETURN_DAYS, REVIEW_COUPON_DAYS, REVIEW_COUPON_MIN_ORDER, REVIEW_COUPON_VALUE } from './policy.ts';
import { COD_DEPOSIT, DEFAULT_ZONES, GOVERNORATES, PAYMENT_LABELS, codEligibility, freeShipping, shippingQuote, type ShippingZone } from './policy.ts';

/* ------------------------------------------------------------------ */
/* الاتصال: Supabase إن وُجدت الإعدادات، وإلا وضع العرض التجريبي     */
/* ------------------------------------------------------------------ */

export const isDemo = !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY;

let _sb: SupabaseClient | null = null;
function sb(): SupabaseClient {
  if (!_sb) {
    _sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
  }
  return _sb;
}

function check<T>(r: { data: T; error: any }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

/* ------------------------------ وضع العرض التجريبي ------------------------------ */

type Mem = {
  settings: Settings;
  categories: Category[];
  areas: string[];
  products: Product[];
  orders: Order[];
  nextOrderId: number;
};

const g = globalThis as unknown as { __rawnq?: Mem };
function mem(): Mem {
  if (!g.__rawnq) {
    const p = (id: string, title: string, category: string, cost: number, colors: [string, string][], sizes: string[]): Product => ({
      id, supplier: 'shein', supplier_product_id: id, supplier_url: null, title_ar: title, category, cost,
      currency: 'USD', images: [], colors: colors.map(([name, hex]) => ({ name, hex })), sizes, in_stock: true, active: true,
    });
    g.__rawnq = {
      settings: {
        exchange_rate: 50, fx_buffer: 0.04, intl_shipping_per_item: 0, customs_pct: 0,
        packaging_per_item: 0, local_delivery_per_item: 0, returns_reserve_pct: 0.05,
        min_sale_price: 100, price_alert_pct: 0.05,
      },
      categories: [
        { slug: 'women', name_ar: 'ملابس نسائية', margin: 0.3, sort: 1 },
        { slug: 'men', name_ar: 'ملابس رجالية', margin: 0.25, sort: 2 },
        { slug: 'kids', name_ar: 'ملابس أطفال', margin: 0.25, sort: 3 },
        { slug: 'accessories', name_ar: 'إكسسوارات', margin: 0.4, sort: 4 },
        { slug: 'bags', name_ar: 'حقائب', margin: 0.35, sort: 5 },
        { slug: 'sale', name_ar: 'عروض وتصفية', margin: 0.15, sort: 6 },
        { slug: 'default', name_ar: 'افتراضي', margin: 0.2, sort: 99 },
      ],
      areas: ['مركز أشمون', 'مركز منوف', 'شبين الكوم'],
      products: [
        p('demo-1', 'فستان ميدي بأكمام طويلة (منتج تجريبي)', 'women', 9, [['أزرق داكن', '#1d3557'], ['بيج', '#d8c6a3'], ['أسود', '#1b1b1b']], ['S', 'M', 'L', 'XL']),
        p('demo-2', 'قميص رجالي قطن (منتج تجريبي)', 'men', 7, [['أبيض', '#f4f4f4'], ['سماوي', '#8cc8ec']], ['M', 'L', 'XL', 'XXL']),
        p('demo-3', 'شنطة كتف (منتج تجريبي)', 'bags', 6, [['بني', '#7a5233'], ['أسود', '#1b1b1b']], []),
        p('demo-4', 'طقم أطفال شتوي (منتج تجريبي)', 'kids', 6, [['رمادي', '#9aa3ab']], ['2-3Y', '4-5Y', '6-7Y']),
        p('demo-5', 'عقد وأقراط (منتج تجريبي)', 'accessories', 3, [['ذهبي', '#c9a24b']], []),
        p('demo-6', 'بلوزة صيفي — تصفية (منتج تجريبي)', 'sale', 4, [['وردي', '#e7a9b8']], ['S', 'M', 'L']),
        p('demo-7', 'سلسلة صغيرة (أقل من الحد الأدنى — لن تظهر)', 'accessories', 0.5, [], []),
      ],
      orders: [],
      nextOrderId: 1001,
    };
    // منتج تجريبي بسعر مختلف لكل لون
    g.__rawnq.products[0].colors = [
      { name: 'أزرق داكن', hex: '#1d3557', cost: 9, sizes: ['S', 'M', 'L'] },
      { name: 'بيج', hex: '#d8c6a3', cost: 12, sizes: ['M', 'L', 'XL'] },
      { name: 'أسود', hex: '#1b1b1b', cost: 9, sizes: ['S', 'M'] },
    ];
  }
  return g.__rawnq;
}

/* ------------------------------ الإعدادات والأقسام ------------------------------ */

export async function getSettings(): Promise<Settings> {
  if (isDemo) return mem().settings;
  const d = check(await sb().from('settings').select('*').eq('id', 1).single());
  const s: any = {};
  for (const [k, v] of Object.entries(d as object)) s[k] = typeof v === 'string' && !isNaN(+v) ? +v : v;
  return s as Settings;
}

export async function updateSettings(patch: Partial<Settings>) {
  if (isDemo) { Object.assign(mem().settings, patch); return; }
  check(await sb().from('settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', 1));
}

export async function getCategories(): Promise<Category[]> {
  if (isDemo) return [...mem().categories].sort((a, b) => a.sort - b.sort);
  const d = check(await sb().from('categories').select('*').order('sort'));
  return (d as any[]).map((c) => ({ ...c, margin: +c.margin, discount_pct: c.discount_pct == null ? 0 : +c.discount_pct }));
}

export async function updateMargin(slug: string, margin: number) {
  if (!(margin >= 0 && margin < 0.9)) throw new Error('هامش غير صالح');
  if (isDemo) { const c = mem().categories.find((x) => x.slug === slug); if (c) c.margin = margin; return; }
  check(await sb().from('categories').update({ margin }).eq('slug', slug));
}

export async function updateCategoryDiscount(slug: string, pct: number, until: string | null) {
  if (!(pct >= 0 && pct < 0.95)) throw new Error('نسبة خصم غير صالحة');
  if (isDemo) { const c = mem().categories.find((x) => x.slug === slug); if (c) Object.assign(c, { discount_pct: pct, discount_until: until }); return; }
  check(await sb().from('categories').update({ discount_pct: pct, discount_until: until }).eq('slug', slug));
}

/* ------------------------------ كوبونات الخصم ------------------------------ */

const gx = globalThis as unknown as { __rq_coupons?: Coupon[]; __rq_reviews?: Review[]; __rq_rid?: number };
gx.__rq_coupons ??= [];
gx.__rq_reviews ??= [];


export async function listCoupons(): Promise<Coupon[]> {
  if (isDemo) return gx.__rq_coupons!;
  const r = await sb().from('coupons').select('*').order('created_at', { ascending: false });
  if (r.error) return []; // قبل تشغيل migration-005
  return (r.data as any[]).map((c) => ({ ...c, value: +c.value, min_order: +c.min_order }));
}

export async function saveCoupon(c: Omit<Coupon, 'uses'>) {
  const code = c.code.trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) throw new Error('الكود من 3 إلى 20 حرفًا إنجليزيًا أو رقمًا');
  if (!(c.value > 0) || (c.kind === 'percent' && c.value >= 90)) throw new Error('قيمة خصم غير صالحة');
  const row = { ...c, code };
  if (isDemo) { gx.__rq_coupons! = [{ ...row, uses: 0 }, ...gx.__rq_coupons!.filter((x) => x.code !== code)]; return; }
  check(await sb().from('coupons').upsert(row));
}

export async function setCouponActive(code: string, active: boolean) {
  if (isDemo) { const c = gx.__rq_coupons!.find((x) => x.code === code); if (c) c.active = active; return; }
  check(await sb().from('coupons').update({ active }).eq('code', code));
}

export async function deleteCoupon(code: string) {
  if (isDemo) { gx.__rq_coupons! = gx.__rq_coupons!.filter((x) => x.code !== code); return; }
  check(await sb().from('coupons').delete().eq('code', code));
}

/** التحقق من كوبون وحساب قيمة الخصم على إجمالي المنتجات */
export async function evaluateCoupon(code: string | undefined, subtotal: number): Promise<{ ok: true; code: string; discount: number; label: string } | { ok: false; error: string }> {
  const c0 = (code ?? '').trim().toUpperCase();
  if (!c0) return { ok: false, error: 'اكتب كود الخصم' };
  const c = (await listCoupons()).find((x) => x.code === c0);
  if (!c || !c.active) return { ok: false, error: 'كود الخصم غير صحيح' };
  if (c.expires_at && new Date(c.expires_at).getTime() < Date.now()) return { ok: false, error: 'انتهت صلاحية كود الخصم' };
  if (c.max_uses != null && c.uses >= c.max_uses) return { ok: false, error: 'تم استخدام كود الخصم بالكامل' };
  if (subtotal < c.min_order) return { ok: false, error: `كود الخصم يتطلب طلبًا بقيمة ${Math.round(c.min_order)} ج.م على الأقل` };
  const discount = Math.min(subtotal, Math.round(c.kind === 'percent' ? subtotal * (c.value / 100) : c.value));
  return { ok: true, code: c.code, discount, label: c.kind === 'percent' ? `خصم ${c.value}%` : `خصم ${Math.round(c.value)} ج.م` };
}

async function useCoupon(code: string) {
  if (isDemo) { const c = gx.__rq_coupons!.find((x) => x.code === code); if (c) c.uses++; return; }
  const c = (await listCoupons()).find((x) => x.code === code);
  if (c) await sb().from('coupons').update({ uses: c.uses + 1 }).eq('code', code);
}

export async function getAreas(): Promise<string[]> {
  if (isDemo) return mem().areas;
  const d = check(await sb().from('delivery_areas').select('name_ar').eq('active', true).order('id'));
  return (d as any[]).map((a) => a.name_ar);
}

/* ------------------------------ مناطق الشحن ------------------------------ */

let memZones: ShippingZone[] | null = null;

export async function getShippingZones(): Promise<ShippingZone[]> {
  if (isDemo) return (memZones ??= DEFAULT_ZONES.map((z) => ({ ...z })));
  const r = await sb().from('shipping_zones').select('*').order('sort');
  if (r.error || !r.data?.length) return DEFAULT_ZONES; // قبل تشغيل migration-004
  return (r.data as any[]).map((z) => ({ ...z, fee: +z.fee, governorates: z.governorates ?? [] }));
}

export async function updateZoneFee(slug: string, fee: number) {
  if (!(fee >= 0 && fee < 10000)) throw new Error('سعر غير صالح');
  if (isDemo) { const z = (await getShippingZones()).find((x) => x.slug === slug); if (z) z.fee = fee; return; }
  check(await sb().from('shipping_zones').update({ fee }).eq('slug', slug));
}

/* ------------------------------ المنتجات ------------------------------ */

function rowToProduct(r: any): Product {
  return { ...r, cost: +r.cost, list_cost: r.list_cost == null ? null : +r.list_cost, cost_override: r.cost_override == null ? null : +r.cost_override, discount_pct: r.discount_pct == null ? 0 : +r.discount_pct, colors: r.colors ?? [], sizes: r.sizes ?? [], images: r.images ?? [] };
}

async function rawProducts(opts: { onlyActive?: boolean } = {}): Promise<Product[]> {
  if (isDemo) return mem().products.filter((p) => !opts.onlyActive || p.active);
  let q = sb().from('products').select('*').order('updated_at', { ascending: false }).limit(1000);
  if (opts.onlyActive) q = q.eq('active', true);
  return (check(await q) as any[]).map(rowToProduct);
}

/** خصم فعّال إن كان أكبر من صفر ولم ينتهِ تاريخه */
export function activeDiscount(pct?: number | null, until?: string | null): number {
  const d = Number(pct) || 0;
  if (d <= 0 || d >= 0.95) return 0;
  if (until && new Date(until).getTime() < Date.now()) return 0;
  return d;
}

/** سعر بعد الخصم مقرّب لأسفل لأقرب رقم ينتهي بـ 9 (مثل 899) */
const discounted = (price: number, d: number) => {
  if (!d) return price;
  const x = price * (1 - d);
  const f = Math.floor((x + 1) / 10) * 10 - 1;
  return f >= 9 ? f : Math.max(1, Math.round(x));
};

export function applyPricing(products: Product[], cats: Category[], s: Settings): PricedProduct[] {
  const byslug = new Map(cats.map((c) => [c.slug, c]));
  const def = byslug.get('default');
  return products.map((p) => {
    const c = byslug.get(p.category) ?? def!;
    // التكلفة: تكلفتك الفعلية اليدوية (ج.م) إن وُجدت، وإلا سعر المورد الحالي (بعد عرضه)
    const manual = p.cost_override && p.cost_override > 0;
    const r = manual ? priceProduct(p.cost_override!, c.margin, s, 'EGP') : priceProduct(p.cost, c.margin, s, p.currency);
    // خصم المنتج له الأولوية، ثم خصم القسم
    const pd = activeDiscount(p.discount_pct, p.discount_until);
    const cd = activeDiscount(c.discount_pct, c.discount_until);
    const d = pd || cd;
    const until = pd ? p.discount_until : cd ? c.discount_until : null;
    // عرض المورد ينعكس تلقائيًا: السعر من التكلفة المخفّضة، والسعر قبل الخصم يظهر مشطوبًا
    const supplierList = !d && !manual && p.list_cost && p.list_cost > p.cost * 1.03 ? priceProduct(p.list_cost, c.margin, s, p.currency).price : 0;
    const colors = p.colors.map((col) => {
      if (!col.cost || manual) return col;
      const cr = priceProduct(col.cost, c.margin, s, p.currency);
      return { ...col, price: discounted(cr.price, d), unitCost: cr.totalCost, ...(d ? { compareAt: cr.price } : {}) };
    });
    const price = discounted(r.price, d);
    return {
      ...p, colors, price, unitCost: r.totalCost, categoryName: c.name_ar,
      ...(d ? { compareAt: r.price, discountPct: d, discountUntil: until ?? null }
        : supplierList > price ? { compareAt: supplierList, discountPct: Math.round((1 - price / supplierList) * 100) / 100, discountUntil: null } : {}),
    };
  });
}

/** منتجات المتجر: نشطة، متوفرة، وسعر بيعها ≥ الحد الأدنى */
export async function listStoreProducts(category?: string): Promise<PricedProduct[]> {
  const [ps, cats, s] = await Promise.all([rawProducts({ onlyActive: true }), getCategories(), getSettings()]);
  return applyPricing(ps, cats, s)
    .filter((p) => isSellable(p.price, s))
    .filter((p) => !category || p.category === category)
    .sort((a, b) => Number(b.in_stock) - Number(a.in_stock)); // المتوفر أولاً، وغير المتوفر يظهر بعلامة
}

export async function getProduct(id: string): Promise<Product | null> {
  if (isDemo) return mem().products.find((p) => p.id === id) ?? null;
  const r = await sb().from('products').select('*').eq('id', id).maybeSingle();
  return r.data ? rowToProduct(r.data) : null;
}

/** أقدم المنتجات تحديثًا (للتحديث الدوري على دفعات) */
export async function productsToSync(limit: number): Promise<Product[]> {
  if (isDemo) return mem().products.filter((p) => p.active).slice(0, limit);
  const d = check(
    await sb().from('products').select('*').eq('active', true).not('supplier_url', 'is', null)
      .order('updated_at', { ascending: true }).limit(limit),
  ) as any[];
  return d.map(rowToProduct);
}

export async function applySync(id: string, patch: { cost?: number; in_stock?: boolean; sizes?: string[]; images?: string[]; list_cost?: number | null; currency?: string }) {
  if (isDemo) { const p = mem().products.find((x) => x.id === id); if (p) Object.assign(p, patch); return; }
  const r = await sb().from('products').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
  if (r.error && /list_cost/.test(r.error.message)) { // قبل migration-009
    const { list_cost: _l, ...rest } = patch;
    check(await sb().from('products').update({ ...rest, updated_at: new Date().toISOString() }).eq('id', id));
  } else check(r);
}

export async function listAllProducts(): Promise<(PricedProduct & { sellable: boolean })[]> {
  const [ps, cats, s] = await Promise.all([rawProducts(), getCategories(), getSettings()]);
  return applyPricing(ps, cats, s).map((p) => ({ ...p, sellable: isSellable(p.price, s) }));
}

export const getStoreProduct = cache(async function getStoreProduct(id: string): Promise<PricedProduct | null> {
  const all = await listStoreProducts();
  return all.find((p) => p.id === id) ?? null;
});

export async function updateProduct(id: string, patch: Partial<Pick<Product, 'title_ar' | 'category' | 'active' | 'colors' | 'sizes' | 'discount_pct' | 'discount_until' | 'cost_override'>>) {
  if (isDemo) { const p = mem().products.find((x) => x.id === id); if (p) Object.assign(p, patch); return; }
  check(await sb().from('products').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id));
}

/** حفظ منتجات مستوردة من مورد (إضافة أو تحديث السعر والمخزون) */
export async function upsertSupplierProducts(items: SupplierProduct[], category: string): Promise<number> {
  if (isDemo) {
    const m = mem();
    for (const it of items) {
      const ex = m.products.find((p) => p.supplier === it.supplier && p.supplier_product_id === it.supplier_product_id);
      if (ex) Object.assign(ex, { cost: it.cost, currency: it.currency, list_cost: it.list_cost ?? null, in_stock: it.in_stock, images: it.images, sizes: it.sizes, ...(it.colors.some((c) => c.image) ? { colors: it.colors } : {}) });
      else { const { title_ar, meta: _m, ...rest } = it; m.products.unshift({ id: crypto.randomUUID(), title_ar: title_ar ?? it.title_src, category, active: true, ...rest }); }
    }
    return items.length;
  }
  let noList = false; // قبل migration-009 لا يوجد عمود list_cost
  const rows = items.map(({ meta: _m, ...it }) => ({ ...it, list_cost: it.list_cost ?? null, title_ar: it.title_ar ?? it.title_src, category, updated_at: new Date().toISOString() }));
  const strip = (r: any) => { if (!noList) return r; const { list_cost: _l, ...x } = r; return x; };
  // لا نستبدل العنوان العربي أو القسم لمنتج موجود
  const existing = check(
    await sb().from('products').select('supplier_product_id').in('supplier_product_id', rows.map((r) => r.supplier_product_id)),
  ) as any[];
  const have = new Set(existing.map((e) => e.supplier_product_id));
  const fresh = rows.filter((r) => !have.has(r.supplier_product_id));
  const updates = rows.filter((r) => have.has(r.supplier_product_id));
  if (fresh.length) {
    const ins = await sb().from('products').insert(fresh);
    if (ins.error && /list_cost/.test(ins.error.message)) { noList = true; check(await sb().from('products').insert(fresh.map(strip))); } else check(ins);
  }
  for (const u of updates) {
    check(
      await sb().from('products')
        .update(strip({ cost: u.cost, currency: u.currency, list_cost: u.list_cost, in_stock: u.in_stock, images: u.images, sizes: u.sizes, ...(u.spu ? { spu: u.spu } : {}), ...(u.colors.some((c) => c.image) ? { colors: u.colors } : {}), updated_at: u.updated_at }))
        .eq('supplier', u.supplier).eq('supplier_product_id', u.supplier_product_id),
    );
  }
  return rows.length;
}

export async function deleteProducts(ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  if (isDemo) {
    const m = mem();
    const before = m.products.length;
    m.products = m.products.filter((p) => !ids.includes(p.id));
    return before - m.products.length;
  }
  check(await sb().from('products').delete().in('id', ids));
  return ids.length;
}

/* ------------------------------ الطلبات ------------------------------ */

export async function createOrder(input: NewOrderInput): Promise<number> {
  const name = input.customer_name.trim();
  const phone = input.phone.replace(/\s/g, '');
  if (name.length < 2) throw new Error('اكتب الاسم');
  if (!/^(\+?20)?0?1[0125]\d{8}$/.test(phone)) throw new Error('رقم الموبايل غير صحيح');
  if (!GOVERNORATES.includes(input.governorate)) throw new Error('اختر المحافظة');
  if (!input.area?.trim()) throw new Error('اختر المدينة أو المركز');
  if (input.payment_method !== 'cod' && input.payment_method !== 'instapay') throw new Error('اختر طريقة الدفع');
  if (input.address.trim().length < 5) throw new Error('اكتب العنوان بالتفصيل');
  if (!input.items.length) throw new Error('السلة فارغة');

  // الأسعار تُحسب من جديد على الخادم — لا نثق بأسعار المتصفح
  const store = await listStoreProducts();
  const items = input.items.map((it) => {
    const p = store.find((x) => x.id === it.product_id);
    if (!p) throw new Error('أحد المنتجات لم يعد متاحًا');
    if (!p.in_stock) throw new Error(`المنتج "${p.title_ar}" غير متوفر حاليًا، احذفه من السلة`);
    const qty = Math.max(1, Math.min(10, Math.floor(it.qty)));
    const col = p.colors.find((c) => c.name === it.color);
    return {
      product_id: p.id, title: p.title_ar, color: it.color ?? null, size: it.size ?? null, qty,
      unit_price: col?.price ?? p.price, unit_cost: col?.unitCost ?? p.unitCost, supplier_url: col?.url || p.supplier_url,
    };
  });
  const goods = items.reduce((a, i) => a + i.unit_price * i.qty, 0);
  const total_cost = items.reduce((a, i) => a + i.unit_cost * i.qty, 0);
  // كوبون الخصم يُطبَّق على المنتجات؛ والإجمالي بعد الخصم هو أساس شروط الدفع والشحن المجاني
  let couponDiscount = 0;
  let couponCode: string | null = null;
  if (input.coupon?.trim()) {
    const cv = await evaluateCoupon(input.coupon, goods);
    if (!cv.ok) throw new Error(cv.error);
    couponDiscount = cv.discount;
    couponCode = cv.code;
  }
  const total = goods - couponDiscount;
  if (input.payment_method === 'cod') {
    const el = codEligibility(total, input.area, await getAreas());
    if (!el.ok) throw new Error(`الدفع عند الاستلام غير متاح لهذا الطلب: ${el.reason}`);
  }
  const ship = shippingQuote(total, input.governorate, input.area, await getShippingZones(), await getAreas());
  const grand = total + ship.fee;
  const extra = {
    governorate: input.governorate,
    payment_method: input.payment_method,
    deposit: input.payment_method === 'cod' ? Math.ceil(grand * COD_DEPOSIT) : grand,
    free_shipping: freeShipping(total),
    shipping_fee: ship.fee,
    discount: couponDiscount,
    coupon_code: couponCode,
  };
  const area = input.governorate === input.area ? input.area : `${input.governorate} — ${input.area}`;
  const base = { customer_name: name, phone, area, address: input.address.trim(), notes: input.notes?.trim() || null, total, total_cost };

  if (isDemo) {
    const m = mem();
    const id = m.nextOrderId++;
    m.orders.unshift({ id, ...base, ...extra, status: 'pending_confirmation', created_at: new Date().toISOString(), items });
    if (couponCode) await useCoupon(couponCode);
    return id;
  }
  // الأعمدة الجديدة تحتاج migration-003؛ إن لم تُشغَّل بعد نحفظ البيانات في الملاحظات بدلها
  let r = await sb().from('orders').insert({ ...base, ...extra }).select('id').single();
  if (r.error && /column/i.test(r.error.message)) {
    const note = `[${PAYMENT_LABELS[extra.payment_method]} — مقدّم ${extra.deposit} ج.م — ${extra.free_shipping ? 'شحن مجاني' : `توصيل ${extra.shipping_fee} ج.م`}${couponCode ? ` — كوبون ${couponCode} (-${couponDiscount} ج.م)` : ''}]`;
    r = await sb().from('orders').insert({ ...base, notes: [note, base.notes].filter(Boolean).join(' ') }).select('id').single();
  }
  const o = check(r) as any;
  check(await sb().from('order_items').insert(items.map((i) => ({ ...i, order_id: o.id }))));
  check(await sb().from('order_events').insert({ order_id: o.id, status: 'pending_confirmation' }));
  if (couponCode) await useCoupon(couponCode);
  return o.id;
}

export async function listOrders(status?: OrderStatus, limit = 300): Promise<Order[]> {
  if (isDemo) return mem().orders.filter((o) => !status || o.status === status);
  let q = sb().from('orders').select('*, items:order_items(*)').order('id', { ascending: false }).limit(limit);
  if (status) q = q.eq('status', status);
  return (check(await q) as any[]).map(numOrder);
}

const numOrder = (o: any): Order => ({
  ...o, total: +o.total, total_cost: +o.total_cost, discount: o.discount == null ? 0 : +o.discount,
  shipping_fee: o.shipping_fee == null ? 0 : +o.shipping_fee, deposit: o.deposit == null ? 0 : +o.deposit,
  items: (o.items ?? []).map((i: any) => ({ ...i, unit_price: +i.unit_price, unit_cost: +i.unit_cost })),
});

export async function getOrder(id: number): Promise<Order | null> {
  if (!Number.isFinite(id)) return null;
  if (isDemo) return mem().orders.find((o) => o.id === id) ?? null;
  const r = await sb().from('orders').select('*, items:order_items(*)').eq('id', id).maybeSingle();
  if (r.error || !r.data) return null;
  return numOrder(r.data);
}

export async function setOrderStatus(id: number, status: OrderStatus) {
  const delivered_at = status === 'delivered' ? new Date().toISOString() : null;
  if (isDemo) { const o = mem().orders.find((x) => x.id === id); if (o) { o.status = status; o.delivered_at = delivered_at; } return; }
  const r = await sb().from('orders').update({ status, delivered_at }).eq('id', id);
  if (r.error && /column/i.test(r.error.message)) check(await sb().from('orders').update({ status }).eq('id', id)); // قبل migration-007
  else check(r);
  check(await sb().from('order_events').insert({ order_id: id, status }));
}

/** ألوان أخرى من نفس الموديل (كل لون منتج مستقل) */
export async function siblingProducts(p: PricedProduct): Promise<PricedProduct[]> {
  if (!p.spu) return [];
  return (await listStoreProducts()).filter((x) => x.spu === p.spu && x.id !== p.id);
}

/** منتجات مشابهة من نفس القسم */
export async function relatedProducts(p: PricedProduct, n = 8): Promise<PricedProduct[]> {
  return (await listStoreProducts(p.category))
    .filter((x) => x.id !== p.id && x.in_stock && (!p.spu || x.spu !== p.spu))
    .slice(0, n);
}

/* ------------------------------ تقييمات العملاء ------------------------------ */



export async function listReviews(opts: { approvedOnly?: boolean } = {}): Promise<Review[]> {
  if (isDemo) return gx.__rq_reviews!.filter((r) => !opts.approvedOnly || r.approved);
  let q = sb().from('reviews').select('*').order('created_at', { ascending: false }).limit(3000);
  if (opts.approvedOnly) q = q.eq('approved', true);
  const r = await q;
  if (r.error) return []; // قبل تشغيل migration-006
  return r.data as Review[];
}

const reviewKey = (p: { id: string; spu?: string | null }) => p.spu || p.id;

/** تقييمات المنتج — مجمّعة لكل ألوان نفس الموديل */
export async function productReviews(p: { id: string; spu?: string | null }): Promise<Review[]> {
  const k = reviewKey(p);
  return (await listReviews({ approvedOnly: true })).filter((r) => (r.spu || r.product_id) === k);
}

/** متوسط التقييم وعدده لكل موديل */
export async function ratingStats(): Promise<Map<string, RatingStat>> {
  const m = new Map<string, { sum: number; count: number }>();
  for (const r of await listReviews({ approvedOnly: true })) {
    const k = r.spu || r.product_id;
    const x = m.get(k) ?? { sum: 0, count: 0 };
    x.sum += r.rating; x.count++;
    m.set(k, x);
  }
  return new Map([...m].map(([k, v]) => [k, { avg: v.sum / v.count, count: v.count }]));
}
export const statFor = (stats: Map<string, RatingStat>, p: { id: string; spu?: string | null }) => stats.get(reviewKey(p));

export async function orderReviews(orderId: number): Promise<Review[]> {
  if (isDemo) return gx.__rq_reviews!.filter((r) => r.order_id === orderId);
  const r = await sb().from('reviews').select('*').eq('order_id', orderId);
  return r.error ? [] : (r.data as Review[]);
}

function newCouponCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.getRandomValues(new Uint8Array(6));
  return 'RQ' + Array.from(b, (x) => A[x % A.length]).join('');
}

/**
 * تقييم منتج من طلب تم تسليمه. أول تقييم في الطلب يمنح العميل كوبون شكر
 * بقيمة ثابتة صالح لمرة واحدة ولمدة محدودة.
 */
export async function submitReview(input: { orderId: number; productId: string; rating: number; comment?: string }): Promise<{ coupon: string; expires: string; isNew: boolean }> {
  const o = await getOrder(input.orderId);
  if (!o) throw new Error('الطلب غير موجود');
  if (o.status !== 'delivered') throw new Error('التقييم متاح بعد استلام الطلب');
  const item = o.items.find((i) => i.product_id === input.productId);
  if (!item) throw new Error('هذا المنتج ليس ضمن طلبك');
  const rating = Math.round(input.rating);
  if (!(rating >= 1 && rating <= 5)) throw new Error('اختر عدد النجوم');
  const comment = (input.comment ?? '').trim().slice(0, 600) || null;
  const existing = await orderReviews(o.id);
  if (existing.some((r) => r.product_id === input.productId)) throw new Error('قمت بتقييم هذا المنتج من قبل، شكرًا لك');

  // كوبون واحد لكل طلب
  const prev = existing.find((r) => r.coupon_code);
  let code = prev?.coupon_code ?? null;
  let isNew = false;
  let expires = '';
  if (!code) {
    code = newCouponCode();
    expires = new Date(Date.now() + REVIEW_COUPON_DAYS * 86400000).toISOString();
    await saveCoupon({ code, kind: 'fixed', value: REVIEW_COUPON_VALUE, min_order: REVIEW_COUPON_MIN_ORDER, expires_at: expires, max_uses: 1, active: true });
    isNew = true;
  } else {
    expires = (await listCoupons()).find((c) => c.code === code)?.expires_at ?? '';
  }
  const prod = await getProduct(input.productId);
  const first = o.customer_name.trim().split(/\s+/)[0];
  const row = {
    order_id: o.id, product_id: input.productId, spu: prod?.spu ?? null, name: first, rating, comment,
    approved: true, coupon_code: isNew ? code : null,
  };
  if (isDemo) {
    gx.__rq_reviews!.unshift({ ...row, id: (gx.__rq_rid = (gx.__rq_rid ?? 0) + 1), created_at: new Date().toISOString() });
  } else {
    const r = await sb().from('reviews').insert(row);
    if (r.error) {
      if (isNew) await deleteCoupon(code);
      throw new Error(/relation|does not exist/i.test(r.error.message) ? 'التقييمات غير مفعّلة بعد (migration-006)' : r.error.message);
    }
  }
  return { coupon: code, expires, isNew };
}

export async function setReviewApproved(id: number, approved: boolean) {
  if (isDemo) { const r = gx.__rq_reviews!.find((x) => x.id === id); if (r) r.approved = approved; return; }
  check(await sb().from('reviews').update({ approved }).eq('id', id));
}

export async function deleteReview(id: number) {
  if (isDemo) { gx.__rq_reviews! = gx.__rq_reviews!.filter((x) => x.id !== id); return; }
  check(await sb().from('reviews').delete().eq('id', id));
}

/* ------------------------------ حسابات العملاء ------------------------------ */

/** توحيد رقم الموبايل المصري إلى 01xxxxxxxxx أو null إن كان غير صالح */
export function normPhone(raw: string): string | null {
  let d = (raw ?? '').replace(/[^\d٠-٩]/g, '').replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
  if (d.startsWith('0020')) d = d.slice(4);
  else if (d.startsWith('20') && d.length === 12) d = d.slice(2);
  if (d.length === 10 && d.startsWith('1')) d = '0' + d;
  return /^01[0125]\d{8}$/.test(d) ? d : null;
}
const phoneVariants = (p: string) => [p, p.slice(1), `20${p.slice(1)}`, `+20${p.slice(1)}`];
const firstName = (n: string) => normalizeName(n).split(' ')[0] ?? '';
function normalizeName(s: string) {
  return s.replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
}

const gc = globalThis as unknown as { __rq_customers?: Customer[]; __rq_returns?: ReturnRequest[]; __rq_retid?: number };
gc.__rq_customers ??= [];
gc.__rq_returns ??= [];

export async function getCustomer(phone: string): Promise<Customer | null> {
  if (isDemo) return gc.__rq_customers!.find((c) => c.phone === phone) ?? null;
  const r = await sb().from('customers').select('*').eq('phone', phone).maybeSingle();
  return r.error ? null : (r.data as Customer | null);
}

export async function listCustomers(): Promise<Customer[]> {
  if (isDemo) return gc.__rq_customers!;
  const r = await sb().from('customers').select('*').limit(5000);
  return r.error ? [] : (r.data as Customer[]);
}

/** حفظ/تحديث العميل (عند الطلب أو الدخول) */
export async function upsertCustomer(phone: string, name: string) {
  const row = { phone, name: name.trim().slice(0, 60), last_login: new Date().toISOString() };
  if (isDemo) {
    const c = gc.__rq_customers!.find((x) => x.phone === phone);
    if (c) Object.assign(c, row); else gc.__rq_customers!.push({ ...row, created_at: row.last_login });
    return;
  }
  await sb().from('customers').upsert(row); // يتجاهل الخطأ قبل migration-007
}

/**
 * دخول العميل بالاسم ورقم الواتساب فقط.
 * إن كان للرقم حساب أو طلبات سابقة يجب أن يطابق الاسم الأول المسجّل — حماية بسيطة لبيانات العملاء.
 */
export async function customerLogin(nameRaw: string, phoneRaw: string): Promise<{ phone: string; name: string }> {
  const name = nameRaw.trim().replace(/\s+/g, ' ');
  if (name.length < 2) throw new Error('اكتب اسمك');
  const phone = normPhone(phoneRaw);
  if (!phone) throw new Error('رقم الواتساب غير صحيح — اكتبه هكذا: 01xxxxxxxxx');
  const known = (await getCustomer(phone))?.name ?? (await ordersByPhone(phone))[0]?.customer_name;
  if (known && firstName(known) !== firstName(name)) {
    throw new Error('الاسم لا يطابق الاسم المسجّل بهذا الرقم. اكتب اسمك الأول كما كتبته في طلبك، أو تواصل معنا على واتساب.');
  }
  await upsertCustomer(phone, known && name.split(' ').length < known.split(' ').length ? known : name);
  return { phone, name: known ?? name };
}

export async function ordersByPhone(phone: string): Promise<Order[]> {
  const v = phoneVariants(phone);
  if (isDemo) return mem().orders.filter((o) => v.includes(o.phone.replace(/\s/g, '')) || normPhone(o.phone) === phone);
  const r = await sb().from('orders').select('*, items:order_items(*)').in('phone', v).order('id', { ascending: false }).limit(200);
  return r.error ? [] : (r.data as any[]).map(numOrder);
}

/* ------------------------------ طلبات الاسترجاع ------------------------------ */

/** آخر يوم مسموح فيه بطلب الاسترجاع (حسب سياسة المتجر) */
export function returnDeadline(o: Order): Date | null {
  if (o.status !== 'delivered') return null;
  const base = new Date(o.delivered_at ?? o.created_at);
  return new Date(base.getTime() + RETURN_DAYS * 86400000);
}

export async function listReturns(phone?: string): Promise<ReturnRequest[]> {
  if (isDemo) return gc.__rq_returns!.filter((r) => !phone || r.phone === phone);
  let q = sb().from('returns').select('*').order('id', { ascending: false }).limit(1000);
  if (phone) q = q.eq('phone', phone);
  const r = await q;
  return r.error ? [] : (r.data as ReturnRequest[]);
}

export async function createReturn(input: { phone: string; orderId: number; productId: string; qty: number; kind: string; reason: string; note?: string }): Promise<ReturnRequest> {
  const o = await getOrder(input.orderId);
  if (!o || normPhone(o.phone) !== input.phone) throw new Error('الطلب غير موجود في حسابك');
  const dl = returnDeadline(o);
  if (!dl) throw new Error('يمكن طلب الاسترجاع بعد استلام الطلب');
  if (dl.getTime() < Date.now()) throw new Error(`انتهت مدة الاسترجاع (${RETURN_DAYS} يومًا من الاستلام). تواصل معنا على واتساب إن كان في المنتج عيب.`);
  const item = o.items.find((i) => i.product_id === input.productId);
  if (!item) throw new Error('المنتج ليس ضمن هذا الطلب');
  const prev = (await listReturns(input.phone)).filter((r) => r.order_id === o.id && r.product_id === input.productId && r.status !== 'rejected');
  const left = item.qty - prev.reduce((a, r) => a + r.qty, 0);
  if (left <= 0) throw new Error('تم تقديم طلب استرجاع لهذا المنتج بالفعل');
  const reason = RETURN_REASONS.includes(input.reason) ? input.reason : null;
  if (!reason) throw new Error('اختر سبب الاسترجاع');
  const row = {
    order_id: o.id, product_id: item.product_id, title: [item.title, item.color, item.size].filter(Boolean).join(' — '), phone: input.phone,
    qty: Math.max(1, Math.min(left, Math.floor(input.qty) || 1)), kind: input.kind === 'exchange' ? 'exchange' as const : 'refund' as const,
    reason, note: (input.note ?? '').trim().slice(0, 500) || null, status: 'requested' as ReturnStatus,
  };
  if (isDemo) {
    const rr = { ...row, id: (gc.__rq_retid = (gc.__rq_retid ?? 0) + 1), created_at: new Date().toISOString() };
    gc.__rq_returns!.unshift(rr);
    return rr;
  }
  const r = await sb().from('returns').insert(row).select('*').single();
  if (r.error) throw new Error(/relation|does not exist/i.test(r.error.message) ? 'الاسترجاع غير مفعّل بعد — تواصل معنا على واتساب' : r.error.message);
  return r.data as ReturnRequest;
}

export async function setReturnStatus(id: number, status: ReturnStatus) {
  if (!(status in RETURN_STATUS_LABELS)) return;
  if (isDemo) { const r = gc.__rq_returns!.find((x) => x.id === id); if (r) r.status = status; return; }
  check(await sb().from('returns').update({ status, updated_at: new Date().toISOString() }).eq('id', id));
}

/** تسجيل حدث على الطلب (مثل نتيجة إشعار صاحب المتجر) — لا يغيّر حالة الطلب */
export async function logOrderEvent(orderId: number, status: string) {
  if (isDemo) { (globalThis as any).__rq_events = [{ order_id: orderId, status, at: new Date().toISOString() }, ...((globalThis as any).__rq_events ?? [])].slice(0, 50); return; }
  await sb().from('order_events').insert({ order_id: orderId, status });
}

export async function recentNotifyEvents(n = 10): Promise<{ order_id: number; status: string; at: string }[]> {
  if (isDemo) return ((globalThis as any).__rq_events ?? []).slice(0, n);
  const r = await sb().from('order_events').select('order_id, status, at').like('status', 'notify%').order('at', { ascending: false }).limit(n);
  return r.error ? [] : (r.data as any[]);
}
