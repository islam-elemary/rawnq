'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { verifyOrderToken } from '@/lib/auth';
import { submitReview } from '@/lib/data';

export async function reviewAction(fd: FormData) {
  const id = Number(fd.get('order'));
  const t = String(fd.get('t') ?? '');
  const back = (q: string) => redirect(`/track/${id}?t=${encodeURIComponent(t)}&${q}#review`);
  if (!(await verifyOrderToken(id, t))) back('e=' + encodeURIComponent('رابط غير صالح'));
  let res: Awaited<ReturnType<typeof submitReview>> | null = null;
  try {
    res = await submitReview({
      orderId: id,
      productId: String(fd.get('product') ?? ''),
      rating: Number(fd.get('rating')),
      comment: String(fd.get('comment') ?? ''),
    });
  } catch (e: any) {
    back('e=' + encodeURIComponent(e?.message ?? 'حدث خطأ'));
  }
  revalidatePath('/', 'layout');
  back(`ok=1&coupon=${res!.coupon}`);
}
