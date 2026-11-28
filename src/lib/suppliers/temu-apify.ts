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
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    if (res.status === 408 || /timed?[- ]?out/i.test(body)) throw new Error('استغرق السحب من TEMU وقتًا أطول من المسموح — قلل «عدد المنتجات» إلى 10 أو أقل وحاول مرة أخرى');
    if (res.status === 402 || /credit|usage|limit/i.test(body)) throw new Error(`رصيد Apify لا يكفي أو تجاوزت الحد: ${body}`);
    throw new Error(`Apify ${res.status}: ${body}`);
  }
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error(`رد غير متوقع من Apify: ${JSON.stringify(data).slice(0, 200)}`);
  return data.filter((r: any) => !r?.error && !r?.errorMessage);
}

const num = (v: unknown): number =>
  typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v.replace(/[^\d.]/g, '')) || 0 : 0;
const abs = (u: string) => (u.startsWith('//') ? 'https:' + u : u);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
const goodsIdOf = (url: string) => url.match(/-g-(\d+)\.html/)?.[1] ?? url.match(/goods_id=(\d+)/)?.[1] ?? null;
const canonical = (id: string) => `https://www.temu.com/-g-${id}.html`;

/** عملات مربوطة بالدولار (ثابتة) — لغيرها استخدم TEMU_FX_TO_USD */
const FX_TO_USD: Record<string, number> = { SAR: 0.2667, AED: 0.2723, QAR: 0.2747, BHD: 2.6596, OMR: 2.6008, KWD: 3.25, JOD: 1.4104 };

/** السعر بالدولار: الأداة قد تُرجع العملة المحلية للمتجر الإقليمي */
function usdPrice(r: any): number {
  const cur = String(r.currency ?? 'USD').toUpperCase();
  const p = num(r.price ?? r.salePrice ?? r.minPrice);
  if (!p) return 0;
  if (cur === 'USD' || cur === '$') return p;
  const rate = FX_TO_USD[cur] ?? Number(process.env.TEMU_FX_TO_USD ?? 0);
  return rate ? Math.round(p * rate * 100) / 100 : 0;
}

const COLOR_RE = /colou?r|اللون|لون|farbe|couleur|style|pattern/i;
const SIZE_RE = /size|المقاس|مقاس|größe|taille|shoe/i;
const isScalar = (v: unknown) => typeof v === 'string' || typeof v === 'number';

/**
 * يبحث عن قيمة خاصية (لون/مقاس) داخل SKU مهما كانت صيغته:
 * { color: 'Black' } — { specs: [{ specKey:'Color', specValue:'Black' }] } — { attributes: { Color: 'Black' } }
 * — { specText: 'Black, 42' } ... (بحث متداخل حتى 3 مستويات)
 */
function specOf(sku: any, re: RegExp, depth = 0): string | undefined {
  if (!sku || typeof sku !== 'object' || depth > 3) return undefined;
  if (Array.isArray(sku)) {
    for (const s of sku) {
      if (s && typeof s === 'object' && !Array.isArray(s)) {
        const parent = [s.parentName, s.parent_name, s.specKey, s.spec_key, s.attrName, s.propName].find(isScalar);
        const key = parent ?? [s.name, s.key, s.label, s.type, s.title].find(isScalar);
        const val = [s.specValue, s.spec_value, s.value, s.valueName, s.value_name, s.attrValue, s.propValue, s.text, parent != null ? s.name : undefined].find(isScalar);
        if (key != null && val != null && re.test(String(key)) && !looksBad(String(val))) return String(val);
      }
      const v = specOf(s, re, depth + 1);
      if (v) return v;
    }
    return undefined;
  }
  for (const [k, v] of Object.entries(sku)) {
    if (re.test(k) && isScalar(v) && String(v).trim() && !/id$|url$|img|image|thumb/i.test(k) && !looksBad(String(v))) return String(v);
  }
  for (const [k, v] of Object.entries(sku)) {
    if (v && typeof v === 'object' && !/image|img|thumb|price|gallery/i.test(k)) {
      const r = specOf(v, re, depth + 1);
      if (r) return r;
    }
  }
  return undefined;
}

/** خيارات المنتج بصيغة [{ name:'Color', values:[...] }] بدل تركيبات SKU */
function optionLists(r: any): { colors: { name: string; img?: string }[]; sizes: string[] } | null {
  const lists = [r.skus, r.options, r.skuOptions, r.variants, r.specs].filter(Array.isArray) as any[][];
  for (const list of lists) {
    const opts = list.filter((o) => o && Array.isArray(o.values ?? o.options ?? o.items));
    if (!opts.length) continue;
    const vals = (o: any) => (o.values ?? o.options ?? o.items) as any[];
    const label = (v: any) => { const x = String(isScalar(v) ? v : v?.name ?? v?.value ?? v?.specValue ?? v?.text ?? ''); return looksBad(x) ? '' : x; };
    const c = opts.find((o) => COLOR_RE.test(String(o.name ?? o.key ?? o.specKey ?? o.title ?? '')));
    const z = opts.find((o) => SIZE_RE.test(String(o.name ?? o.key ?? o.specKey ?? o.title ?? '')));
    if (!c && !z) continue;
    return {
      colors: c ? vals(c).map((v) => ({ name: label(v), img: isScalar(v) ? undefined : v?.image ?? v?.imageUrl ?? v?.thumbUrl ?? v?.img })).filter((x) => x.name) : [],
      sizes: z ? vals(z).filter((v) => isScalar(v) || v?.inStock !== false && v?.available !== false && v?.soldOut !== true).map(label).filter(Boolean) : [],
    };
  }
  return null;
}

/** آخر محاولة: جدول المواصفات { Color: 'Grey', Size: '40, 41, 42' } */
function specsFallback(r: any): { color?: string; sizes: string[] } | null {
  const sp = r?.specifications;
  if (!sp || typeof sp !== 'object') return null;
  const entries: [string, unknown][] = Array.isArray(sp)
    ? sp.map((x: any) => [String(x?.name ?? x?.key ?? x?.label ?? ''), x?.value ?? x?.values])
    : Object.entries(sp);
  let color: string | undefined; let sizes: string[] = [];
  for (const [k, v] of entries) {
    const val = Array.isArray(v) ? v.map(String) : isScalar(v) ? String(v).split(/\s*[,،/|]\s*/) : [];
    if (!color && COLOR_RE.test(k) && val.length === 1) color = val[0];
    if (!sizes.length && SIZE_RE.test(k) && !/chart|guide|fit|type/i.test(k)) sizes = val.filter(Boolean);
  }
  return color || sizes.length ? { color, sizes } : null;
}

/** "Black / 42" أو "Black, 42" ← لون ومقاس عند غياب الحقول المنفصلة */
const SIZE_TOKEN = String.raw`(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL|\d{1,2}(?:\.\d)?|\d{1,2}-\d{1,2}\s*(?:M|Y|T)|One[- ]?Size)`;
const SIZE_ONLY = new RegExp(`^${SIZE_TOKEN}(?:\\s*\\(?\\s*\\d{1,2}(?:-\\d{1,2})?\\s*\\)?)?$`, 'i');
const COMBINED = new RegExp(`^(.*?\\D)[\\s,/|-]+(${SIZE_TOKEN}(?:\\s*\\(?\\s*\\d{1,2}(?:-\\d{1,2})?\\s*\\)?)?)$`, 'i');
const looksBad = (v?: string) => !v || /^https?:|\/\/|\.(jpe?g|png|webp)/i.test(v) || v.length > 40;
/** "S 4" / "s(4)" ← "S(4)" */
function tidySize(v: string) {
  const m = v.trim().match(/^([a-z0-9.\-]+(?:\s*(?:M|Y|T))?)\s*\(?\s*(\d{1,2}(?:-\d{1,2})?)?\s*\)?$/i);
  if (!m) return v.trim();
  const base = /^[a-z]+$/i.test(m[1]) ? m[1].toUpperCase() : m[1];
  return m[2] && base !== m[2] ? `${base}(${m[2]})` : base;
}
/**
 * تنظيف اللون والمقاس كما يأتيان من TEMU:
 * يحذف بادئة مثل "Option:" ويفصل "Blue S(4)" إلى لون "Blue" ومقاس "S(4)"، ويتجاهل الروابط والقيم الطويلة.
 */
export function cleanVariant(color?: string, size?: string): { color: string; size?: string } {
  let c = looksBad(color) ? '' : String(color).replace(/^[^:：]{1,20}[:：]\s*/, '').trim();
  let z = looksBad(size) ? undefined : String(size).replace(/^[^:：]{1,20}[:：]\s*/, '').trim();
  if (c && (!z || !SIZE_ONLY.test(z))) {
    if (SIZE_ONLY.test(c)) { z = c; c = ''; }
    else { const m = c.match(COMBINED); if (m) { c = m[1].replace(/[\s,/|-]+$/, '').trim(); z = m[2]; } }
  }
  return { color: c, size: z ? tidySize(z) : undefined };
}

function fromText(sku: any): { color?: string; size?: string } {
  const t = [sku?.specText, sku?.spec, sku?.specs, sku?.skuName, sku?.title, sku?.name, sku?.desc].find((x) => typeof x === 'string' && !looksBad(x));
  if (!t) return {};
  const parts = String(t).split(/\s*[\/,|;·]\s*/).filter(Boolean);
  const size = parts.find((p) => /^(\d{1,2}(\.\d)?|XXS|XS|S|M|L|XL|XXL|XXXL|\dXL|\d+-\d+\s*(M|Y|months?|years?)|one[- ]size)$/i.test(p.replace(/^(EU|US|UK)\s*/i, '')));
  const color = parts.find((p) => p !== size);
  return { color, size };
}

type Base = Omit<SupplierProduct, 'supplier_product_id' | 'colors' | 'sizes' | 'cost' | 'in_stock' | 'images'> & { goodsId: string; images: string[]; cost: number; in_stock: boolean };

function base(r: any): Base | null {
  const goodsId = String(r.goodsId ?? r.goods_id ?? r.id ?? goodsIdOf(String(r.productUrl ?? r.url ?? '')) ?? '');
  const title = String(r.title ?? r.name ?? '').trim();
  const cost = usdPrice(r);
  if (!goodsId || !title || !cost) return null;
  // سعر TEMU قبل الخصم (marketPrice) — السعر الأساسي price هو سعر العرض الحالي
  const mp = usdPrice({ price: r.marketPrice ?? r.originalPrice ?? r.listPrice, currency: r.currency });
  const disc = num(r.discountPercentage);
  const listCost = mp > cost ? mp : disc > 0 && disc < 95 ? Math.round((cost / (1 - disc / 100)) * 100) / 100 : undefined;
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
    ...(listCost ? { list_cost: listCost } : {}),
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
  const opts = optionLists(r);
  const skus: any[] = (Array.isArray(r.skus) ? r.skus : Array.isArray(r.skuList) ? r.skuList : Array.isArray(r.variants) ? r.variants : [])
    .filter((x: any) => !(x && Array.isArray(x.values ?? x.options ?? x.items)));
  if (!skus.length) {
    const spec = specsFallback(r);
    if (!opts && !spec) return [{ ...rest, supplier_product_id: goodsId, colors: [], sizes: [] }];
    if (!opts) return [{ ...rest, supplier_product_id: spec!.color ? `${goodsId}-${slug(spec!.color)}` : goodsId, colors: spec!.color ? [{ name: spec!.color, hex: '#c9c2b2' }] : [], sizes: spec!.sizes, meta: { ...rest.meta, color: spec!.color } }];
    // خيارات فقط بدون أسعار لكل تركيبة: كل لون منتج بسعر المنتج وكل المقاسات
    const list = opts.colors.length ? opts.colors : [{ name: '' }];
    return list.map((c: { name: string; img?: string }) => {
      const img = c.img ? abs(String(c.img)) : undefined;
      return {
        ...rest,
        supplier_product_id: c.name ? `${goodsId}-${slug(c.name)}` : goodsId,
        images: img ? [img, ...rest.images.filter((x) => x !== img)] : rest.images,
        colors: c.name ? [{ name: c.name, hex: '#c9c2b2', ...(img ? { image: img } : {}) }] : [],
        sizes: opts.sizes,
        meta: { ...rest.meta, color: c.name || undefined },
      };
    });
  }

  const groups = new Map<string, { sizes: Set<string>; prices: number[]; img?: string; stock: boolean; order: number; sales: number }>();
  skus.forEach((s, i) => {
    const tx = fromText(s);
    const opt = specOf(s, /option|variant|spec|style/i);
    const { color, size } = cleanVariant(specOf(s, COLOR_RE) ?? tx.color ?? opt, specOf(s, SIZE_RE) ?? tx.size);
    const stock = !(s?.stock === 0 || s?.stock === '0' || s?.quantity === 0 || s?.limitQuantity === 0 || s?.stockQuantity === 0 || s?.isOnSale === false || s?.available === false || s?.soldOut === true || s?.inStock === false);
    let p = num(s?.price?.amount ?? s?.price ?? s?.salePrice ?? s?.normalPrice ?? s?.priceUsd ?? s?.normal_price);
    if (p && b.cost && p > b.cost * 20) p = p / 100; // بعض الأدوات تُرجع السعر بالسنت
    const sc = String(s?.currency ?? r.currency ?? 'USD').toUpperCase();
    if (p && sc !== 'USD' && sc !== '$') p = FX_TO_USD[sc] ? Math.round(p * FX_TO_USD[sc] * 100) / 100 : 0;
    const g = groups.get(color) ?? { sizes: new Set<string>(), prices: [], stock: false, order: i, sales: 0 };
    if (size && stock) g.sizes.add(size);
    if (p) g.prices.push(p);
    g.stock ||= stock;
    g.img ??= s?.thumbUrl ?? s?.thumb_url ?? s?.imageUrl ?? s?.image ?? s?.img ?? s?.picture;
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
        ...(b.list_cost ? { list_cost: Math.round(b.list_cost * ((g.prices.length ? Math.min(...g.prices) : b.cost) / b.cost) * 100) / 100 } : {}),
        images: img ? [img, ...rest.images.filter((x) => x !== img)] : rest.images,
        colors,
        sizes: [...g.sizes],
        in_stock: b.in_stock && g.stock,
        meta: { ...rest.meta, color: color || undefined },
      };
    });
}

/**
 * توحيد الرابط: نحذف بادئة الدولة (/sa/ ، /eg-en/ …) وكل المتغيرات بعد ؟
 * لأن أداة السحب تتجاهل المتاجر الإقليمية غير المعروفة وترجع 0 نتائج.
 * النتيجة: رابط الموقع الأمريكي بالدولار مثل https://www.temu.com/baby-sets-o3-1915.html
 */
function toUrl(input: string): { startUrls: { url: string }[]; isProduct: boolean; label: string } {
  const t = input.trim();
  if (/^\d+$/.test(t)) return { startUrls: [{ url: `https://www.temu.com/-o3-${t}.html` }], isProduct: false, label: `قسم ${t}` };
  let u: URL;
  try { u = new URL(t); } catch { throw new Error('الصق رابط قسم أو منتج من TEMU'); }
  if (!/(^|\.)temu\.com$/.test(u.hostname)) throw new Error('هذا ليس رابطًا من temu.com');
  if (/search_result|search_key/.test(u.pathname + u.search)) throw new Error('روابط البحث غير مدعومة في TEMU. افتح قسمًا (مثل فساتين نسائية) وانسخ رابطه — يحتوي على ‎-o3-‎');
  const gid = goodsIdOf(t);
  if (gid) return { startUrls: [{ url: canonical(gid) }], isProduct: true, label: `منتج ${gid}` };
  const last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '');
  const opt = last.match(/^(.*?)-?o3-(\d+)\.html$/);
  if (!opt) throw new Error('الرابط لا يحتوي على رقم قسم (‎-o3-رقم.html‎). افتح القسم في TEMU وانسخ رابطه، أو اكتب رقم القسم فقط مثل 1915');
  const slugPart = /^[a-z0-9-]+$/i.test(opt[1]) ? opt[1] : '';
  return { startUrls: [{ url: `https://www.temu.com/${slugPart ? slugPart + '-' : '-'}o3-${opt[2]}.html` }], isProduct: false, label: `قسم ${opt[2]}` };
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
      const pool = filtering ? Math.min(Math.max(max * 3, 20), 60) : Math.min(max, 60);
      let listing = await runActor({ startUrls: src.startUrls, maxItems: pool, getProductDetails: false, extractReviews: false });
      const id = src.startUrls[0].url.match(/o3-(\d+)\.html/)?.[1];
      if (!listing.length && id && !src.startUrls[0].url.includes('/-o3-')) {
        listing = await runActor({ startUrls: [{ url: `https://www.temu.com/-o3-${id}.html` }], maxItems: pool, getProductDetails: false, extractReviews: false });
      }
      if (!listing.length) throw new Error(`أداة السحب لم ترجع منتجات من ${src.label} (${src.startUrls[0].url}). افتح الرابط في المتصفح وتأكد أنه يعرض منتجات، أو جرّب قسمًا آخر`);
      const candidates = listing.map(fromListing).filter((p): p is SupplierProduct => p !== null);
      if (!candidates.length) throw new Error(`رجعت ${listing.length} نتيجة بصيغة غير متوقعة (العملة: ${listing[0]?.currency ?? '?'}). الحقول: ${Object.keys(listing[0] ?? {}).slice(0, 15).join(', ')}`);
      scanned = candidates.length;
      const demand = (a: SupplierProduct, b: SupplierProduct) => (b.meta?.reviews ?? 0) - (a.meta?.reviews ?? 0) || (b.meta?.rating ?? 0) - (a.meta?.rating ?? 0);
      picked = candidates
        .filter((p) => (existingColors?.(p.spu!) ?? 0) < maxColors)
        .filter((p) => !kw.length || kw.every((w) => p.title_src.toLowerCase().includes(w)))
        .filter((p) => !accept || accept({ ...p, supplier_product_id: '' })) // فلتر السعر/التقييم على مستوى المنتج
        .sort(demand)
        .slice(0, Math.min(filtering ? Math.ceil(max * 1.5) : max, 25));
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
    const out = new Map<string, Pick<SupplierProduct, 'cost' | 'in_stock' | 'sizes' | 'images' | 'list_cost' | 'currency'>>();
    const uniq = [...new Set(urls)];
    if (!uniq.length) return out;
    const items = await runActor({ startUrls: uniq.map((url) => ({ url })), maxItems: uniq.length, getProductDetails: true, extractReviews: false });
    for (const r of items) {
      for (const p of splitByColor(r)) out.set(p.supplier_product_id, { cost: p.cost, currency: p.currency, list_cost: p.list_cost, in_stock: p.in_stock, sizes: p.sizes, images: p.images });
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

/** للتشخيص من لوحة الإدارة: يرجع البيانات الخام لمنتج واحد */
export async function temuRaw(url: string): Promise<any> {
  const src = /-g-\d+\.html/.test(url) ? canonical(goodsIdOf(url)!) : url;
  const rows = await runActor({ startUrls: [{ url: src }], maxItems: 1, getProductDetails: true, extractReviews: false });
  return rows[0] ?? null;
}
export const temuParse = splitByColor;
