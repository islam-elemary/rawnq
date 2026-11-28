'use server';
import { after } from 'next/server';
import { headers } from 'next/headers';
import { createOrder, evaluateCoupon, getOrder } from '@/lib/data';
import { notifyNewOrder } from '@/lib/notify';
import type { NewOrderInput } from '@/lib/types';

export async function placeOrder(input: NewOrderInput): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  try {
    const id = await createOrder(input);
    const h = await headers();
    const host = h.get('x-forwarded-host') ?? h.get('host');
    const site = host ? `https://${host}` : undefined;
    // إشعار واتساب لصاحب المتجر بعد إرسال الرد للعميل (لا يؤخر الطلب)
    after(async () => {
      const o = await getOrder(id);
      if (o) await notifyNewOrder(o, site);
    });
    return { ok: true, id };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? 'حدث خطأ، حاول مرة أخرى' };
  }
}

/** التحقق من كوبون الخصم في السلة (الخادم يعيد التحقق عند إتمام الطلب) */
export async function checkCoupon(code: string, subtotal: number) {
  return evaluateCoupon(code, subtotal);
}
