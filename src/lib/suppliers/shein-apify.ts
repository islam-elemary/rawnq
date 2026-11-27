import type { SupplierAdapter, SupplierProduct } from './types.ts';

/**
 * مورد SHEIN عبر خدمة Apify.
 * يحتاج APIFY_TOKEN و APIFY_SHEIN_ACTOR (معرّف أداة السحب على Apify).
 * أسماء الحقول تختلف بين أدوات السحب، لذلك نقرأها بمرونة في normalize().
 */
const BASE = 'https://api.apify.com/v2';

async function runActor(input: Record<string, unknown>): Promise<any[]> {
  const token = process.env.APIFY_TOKEN;
  const actor = process.env.APIFY_SHEIN_ACTOR;
  if (!token || !actor) throw new Error('إعدادات Apify غير موجودة (APIFY_TOKEN / APIFY_SHEIN_ACTOR)');
  const res = await fetch(
    `${BASE}/acts/${encodeURIComponent(actor.replace('/', '~'))}/run-sync-get-dataset-items?token=${token}`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input), cache: 'no-store' },
  );
  if (!res.ok) throw new Error(`Apify ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

function num(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return parseFloat(v.replace(/[^\d.]/g, '')) || 0;
  if (v && typeof v === 'object' && 'amount' in (v as any)) return num((v as any).amount);
  return 0;
}

function normalize(r: any): SupplierProduct | null {
  const id = String(r.goodsId ?? r.goods_id ?? r.productId ?? r.id ?? r.sku ?? '');
  const url = r.productUrl ?? r.url ?? r.link ?? '';
  const title = r.title ?? r.name ?? r.goods_name ?? '';
  const cost = num(r.price ?? r.salePrice ?? r.sale_price ?? r.retailPrice);
  if (!id || !title || !cost) return null;
  const imgs: string[] = [r.imageUrls, r.images, r.gallery, r.imageUrl ? [r.imageUrl] : null]
    .find((a) => Array.isArray(a) && a.length) ?? [];
  const colorsRaw = r.colors ?? r.colorOptions ?? [];
  const sizesRaw = r.sizes ?? r.sizeOptions ?? r.variants?.map((v: any) => v.size) ?? [];
  return {
    supplier: 'shein',
    supplier_product_id: id,
    supplier_url: url,
    title_src: title,
    cost,
    currency: r.currency ?? 'USD',
    images: imgs.map((i: any) => (typeof i === 'string' ? i : i?.url)).filter(Boolean).map((u: string) => (u.startsWith('//') ? 'https:' + u : u)),
    colors: (Array.isArray(colorsRaw) ? colorsRaw : [])
      .map((c: any) => (typeof c === 'string' ? { name: c, hex: '#cccccc' } : { name: c.name ?? c.color ?? '', hex: c.hex ?? '#cccccc' }))
      .filter((c: any) => c.name),
    sizes: (Array.isArray(sizesRaw) ? sizesRaw : []).map((s: any) => (typeof s === 'string' ? s : s?.name)).filter(Boolean),
    in_stock: r.inStock ?? r.in_stock ?? r.stock !== 0,
  };
}

export const sheinApify: SupplierAdapter = {
  id: 'shein',
  name: 'SHEIN',
  async importFrom({ url, keyword, max }) {
    const items = await runActor({
      ...(url ? { startUrls: [{ url }], urls: [url] } : {}),
      ...(keyword ? { searchTerms: [keyword], keyword, query: keyword } : {}),
      maxItems: max,
      maxProducts: max,
    });
    return items.map(normalize).filter((p): p is SupplierProduct => p !== null);
  },
  async check(supplierUrl) {
    const items = await runActor({ startUrls: [{ url: supplierUrl }], urls: [supplierUrl], maxItems: 1 });
    const p = items.map(normalize).find(Boolean);
    return p ? { cost: p.cost, in_stock: p.in_stock } : null;
  },
};
