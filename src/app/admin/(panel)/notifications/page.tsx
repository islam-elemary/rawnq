import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { notifyChannels, sendOwner } from '@/lib/notify';
import { siteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

async function sendTest() {
  'use server';
  await requireAdmin();
  const r = await sendOwner(`🔔 إشعار تجريبي من رونق\nهكذا ستصلك الطلبات الجديدة لحظة حدوثها.\n${siteUrl()}/admin/orders`);
  const m = r.length
    ? r.map((x) => `${x.channel} (${x.to}): ${x.ok ? 'تم الإرسال ✓' : `فشل — ${x.error}`}`).join(' | ')
    : 'خطأ: لا توجد قناة إشعارات مفعّلة بعد — اتبع الخطوات بالأسفل';
  redirect(`/admin/notifications?m=${encodeURIComponent(r.some((x) => !x.ok) ? `خطأ: ${m}` : m)}`);
}

/** يكشف رقم محادثتك مع البوت بعد أن ترسل له أي رسالة */
async function findChat() {
  'use server';
  await requireAdmin();
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  let m: string;
  if (!token) m = 'خطأ: أضف TELEGRAM_BOT_TOKEN في Vercel أولاً ثم أعد النشر';
  else {
    try {
      const j: any = await (await fetch(`https://api.telegram.org/bot${token}/getUpdates`, { cache: 'no-store' })).json();
      const chats = new Map<string, string>();
      for (const u of j.result ?? []) { const c = u.message?.chat ?? u.my_chat_member?.chat; if (c) chats.set(String(c.id), c.first_name ?? c.title ?? ''); }
      m = !j.ok ? `خطأ: ${j.description}` : chats.size ? `رقم المحادثة: ${[...chats].map(([id, n]) => `${id} (${n})`).join('، ')} — ضعه في TELEGRAM_CHAT_ID` : 'خطأ: لم أجد رسائل. افتح البوت في تيليجرام واضغط Start أو أرسل له «مرحبا» ثم أعد المحاولة';
    } catch (e: any) { m = `خطأ: ${e?.message}`; }
  }
  redirect(`/admin/notifications?m=${encodeURIComponent(m)}`);
}

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const ch = notifyChannels();
  const Badge = ({ n }: { n: number }) => <span className={`status ${n ? 'st-at_hub' : 'st-refused'}`}>{n ? `مفعّل (${n})` : 'غير مفعّل'}</span>;
  return (
    <>
      <h1 className="kufi">إشعارات الطلبات</h1>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>يصلك إشعار فوري لحظة كل طلب جديد وكل طلب استرجاع، فيه بيانات العميل والمنتجات والإجمالي والربح ورابط الطلب.</p>
      {m && <div className={m.startsWith('خطأ') ? 'error' : 'demo-banner'} role="status">{m}</div>}

      <section className="panel" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div>واتساب: <Badge n={ch.whatsapp} /></div>
        <div>تيليجرام: <Badge n={ch.telegram} /></div>
        <form action={sendTest} style={{ marginInlineStart: 'auto' }}><button className="btn">إرسال إشعار تجريبي الآن</button></form>
      </section>

      <div className="dash-2">
        <section className="panel">
          <h2>تيليجرام (الأسرع والأضمن — مجاني) ⭐</h2>
          <ol style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.9, fontSize: 14 }}>
            <li>في تيليجرام افتح <b dir="ltr">@BotFather</b> واكتب <code>/newbot</code>، اختر اسمًا مثل Rawnq Orders واسم مستخدم ينتهي بـ bot.</li>
            <li>انسخ الـ Token الذي يرسله لك، وأضفه في Vercel باسم <code dir="ltr">TELEGRAM_BOT_TOKEN</code> ثم Redeploy.</li>
            <li>افتح البوت الجديد واضغط <b>Start</b> وأرسل له «مرحبا».</li>
            <li>اضغط الزر بالأسفل ليظهر رقم محادثتك، وأضفه في Vercel باسم <code dir="ltr">TELEGRAM_CHAT_ID</code> ثم Redeploy.</li>
            <li>اضغط «إرسال إشعار تجريبي». لإضافة شخص آخر (مثل المندوب): يرسل للبوت ثم تضيف رقمه بفاصلة.</li>
          </ol>
          <form action={findChat} style={{ marginTop: 10 }}><button className="btn btn-outline btn-sm">اكتشاف رقم المحادثة</button></form>
        </section>
        <section className="panel">
          <h2>واتساب (CallMeBot — مجاني)</h2>
          <ol style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.9, fontSize: 14 }}>
            <li>احفظ الرقم <b dir="ltr">+34 644 66 32 62</b> في هاتفك باسم CallMeBot.</li>
            <li>أرسل له على واتساب: <code dir="ltr">I allow callmebot to send me messages</code></li>
            <li>سيرد عليك برسالة فيها <b>APIKEY</b> (قد يتأخر دقائق).</li>
            <li>في Vercel أضف <code dir="ltr">WHATSAPP_NOTIFY</code> بالقيمة <code dir="ltr">20xxxxxxxxxx:APIKEY</code> (رقمك بكود الدولة بدون +)، ثم Redeploy.</li>
            <li>اضغط «إرسال إشعار تجريبي».</li>
          </ol>
          <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>خدمة مجانية للاستخدام الشخصي وقد تتأخر أحيانًا؛ لذلك ننصح بتفعيل تيليجرام معها.</p>
        </section>
      </div>
    </>
  );
}
