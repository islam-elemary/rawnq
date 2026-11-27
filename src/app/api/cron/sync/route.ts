import { NextResponse } from 'next/server';
import { isDemo, listAllProducts, upsertSupplierProducts } from '@/lib/data';
import { getSupplier } from '@/lib/suppliers';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * تحديث دوري للأسعار والمخزون (يستدعيه Vercel Cron مرة يوميًا في خطة Vercel المجانية — انظر vercel.json).
 * المنتجات النافدة تتوقف عن الظهور تلقائيًا.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (isDemo) return NextResponse.json({ skipped: 'demo mode' });

  const products = (await listAllProducts()).filter((p) => p.active && p.supplier_url).slice(0, 50);
  let updated = 0, failed = 0;
  for (const p of products) {
    try {
      const r = await getSupplier(p.supplier).check(p.supplier_url!);
      const fresh = r ?? { cost: p.cost, in_stock: false };
      await upsertSupplierProducts([{
        supplier: p.supplier, supplier_product_id: p.supplier_product_id!, supplier_url: p.supplier_url!,
        title_src: p.title_ar, cost: fresh.cost, currency: p.currency, images: p.images, colors: p.colors,
        sizes: p.sizes, in_stock: fresh.in_stock,
      }], p.category);
      updated++;
    } catch {
      failed++;
    }
  }
  return NextResponse.json({ checked: products.length, updated, failed });
}
