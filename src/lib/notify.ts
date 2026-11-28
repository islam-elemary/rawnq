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

/** محادثات تيليجرام: TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID (أكثر من محادثة مفصولة بفاصلة) */
function telegram() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chats = (process.env.TELEGRAM_CHAT_ID ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return token && chats.length ? { token, chats } : null;
}

export function notifyChannels() {
  // ملخص آمن للإعداد (بدون كشف المفتاح) للتأكد من صحة القيمة في Vercel
  const raw = (process.env.WHATSAPP_NOTIFY ?? '').split(',').map((t) => t.trim()).filter(Boolean);
  const waDetails = raw.map((t) => {
    const [phone = '', key = ''] = t.split(':').map((x) => x.trim());
    const digits = phone.replace(/\D/g, '');
    const problems = [
      !t.includes(':') && 'لا توجد نقطتان (:) بين الرقم والمفتاح',
      !/^20\d{10}$/.test(digits) && !/^\d{10,15}$/.test(digits) && 'الرقم غير صحيح',
      /^0/.test(digits) && 'الرقم يبدأ بصفر — اكتبه بكود الدولة 20 بدون الصفر',
      (!key || /apikey/i.test(key)) && 'المفتاح غير موجود أو ما زال كلمة APIKEY من المثال',
    ].filter(Boolean) as string[];
    return { phone: digits ? `+${digits.slice(0, 4)}•••${digits.slice(-3)}` : '(فارغ)', keyLen: key.length, problems };
  });
  return { whatsapp: targets().length, telegram: telegram()?.chats.length ?? 0, waDetails };
}

export type SendResult = { channel: string; to: string; ok: boolean; error?: string };

/** إشعار فوري لصاحب المتجر على كل القنوات المفعّلة (واتساب + تيليجرام) */
export async function sendOwner(text: string): Promise<SendResult[]> {
  const jobs: Promise<SendResult>[] = [];
  for (const t of targets()) {
    jobs.push((async () => {
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(t.phone)}&apikey=${encodeURIComponent(t.apikey)}&text=${encodeURIComponent(text)}`;
      try {
        const res = await fetch(url, { cache: 'no-store', headers: { 'user-agent': 'Mozilla/5.0 (RawnqStore)' }, signal: AbortSignal.timeout(20000) });
        const body = (await res.text()).slice(0, 300);
        const ok = res.ok && !/error|invalid|not\s+valid|apikey/i.test(body.replace(/<[^>]+>/g, ' ').slice(0, 200)) || /queued|sent/i.test(body);
        if (!ok) console.error('CallMeBot', res.status, body);
        return { channel: 'واتساب', to: t.phone, ok, ...(ok ? {} : { error: `${res.status} ${body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)}` }) };
      } catch (e: any) {
        console.error('CallMeBot', e);
        return { channel: 'واتساب', to: t.phone, ok: false, error: String(e?.message ?? e) };
      }
    })());
  }
  const tg = telegram();
  for (const chat of tg?.chats ?? []) {
    jobs.push((async () => {
      try {
        const res = await fetch(`https://api.telegram.org/bot${tg!.token}/sendMessage`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(15000),
          body: JSON.stringify({ chat_id: chat, text: text.replace(/\*/g, ''), disable_web_page_preview: true }),
        });
        const j: any = await res.json().catch(() => ({}));
        if (!j.ok) console.error('Telegram', res.status, j);
        return { channel: 'تيليجرام', to: chat, ok: !!j.ok, ...(j.ok ? {} : { error: String(j.description ?? res.status) }) };
      } catch (e: any) {
        console.error('Telegram', e);
        return { channel: 'تيليجرام', to: chat, ok: false, error: String(e?.message ?? e) };
      }
    })());
  }
  return Promise.all(jobs);
}

export async function notifyNewOrder(o: Order, siteUrl?: string): Promise<SendResult[]> {
  if (!targets().length && !telegram()) return [{ channel: '-', to: '-', ok: false, error: 'لا توجد قناة إشعارات مفعّلة (WHATSAPP_NOTIFY أو TELEGRAM_*) — أو لم يتم Redeploy بعد إضافتها' }];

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

  return sendOwner(text);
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
