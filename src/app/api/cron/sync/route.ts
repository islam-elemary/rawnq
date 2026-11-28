import { NextResponse } from 'next/server';
import { isDemo } from '@/lib/data';
import { syncBatch } from '@/lib/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * تحديث الأسعار والتوفر من المورد.
 * - Vercel Cron مرة يوميًا (vercel.json)، و/أو خدمة مجانية مثل cron-job.org كل بضع ساعات.
 * - المصادقة: ترويسة Authorization: Bearer CRON_SECRET أو ‎?key=CRON_SECRET‎
 * - ‎?n=30‎ لتحديد عدد المنتجات في الدفعة (الافتراضي SYNC_BATCH أو 20).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const url = new URL(req.url);
  const ok = !!secret && (req.headers.get('authorization') === `Bearer ${secret}` || url.searchParams.get('key') === secret);
  if (!ok) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (isDemo) return NextResponse.json({ skipped: 'demo mode' });
  const n = Math.min(100, Math.max(1, Number(url.searchParams.get('n')) || Number(process.env.SYNC_BATCH) || 20));
  try {
    return NextResponse.json(await syncBatch(n));
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message ?? e).slice(0, 300) }, { status: 500 });
  }
}
