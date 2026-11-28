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

/** عدة ألوان ← عينات بالصور (اللون 1، 2 ...)، ولون واحد ← اسمه */
function colorsOf(r: any): SupplierProduct['colors'] {
  const swatches: string[] = (Array.isArray(r.colorVariants) ? r.colorVariants : [])
    .map((v: any) => (typeof v === 'string' ? v : v?.image ?? v?.url))
    .filter(Boolean)
    .map(abs);
  const unique = [...new Set(swatches)];
  if (unique.length >= 2) return unique.map((image, i) => ({ name: `اللون ${i + 1}`, hex: '#c9c2b2', image, approx: i > 0 }));
  return r.color ? [{ name: String(r.color), hex: '#c9c2b2', ...(unique[0] ? { image: unique[0] } : {}) }] : [];
}

function normalize(r: any): SupplierProduct | null {
  const id = String(r.id ?? r.goodsId ?? r.goods_id ?? '');
  const title = r.title ?? r.name ?? '';
  const usd = num(r.priceUsd);
  const cost = usd || num(r.price);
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
    currency: usd ? 'USD' : r.currency ?? 'USD',
    images,
    colors: colorsOf(r),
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

export const sheinApify: SupplierAdapter = {
  id: 'shein',
  name: 'SHEIN',
  async importFrom({ url, keyword, max, sort, accept, acceptDetailed }): Promise<ImportResult> {
    if (!url) throw new Error('الصق رابط قسم من SHEIN');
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
    // نفس الموديل بألوان مختلفة = منتج واحد، وكل لون يحتفظ بسعره وصوره ومقاساته ورابطه
    const MAX_COLORS = 6;
    const groups = new Map<string, SupplierProduct[]>();
    for (const p of candidates) {
      const key = p.spu || p.supplier_product_id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(p);
    }
    const limit = filtering ? max * 2 : max;
    let matched = 0;
    const picked: SupplierProduct[][] = [];
    for (const variants of groups.values()) {
      const ok = variants.filter((v) => !accept || accept(v));
      if (!ok.length) continue;
      matched++;
      if (picked.length < limit) picked.push(ok.slice(0, MAX_COLORS));
    }
    if (!picked.length) return { items: [], scanned: candidates.length, matched: 0 };

    // 3) التفاصيل لكل لون: المقاسات المتوفرة والصور الكاملة
    const urls = picked.flat().map((p) => p.supplier_url).filter(Boolean);
    const details = urls.length ? await runActor({ productUrls: urls, maxItems: urls.length }) : [];
    const byId = new Map(details.map((d) => [String(d.id ?? ''), normalize(d)]));
    const merge = (p: SupplierProduct): SupplierProduct => {
      const d = byId.get(p.supplier_product_id);
      if (!d) return p;
      const meta = { ...p.meta, ...Object.fromEntries(Object.entries(d.meta ?? {}).filter(([, v]) => v != null)) };
      return { ...d, spu: d.spu ?? p.spu, meta };
    };

    const full: SupplierProduct[] = [];
    for (const group of picked) {
      const vars = group.map(merge).filter((v) => v.in_stock && (!acceptDetailed || acceptDetailed(v)));
      if (!vars.length) continue;
      const base = vars[0];
      if (vars.length === 1) { full.push(base); continue; }
      full.push({
        ...base,
        colors: vars.map((v, i) => ({
          name: v.meta?.color || `اللون ${i + 1}`,
          hex: '#c9c2b2',
          image: v.images[0],
          goods_id: v.supplier_product_id,
          url: v.supplier_url,
          cost: v.cost,
          sizes: v.sizes,
          images: v.images,
          in_stock: v.in_stock,
        })),
        sizes: [...new Set(vars.flatMap((v) => v.sizes))],
        in_stock: true,
      });
      if (full.length >= max) break;
    }
    return { items: full.slice(0, max), scanned: candidates.length, matched };
  },
  async check(supplierUrl) {
    const items = await runActor({ productUrls: [supplierUrl], maxItems: 1 });
    const p = items.map(normalize).find(Boolean);
    return p ? { cost: p.cost, in_stock: p.in_stock } : null;
  },
};
