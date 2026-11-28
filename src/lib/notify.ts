import 'server-only';
import { formatEGP } from './pricing.ts';
import { PAYMENT_LABELS } from './policy.ts';
import type { Order } from './types.ts';

/**
 * إشعار واتساب لصاحب المتجر عند كل طلب جديد عبر CallMeBot (مجاني للاستخدام الشخصي).
 * WHATSAPP_NOTIFY = "201xxxxxxxxx:APIKEY" — ويمكن أكثر من رقم مفصولة بفاصلة.
 */
function targets() {
  return (process.env.WHATSAPP_NOTIFY ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      const [phone, apikey] = t.split(':').map((x) => x.trim());
      return { phone: phone.startsWith('+') ? phone : `+${phone}`, apikey };
    })
    .filter((t) => t.phone.length > 5 && t.apikey);
}

/** رسالة واتساب لصاحب المتجر */
export async function sendOwner(text: string) {
  await Promise.all(
    targets().map(async (t) => {
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(t.phone)}&apikey=${encodeURIComponent(t.apikey)}&text=${encodeURIComponent(text)}`;
      try {
        const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
        if (!res.ok) console.error('CallMeBot', res.status, (await res.text()).slice(0, 200));
      } catch (e) {
        console.error('CallMeBot', e);
      }
    }),
  );
}

export async function notifyNewOrder(o: Order, siteUrl?: string) {
  if (!targets().length) return;

  const fee = o.shipping_fee ?? 0;
  const lines = [
    `🛍️ *طلب جديد #${o.id}* — رونق`,
    `👤 ${o.customer_name} — ${o.phone}`,
    `📍 ${o.area} — ${o.address}`,
    '',
    ...o.items.map((i) => `• ${i.qty}× ${i.title}${[i.color, i.size].filter(Boolean).length ? ` (${[i.color, i.size].filter(Boolean).join(' · ')})` : ''} — ${formatEGP(i.unit_price)}`),
    '',
    o.coupon_code ? `🏷️ كوبون ${o.coupon_code}: -${formatEGP(o.discount ?? 0)}` : '',
    `المنتجات: ${formatEGP(o.total)}`,
    `التوصيل: ${o.free_shipping ? 'مجاني' : formatEGP(fee)}`,
    `*الإجمالي: ${formatEGP(o.total + fee)}*`,
    o.payment_method ? `💳 ${PAYMENT_LABELS[o.payment_method]} — المقدّم المطلوب: ${formatEGP(o.deposit ?? 0)}` : '',
    `💰 الربح المتوقع: ${formatEGP(o.total - o.total_cost)}`,
    o.notes ? `📝 ${o.notes}` : '',
    siteUrl ? `\n${siteUrl}/admin/orders?s=pending_confirmation` : '',
  ].filter((l) => l !== '');
  const text = lines.join('\n');

  await sendOwner(text);
}

export async function notifyReturn(r: { id: number; order_id: number; title: string; qty: number; kind: string; reason: string; note: string | null; phone: string }, name: string, siteUrl?: string) {
  await sendOwner([
    `↩️ *طلب ${r.kind === 'exchange' ? 'استبدال' : 'استرجاع'} #${r.id}* — رونق`,
    `👤 ${name} — ${r.phone}`,
    `🧾 طلب رقم ${r.order_id}: ${r.qty}× ${r.title}`,
    `السبب: ${r.reason}${r.note ? ` — ${r.note}` : ''}`,
    siteUrl ? `\n${siteUrl}/admin/returns` : '',
  ].filter(Boolean).join('\n'));
}
