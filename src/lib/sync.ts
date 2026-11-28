import { isSizeValue } from './variants.ts';
import 'server-only';
import { applySync, productsToSync } from './data.ts';
import { getSupplier } from './suppliers/index.ts';

/**
 * تحديث الأسعار والتوفر من المورد على دفعات: كل مرة يُفحص أقدم N منتج تحديثًا.
 * التكلفة تقريبًا: سنت واحد لكل منتج يُفحص (أداة Apify — سحب التفاصيل).
 */
export async function syncBatch(limit = Number(process.env.SYNC_BATCH) || 20) {
  const products = await productsToSync(limit);
  const bySupplier = new Map<string, typeof products>();
  for (const p of products) {
    if (!bySupplier.has(p.supplier)) bySupplier.set(p.supplier, []);
    bySupplier.get(p.supplier)!.push(p);
  }
  let checked = 0, priceChanged = 0, outOfStock = 0, backInStock = 0, missing = 0;
  const changes: string[] = [];
  for (const [sid, list] of bySupplier) {
    const sup = getSupplier(sid);
    if (!sup.checkMany) continue;
    const res = await sup.checkMany(list.map((p) => p.supplier_url!).filter(Boolean));
    for (const p of list) {
      checked++;
      const r = res.get(p.supplier_product_id ?? '');
      if (!r) { missing++; await applySync(p.id, {}); continue; } // لم يرجع: نؤجله دون تغيير التوفر
      if (Math.abs(r.cost - p.cost) > 0.009) { priceChanged++; changes.push(`${p.title_ar}: ${p.cost} ← ${r.cost}`); }
      if (p.in_stock && !r.in_stock) outOfStock++;
      if (!p.in_stock && r.in_stock) backInStock++;
      await applySync(p.id, { cost: r.cost, currency: r.currency, list_cost: r.list_cost ?? null, in_stock: r.in_stock, ...(r.sizes.filter(isSizeValue).length || !r.in_stock ? { sizes: r.sizes.filter(isSizeValue) } : {}), ...(r.images.length ? { images: r.images } : {}) });
    }
  }
  return { checked, priceChanged, outOfStock, backInStock, missing, changes: changes.slice(0, 20) };
}
