import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { isDemo } from '@/lib/data';
import { refreshExchangeRate } from '@/lib/fx';

export const dynamic = 'force-dynamic';

/**
 * تحديث سعر الصرف يوميًا من البنك الأهلي المصري (Vercel Cron — vercel.json).
 * مجاني بالكامل (لا يستخدم Apify). المصادقة: CRON_SECRET أو طلب Vercel Cron نفسه.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const url = new URL(req.url);
  const auth = req.headers.get('authorization');
  const ok = secret ? auth === `Bearer ${secret}` || url.searchParams.get('key') === secret : /vercel-cron/i.test(req.headers.get('user-agent') ?? '');
  if (!ok) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (isDemo) return NextResponse.json({ skipped: 'demo mode' });
  try {
    const r = await refreshExchangeRate();
    revalidatePath('/', 'layout');
    return NextResponse.json(r);
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message ?? e).slice(0, 300) }, { status: 500 });
  }
}
