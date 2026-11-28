'use server';
import { after } from 'next/server';
import { headers } from 'next/headers';
import { createOrder, evaluateCoupon, getOrder, logOrderEvent, normPhone, upsertCustomer } from '@/lib/data';
import { signInCustomer } from '@/lib/customer';
import { notifyNewOrder } from '@/lib/notify';
import type { NewOrderInput } from '@/lib/types';

export async function placeOrder(input: NewOrderInput): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  try {
    const id = await createOrder(input);
    // كل طلب يفتح حساب العميل تلقائيًا (بالاسم ورقم الواتساب) لمتابعة طلباته والاسترجاع
    const phone = normPhone(input.phone);
    if (phone) { await upsertCustomer(phone, input.customer_name); await signInCustomer(phone); }
    const h = await headers();
    const host = h.get('x-forwarded-host') ?? h.get('host');
    const site = host ? `https://${host}` : undefined;
    // إشعار واتساب لصاحب المتجر بعد إرسال الرد للعميل (لا يؤخر الطلب)
    after(async () => {
      const o = await getOrder(id);
      if (!o) return;
      try {
        const r = await notifyNewOrder(o, site);
        // نسجل نتيجة الإشعار لتظهر في صفحة «الإشعارات» بلوحة الإدارة
        await logOrderEvent(id, r.every((x) => x.ok) ? 'notify_ok' : `notify_fail: ${r.filter((x) => !x.ok).map((x) => `${x.channel} ${x.error}`).join(' | ')}`.slice(0, 300));
      } catch (e: any) {
        await logOrderEvent(id, `notify_fail: ${String(e?.message ?? e)}`.slice(0, 300));
      }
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
