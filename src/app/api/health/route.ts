import { NextResponse } from 'next/server';
import { getAreas, getCategories, getSettings, isDemo, listStoreProducts } from '@/lib/data';

export const dynamic = 'force-dynamic';

/** فحص سريع للاتصال بقاعدة البيانات — لا يكشف أي مفاتيح */
export async function GET() {
  const checks: Record<string, string> = { mode: isDemo ? 'demo' : 'supabase' };
  const steps: [string, () => Promise<unknown>][] = [
    ['settings', getSettings],
    ['categories', getCategories],
    ['areas', getAreas],
    ['products', () => listStoreProducts()],
  ];
  let ok = true;
  for (const [name, fn] of steps) {
    try {
      const r = await fn();
      checks[name] = Array.isArray(r) ? `ok (${r.length})` : 'ok';
    } catch (e: any) {
      ok = false;
      checks[name] = `error: ${String(e?.message ?? e).slice(0, 300)}`;
    }
  }
  return NextResponse.json({ ok, checks }, { status: ok ? 200 : 500 });
}
