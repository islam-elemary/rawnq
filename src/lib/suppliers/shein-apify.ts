import type { ImportResult, SupplierAdapter, SupplierProduct } from './types.ts';

/**
 * مورد SHEIN عبر أداة Apify: native_emblem/shein-product-scraper
 * - الاستيراد على خطوتين: تصفّح القسم (قائمة المنتجات) ثم سحب التفاصيل (المقاسات والتوفر).
 * - المتجر الإقليمي يُحدَّد من الرابط نفسه، أو من SHEIN_COUNTRY عند الحاجة.
 * - التكلفة تُحفظ بالدولار (priceUsd) ليبقى سعر الصرف في لوحة الإدارة واحدًا: دولار ← جنيه.
 */
const BASE = 'https://api.apify.com/v2';

async function runActor(input: Record<string, unknown>): Promise<any[]> {
  const token = process.env.APIFY_TOKEN;
  const actor = process.env.APIFY_SHEIN_ACTOR || 'native_emblem/shein-product-scraper';
  if (!token) throw new Error('مفتاح Apify غير موجود (APIFY_TOKEN)');
  const country = process.env.SHEIN_COUNTRY;
  const res = await fetch(
    `${BASE}/acts/${encodeURIComponent(actor.replace('/', '~'))}/run-sync-get-dataset-items?token=${token}&timeout=280`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...(country ? { country } : {}), ...input }),
      cache: 'no-store',
    },
  );
  if (!res.ok) throw new Error(`Apify ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

function num(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return parseFloat(v.replace(/[^\d.]/g, '')) || 0;
  return 0;
}

function abs(u: string) {
  return u.startsWith('//') ? 'https:' + u : u;
}

function normalize(r: any): SupplierProduct | null {
  const id = String(r.id ?? r.goodsId ?? r.goods_id ?? '');
  const title = r.title ?? r.name ?? '';
  // السعر الحالي = بعد عرض المورد (listPrice = قبل العرض).
  // متجر SHEIN مصر بالجنيه: نأخذ السعر بالجنيه كما هو (ما تدفعه فعليًا) بدل تحويله للدولار.
  const local = num(r.price);
  const list = num(r.listPrice);
  const cur = String(r.currency ?? '').toUpperCase();
  const disc = num(r.discountPercent);
  let cost: number, currency: string, listCost: number | undefined;
  if (cur === 'EGP' && local) {
    cost = local; currency = 'EGP';
    listCost = list > local ? list : disc > 0 ? local / (1 - disc / 100) : undefined;
  } else {
    const usd = num(r.priceUsd);
    cost = usd || local; currency = usd ? 'USD' : cur || 'USD';
    const ratio = list > local && local ? list / local : disc > 0 ? 1 / (1 - disc / 100) : 0;
    listCost = ratio ? Math.round(cost * ratio * 100) / 100 : undefined;
  }
  if (!id || !title || !cost) return null;
  const sizes: any[] = Array.isArray(r.sizes) ? r.sizes : [];
  const availableSizes = sizes
    .filter((s) => (typeof s === 'string' ? true : s?.inStock !== false))
    .map((s) => (typeof s === 'string' ? s : s?.size))
    .filter(Boolean);
  const images: string[] = (Array.isArray(r.images) ? r.images : [])
    .map((i: any) => (typeof i === 'string' ? i : i?.url))
    .filter(Boolean)
    .map(abs);
  const inStock = r.inStock !== false && (sizes.length === 0 || availableSizes.length > 0);
  return {
    supplier: 'shein',
    supplier_product_id: id,
    spu: r.spu ? String(r.spu) : undefined,
    supplier_url: r.url ?? '',
    title_src: title,
    cost,
    currency,
    ...(listCost ? { list_cost: Math.round(listCost * 100) / 100 } : {}),
    images,
    // كل منتج = لون واحد بسعره الخاص (الألوان الأخرى تُستورد كمنتجات مستقلة)
    colors: r.color ? [{ name: String(r.color), hex: '#c9c2b2' }] : [],
    sizes: availableSizes,
    in_stock: inStock,
    meta: {
      rating: r.rating != null ? num(r.rating) : undefined,
      reviews: r.reviewsCount != null ? num(r.reviewsCount) : undefined,
      discount: r.discountPercent != null ? num(r.discountPercent) : undefined,
      color: r.color ? String(r.color) : undefined,
    },
  };
}

/**
 * استيراد منتجات بروابطها المباشرة. الرابط من أي نسخة (m.shein.com/ar-en ، ar.shein.com …)
 * يُحوَّل إلى المتجر العربي مع رمز الدولة (مصر افتراضيًا) لتأتي الأسعار والتوفر الخاصة بمصر.
 */
async function importProducts(
  ids: string[],
  { max, accept, acceptDetailed, existingColors, maxColors = 3 }: Pick<Parameters<SupplierAdapter['importFrom']>[0], 'max' | 'accept' | 'acceptDetailed' | 'existingColors' | 'maxColors'>,
): Promise<ImportResult> {
  const country = process.env.SHEIN_COUNTRY || 'EG';
  const list = ids.slice(0, Math.min(Math.max(max, 1), 50));
  const urls = list.map((id) => `https://ar.shein.com/product-p-${id}.html`);
  const rows = await runActor({ productUrls: urls, maxItems: urls.length, country });
  const parsed = rows.map(normalize).filter((p): p is SupplierProduct => p !== null);
  if (!parsed.length) {
    throw new Error(rows.length
      ? `رجعت ${rows.length} نتيجة بصيغة غير متوقعة. الحقول: ${Object.keys(rows[0] ?? {}).slice(0, 15).join(', ')}`
      : `لم ترجع أداة السحب بيانات للمنتج (${list.join('، ')}). تأكد أن الرابط يحتوي على ‎-p-رقم.html‎ وأن المنتج متاح في مصر`);
  }
  const perSpu = new Map<string, number>();
  const out: SupplierProduct[] = [];
  const skipped: string[] = [];
  for (const p of parsed) {
    const key = p.spu || p.supplier_product_id;
    const used = (existingColors?.(key) ?? 0) + (perSpu.get(key) ?? 0);
    if (used >= maxColors) { skipped.push(`${p.supplier_product_id}: الموديل وصل للحد الأقصى ${maxColors} ألوان`); continue; }
    if (!p.in_stock) { skipped.push(`${p.supplier_product_id}: غير متوفر`); continue; }
    if (accept && !accept(p)) { skipped.push(`${p.supplier_product_id}: لا يطابق الفلاتر (السعر/الحد الأدنى/مستورد من قبل)`); continue; }
    if (acceptDetailed && !acceptDetailed(p)) { skipped.push(`${p.supplier_product_id}: المقاسات المطلوبة غير متوفرة`); continue; }
    perSpu.set(key, (perSpu.get(key) ?? 0) + 1);
    out.push(p);
  }
  return { items: out, scanned: parsed.length, matched: out.length, ...(skipped.length ? { notes: skipped } : {}) };
}

export const sheinApify: SupplierAdapter = {
  id: 'shein',
  name: 'SHEIN',
  async importFrom({ url, keyword, max, sort, accept, acceptDetailed, maxColors = 3, existingColors }): Promise<ImportResult> {
    if (!url) throw new Error('الصق رابط قسم أو منتج من SHEIN');
    // روابط منتجات مباشرة (‎-p-رقم.html‎) — رابط أو أكثر، كل رابط في سطر
    const productIds = [...new Set([...url.matchAll(/-p-(\d{5,})(?:-|\.html)|[?&]goods_id=(\d{5,})/g)].map((m) => m[1] ?? m[2]))];
    if (productIds.length) return importProducts(productIds, { max, accept, acceptDetailed, existingColors, maxColors });
    url = url.trim().split(/\s+/)[0];
    // رقم قسم مباشر (مثل 12472)
    const directId = /^\d+$/.test(url.trim()) ? url.trim() : null;
    if (directId) url = `https://ar.shein.com/?child_cat_id=${directId}`;
    // روابط الأقسام العادية تنتهي بـ -c-رقم.html؛ صفحات "RecommendSelection" (‎-sc-‎) لا تقبلها الأداة،
    // فنستخرج رقم القسم (child_cat_id أو -c-) ونرسله كـ categoryIds مع رمز الدولة.
    const u = new URL(url);
    const plainCat = u.pathname.match(/-c-(\d+)\.html/);
    const catId = plainCat?.[1] ?? u.searchParams.get('child_cat_id') ?? u.searchParams.get('cat_id');
    const country = process.env.SHEIN_COUNTRY || (u.hostname.startsWith('ar.') ? 'EG' : undefined);
    const source = plainCat
      ? { categoryUrls: [url.split('?')[0]] }
      : catId
        ? { categoryIds: [catId], ...(country ? { country } : {}) }
        : null;
    if (!source) throw new Error('هذا رابط صفحة عامة بدون رقم قسم. افتح القسم في SHEIN ثم اختر قسمًا فرعيًا من الفلاتر (مثل فساتين أو بلوزات) وانسخ الرابط الجديد — يجب أن يحتوي على child_cat_id= أو ‎-c-رقم‎ — أو اكتب رقم القسم مباشرة');

    // 1) تصفّح القسم — نسحب عددًا أكبر عند وجود فلاتر لنجد ما يكفي بعد التصفية
    const filtering = !!(accept || acceptDetailed);
    const pool = filtering ? Math.min(Math.max(max * 4, 40), 400) : max;
    const listing = await runActor({
      ...source,
      maxProductsPerTerm: pool,
      maxItems: pool,
      ...(sort === 'price_asc' ? { sort: '10' } : sort === 'price_desc' ? { sort: '11' } : {}),
      ...(keyword ? { searchTerms: [keyword] } : {}),
    });
    if (!listing.length) throw new Error(`أداة السحب لم ترجع منتجات لهذا القسم (رقم ${catId ?? '-'}${country ? '، الدولة ' + country : ''})`);

    const candidates = listing.map(normalize).filter((p): p is SupplierProduct => p !== null);
    if (!candidates.length) {
      throw new Error(`رجعت ${listing.length} نتيجة لكن بصيغة غير متوقعة. الحقول: ${Object.keys(listing[0] ?? {}).slice(0, 15).join(', ')}`);
    }
    // 2) فلترة سريعة قبل التفاصيل — ندفع تكلفة التفاصيل للمنتجات المطابقة فقط
    // نفس الموديل بألوان مختلفة = منتج واحد (الألوان الأخرى تظهر كعينات داخل الصفحة)
    // كل لون = منتج مستقل بسعره. من كل موديل نأخذ حتى maxColors ألوان، الأكثر طلبًا أولًا
    // (الأكثر تقييمات، ثم الأعلى تقييمًا، ثم ترتيب المورد الذي يعكس الأكثر مبيعًا)
    const groups = new Map<string, { p: SupplierProduct; rank: number }[]>();
    candidates.forEach((p, rank) => {
      const key = p.spu || p.supplier_product_id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push({ p, rank });
    });
    const demand = (a: { p: SupplierProduct; rank: number }, b: { p: SupplierProduct; rank: number }) =>
      (b.p.meta?.reviews ?? 0) - (a.p.meta?.reviews ?? 0) ||
      (b.p.meta?.rating ?? 0) - (a.p.meta?.rating ?? 0) ||
      a.rank - b.rank;
    const limit = filtering ? max * 2 : max;
    let matched = 0;
    const picked: SupplierProduct[] = [];
    for (const [key, variants] of groups) {
      const room = maxColors - (existingColors?.(key) ?? 0);
      if (room <= 0) continue;
      const ok = variants.filter((v) => !accept || accept(v.p)).sort(demand).slice(0, room).map((v) => v.p);
      matched += ok.length;
      for (const v of ok) if (picked.length < limit) picked.push(v);
    }
    if (!picked.length) return { items: [], scanned: candidates.length, matched: 0 };

    // 3) التفاصيل لكل لون: سعره الفعلي، المقاسات المتوفرة، والصور
    const urls = picked.map((p) => p.supplier_url).filter(Boolean);
    const details = urls.length ? await runActor({ productUrls: urls, maxItems: urls.length }) : [];
    const byId = new Map(details.map((d) => [String(d.id ?? ''), normalize(d)]));
    const full = picked
      .map((p) => {
        const d = byId.get(p.supplier_product_id);
        if (!d) return p;
        const meta = { ...p.meta, ...Object.fromEntries(Object.entries(d.meta ?? {}).filter(([, v]) => v != null)) };
        return { ...d, spu: d.spu ?? p.spu, meta, colors: d.colors.length ? d.colors : p.colors };
      })
      .filter((p) => p.in_stock && (!acceptDetailed || acceptDetailed(p)))
      .slice(0, max);
    return { items: full, scanned: candidates.length, matched };
  },
  async checkMany(urls) {
    const out = new Map<string, Pick<SupplierProduct, 'cost' | 'in_stock' | 'sizes' | 'images' | 'list_cost' | 'currency'>>();
    if (!urls.length) return out;
    const items = await runActor({ productUrls: urls, maxItems: urls.length });
    for (const r of items) {
      const p = normalize(r);
      if (p) out.set(p.supplier_product_id, { cost: p.cost, currency: p.currency, list_cost: p.list_cost, in_stock: p.in_stock, sizes: p.sizes, images: p.images });
    }
    return out;
  },
  async check(supplierUrl) {
    const items = await runActor({ productUrls: [supplierUrl], maxItems: 1 });
    const p = items.map(normalize).find(Boolean);
    return p ? { cost: p.cost, in_stock: p.in_stock } : null;
  },
};
