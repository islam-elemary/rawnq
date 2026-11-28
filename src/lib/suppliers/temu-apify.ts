import type { Color } from '../types.ts';
import type { ImportResult, SupplierAdapter, SupplierProduct } from './types.ts';

/**
 * مورد TEMU عبر أداة Apify (الافتراضي: hypebridge/temu-scraper، ويمكن تغييره بـ APIFY_TEMU_ACTOR).
 * - الاستيراد على خطوتين: قائمة القسم (رخيصة) ثم صفحة كل منتج (الألوان والمقاسات وأسعارها).
 * - منتج TEMU الواحد يضم كل ألوانه؛ نقسمه هنا إلى منتج مستقل لكل لون (حتى 3 ألوان) مثل SHEIN.
 * - التكلفة تُحفظ بالدولار ليبقى سعر الصرف في لوحة الإدارة واحدًا: دولار ← جنيه.
 */
const BASE = 'https://api.apify.com/v2';

async function runActor(input: Record<string, unknown>): Promise<any[]> {
  const token = process.env.APIFY_TOKEN;
  const actor = process.env.APIFY_TEMU_ACTOR || 'hypebridge/temu-scraper';
  if (!token) throw new Error('مفتاح Apify غير موجود (APIFY_TOKEN)');
  const res = await fetch(`${BASE}/acts/${encodeURIComponent(actor.replace('/', '~'))}/run-sync-get-dataset-items?token=${token}&timeout=280`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Apify ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const num = (v: unknown): number =>
  typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v.replace(/[^\d.]/g, '')) || 0 : 0;
const abs = (u: string) => (u.startsWith('//') ? 'https:' + u : u);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
const goodsIdOf = (url: string) => url.match(/-g-(\d+)\.html/)?.[1] ?? url.match(/goods_id=(\d+)/)?.[1] ?? null;
const canonical = (id: string) => `https://www.temu.com/-g-${id}.html`;

/** السعر بالدولار: الأداة قد تُرجع العملة المحلية للمتجر الإقليمي */
function usdPrice(r: any): number {
  const cur = String(r.currency ?? 'USD').toUpperCase();
  const p = num(r.price ?? r.salePrice ?? r.minPrice);
  if (!p) return 0;
  if (cur === 'USD') return p;
  const rate = Number(process.env.TEMU_FX_TO_USD ?? 0); // مثال: للجنيه 0.0204
  return rate ? p * rate : 0;
}

/** قراءة اسم الخاصية من صيغ SKU المختلفة */
function specOf(sku: any, re: RegExp): string | undefined {
  for (const [k, v] of Object.entries(sku ?? {})) if (re.test(k) && (typeof v === 'string' || typeof v === 'number')) return String(v);
  const lists = [sku?.specs, sku?.specList, sku?.spec, sku?.options, sku?.attributes].filter(Array.isArray) as any[][];
  for (const list of lists) {
    for (const s of list) {
      const key = String(s?.specKey ?? s?.spec_key ?? s?.name ?? s?.key ?? s?.parentName ?? '');
      const val = s?.specValue ?? s?.spec_value ?? s?.value ?? s?.valueName;
      if (re.test(key) && val != null) return String(val);
    }
  }
  return undefined;
}

type Base = Omit<SupplierProduct, 'supplier_product_id' | 'colors' | 'sizes' | 'cost' | 'in_stock' | 'images'> & { goodsId: string; images: string[]; cost: number; in_stock: boolean };

function base(r: any): Base | null {
  const goodsId = String(r.goodsId ?? r.goods_id ?? r.id ?? goodsIdOf(String(r.productUrl ?? r.url ?? '')) ?? '');
  const title = String(r.title ?? r.name ?? '').trim();
  const cost = usdPrice(r);
  if (!goodsId || !title || !cost) return null;
  const images = [r.imageUrl, ...(Array.isArray(r.galleryImages) ? r.galleryImages : []), ...(Array.isArray(r.images) ? r.images : [])]
    .map((i: any) => (typeof i === 'string' ? i : i?.url))
    .filter(Boolean)
    .map(abs);
  return {
    supplier: 'temu',
    goodsId,
    spu: goodsId,
    supplier_url: canonical(goodsId),
    title_src: title,
    cost,
    currency: 'USD',
    images: [...new Set(images)],
    in_stock: r.inStock !== false && r.soldOut !== true,
    meta: {
      rating: r.rating != null ? num(r.rating) : undefined,
      reviews: r.reviewCount != null ? num(r.reviewCount) : r.salesVolume != null ? num(r.salesVolume) : undefined,
      discount: r.discountPercentage != null ? num(r.discountPercentage) : undefined,
    },
  };
}

/** صف القائمة (بدون تفاصيل) = منتج واحد مبدئي */
function fromListing(r: any): SupplierProduct | null {
  const b = base(r);
  if (!b) return null;
  const { goodsId, ...rest } = b;
  return { ...rest, supplier_product_id: goodsId, colors: [], sizes: [] };
}

/** صف التفاصيل ← منتج مستقل لكل لون (بسعره ومقاساته وصورته) */
function splitByColor(r: any): SupplierProduct[] {
  const b = base(r);
  if (!b) return [];
  const { goodsId, ...rest } = b;
  const skus: any[] = Array.isArray(r.skus) ? r.skus : [];
  if (!skus.length) return [{ ...rest, supplier_product_id: goodsId, colors: [], sizes: [] }];

  const groups = new Map<string, { sizes: Set<string>; prices: number[]; img?: string; stock: boolean; order: number; sales: number }>();
  skus.forEach((s, i) => {
    const color = specOf(s, /colou?r|اللون/i) ?? '';
    const size = specOf(s, /size|المقاس/i);
    const stock = !(s?.stock === 0 || s?.stockQuantity === 0 || s?.isOnSale === false || s?.available === false || s?.soldOut === true || s?.inStock === false);
    let p = num(s?.price ?? s?.salePrice ?? s?.normalPrice ?? s?.priceUsd);
    if (p && b.cost && p > b.cost * 20) p = p / 100; // بعض الأدوات تُرجع السعر بالسنت
    if (p && String(s?.currency ?? r.currency ?? 'USD').toUpperCase() !== 'USD') p = 0;
    const g = groups.get(color) ?? { sizes: new Set<string>(), prices: [], stock: false, order: i, sales: 0 };
    if (size && stock) g.sizes.add(size);
    if (p) g.prices.push(p);
    g.stock ||= stock;
    g.img ??= s?.thumbUrl ?? s?.imageUrl ?? s?.image ?? s?.img;
    g.sales += num(s?.salesVolume ?? s?.sales ?? 0);
    groups.set(color, g);
  });

  return [...groups]
    .sort((a, b2) => b2[1].sales - a[1].sales || a[1].order - b2[1].order) // الأكثر طلبًا أولًا
    .map(([color, g]) => {
      const img = g.img ? abs(String(g.img)) : undefined;
      const colors: Color[] = color ? [{ name: color, hex: '#c9c2b2', ...(img ? { image: img } : {}) }] : [];
      return {
        ...rest,
        supplier_product_id: color ? `${goodsId}-${slug(color)}` : goodsId,
        cost: g.prices.length ? Math.min(...g.prices) : b.cost,
        images: img ? [img, ...rest.images.filter((x) => x !== img)] : rest.images,
        colors,
        sizes: [...g.sizes],
        in_stock: b.in_stock && g.stock,
        meta: { ...rest.meta, color: color || undefined },
      };
    });
}

function toUrl(input: string): { startUrls: { url: string }[]; isProduct: boolean } {
  const t = input.trim();
  if (/^\d+$/.test(t)) return { startUrls: [{ url: `https://www.temu.com/-o3-${t}.html` }], isProduct: false };
  let u: URL;
  try { u = new URL(t); } catch { throw new Error('الصق رابط قسم أو منتج من TEMU'); }
  if (!/temu\.com$/.test(u.hostname)) throw new Error('هذا ليس رابطًا من temu.com');
  if (/search_result|search_key/.test(u.pathname + u.search)) throw new Error('روابط البحث غير مدعومة في TEMU. افتح قسمًا (مثل فساتين نسائية) وانسخ رابطه — يحتوي على ‎-o3-‎ أو category');
  const gid = goodsIdOf(t);
  return { startUrls: [{ url: gid ? canonical(gid) : t.split('#')[0] }], isProduct: !!gid };
}

export const temuApify: SupplierAdapter = {
  id: 'temu',
  name: 'TEMU',
  async importFrom({ url, keyword, max, accept, acceptDetailed, maxColors = 3, existingColors }): Promise<ImportResult> {
    if (!url) throw new Error('الصق رابط قسم أو منتج من TEMU');
    const src = toUrl(url);
    const filtering = !!(accept || acceptDetailed || keyword);
    const kw = keyword?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];

    // 1) القائمة (أو منتج واحد مباشرة)
    let picked: SupplierProduct[];
    let scanned = 1;
    if (src.isProduct) {
      picked = [];
    } else {
      const pool = filtering ? Math.min(Math.max(max * 3, 30), 120) : Math.min(max, 120);
      const listing = await runActor({ startUrls: src.startUrls, maxItems: pool, getProductDetails: false, extractReviews: false });
      if (!listing.length) throw new Error('أداة السحب لم ترجع منتجات لهذا القسم. جرّب رابط قسم من www.temu.com (الموقع الأمريكي بالدولار) أو رابط منتج مباشر');
      const candidates = listing.map(fromListing).filter((p): p is SupplierProduct => p !== null);
      if (!candidates.length) throw new Error(`رجعت ${listing.length} نتيجة بصيغة غير متوقعة (العملة: ${listing[0]?.currency ?? '?'}). الحقول: ${Object.keys(listing[0] ?? {}).slice(0, 15).join(', ')}`);
      scanned = candidates.length;
      const demand = (a: SupplierProduct, b: SupplierProduct) => (b.meta?.reviews ?? 0) - (a.meta?.reviews ?? 0) || (b.meta?.rating ?? 0) - (a.meta?.rating ?? 0);
      picked = candidates
        .filter((p) => (existingColors?.(p.spu!) ?? 0) < maxColors)
        .filter((p) => !kw.length || kw.every((w) => p.title_src.toLowerCase().includes(w)))
        .filter((p) => !accept || accept({ ...p, supplier_product_id: '' })) // فلتر السعر/التقييم على مستوى المنتج
        .sort(demand)
        .slice(0, filtering ? max * 2 : max);
      if (!picked.length) return { items: [], scanned, matched: 0 };
    }

    // 2) التفاصيل: كل منتج ← حتى maxColors ألوان كمنتجات مستقلة
    const urls = src.isProduct ? src.startUrls : picked.map((p) => ({ url: p.supplier_url }));
    const details = await runActor({ startUrls: urls, maxItems: urls.length, getProductDetails: true, extractReviews: false });
    const out: SupplierProduct[] = [];
    let matched = 0;
    for (const d of details) {
      const variants = splitByColor(d);
      if (!variants.length) continue;
      const room = maxColors - (existingColors?.(variants[0].spu!) ?? 0);
      const ok = variants
        .filter((v) => v.in_stock && (!accept || accept(v)) && (!acceptDetailed || acceptDetailed(v)))
        .slice(0, Math.max(0, room));
      matched += ok.length;
      for (const v of ok) if (out.length < max) out.push(v);
    }
    if (src.isProduct && !details.length) throw new Error('لم يتم العثور على المنتج. تأكد من الرابط (يحتوي على ‎-g-رقم.html‎)');
    return { items: out, scanned: Math.max(scanned, details.length), matched };
  },
  async checkMany(urls) {
    const out = new Map<string, Pick<SupplierProduct, 'cost' | 'in_stock' | 'sizes' | 'images'>>();
    const uniq = [...new Set(urls)];
    if (!uniq.length) return out;
    const items = await runActor({ startUrls: uniq.map((url) => ({ url })), maxItems: uniq.length, getProductDetails: true, extractReviews: false });
    for (const r of items) {
      for (const p of splitByColor(r)) out.set(p.supplier_product_id, { cost: p.cost, in_stock: p.in_stock, sizes: p.sizes, images: p.images });
      // منتج اختفى منه لون ⇒ يُعتبر غير متوفر (يتولاه منطق المزامنة عند عدم وجود المفتاح)
    }
    return out;
  },
  async check(supplierUrl) {
    const items = await runActor({ startUrls: [{ url: supplierUrl }], maxItems: 1, getProductDetails: true, extractReviews: false });
    const p = items.flatMap(splitByColor).find((x) => x.in_stock) ?? items.flatMap(splitByColor)[0];
    return p ? { cost: p.cost, in_stock: p.in_stock } : null;
  },
};
