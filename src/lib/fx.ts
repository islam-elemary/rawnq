import 'server-only';

import { getSettings, updateSettings } from './data.ts';

/**
 * سعر الدولار مقابل الجنيه من البنك الأهلي المصري.
 * موقع البنك يحجب الطلبات الآلية، لذلك نقرأ أسعار البنك الأهلي المنشورة على ta3weem.com
 * (تُحدَّث من البنك عدة مرات يوميًا). عند تعذّرها نستخدم سعر السوق العالمي كاحتياطي ونوضح ذلك.
 * نستخدم سعر **البيع** (ما يدفعه المشتري للدولار) لأنه الأقرب لتكلفة الشراء الفعلية.
 */
export type FxQuote = { buy: number; sell: number; source: string; official: boolean };

const UA = { 'user-agent': 'Mozilla/5.0 (compatible; RawnqBot/1.0; +https://rawnq.com)', 'accept-language': 'en' };
const valid = (n: number) => Number.isFinite(n) && n > 10 && n < 500;

/** يقرأ صف الدولار من صفحة أسعار البنك الأهلي (شراء ثم بيع) */
export function parseNbeHtml(html: string): { buy: number; sell: number } | null {
  // نجرّب كل موضع يذكر الدولار (قد يظهر في القوائم قبل الجدول) ونأخذ أول زوج شراء/بيع منطقي
  for (const m of html.matchAll(/USD-EGP|US\s*Dollar|الدولار الأمريكي/gi)) {
    const text = html.slice(m.index!, m.index! + 1500).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
    const nums = [...text.matchAll(/(?<![\d.])(\d{2,3}\.\d{1,4})(?![\d.])/g)].map((x) => +x[1]).filter(valid);
    if (nums.length < 2) continue;
    const buy = Math.min(nums[0], nums[1]), sell = Math.max(nums[0], nums[1]);
    if (sell - buy < sell * 0.05) return { buy, sell }; // الفرق بين الشراء والبيع صغير دائمًا
  }
  return null;
}

async function fromNbeBoard(): Promise<FxQuote> {
  const url = process.env.FX_NBE_URL || 'https://ta3weem.com/en/banks/national-bank-of-egypt-nbe';
  const res = await fetch(url, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const q = parseNbeHtml(await res.text());
  if (!q) throw new Error('لم يُعثر على سعر الدولار في الصفحة');
  return { ...q, source: 'البنك الأهلي المصري', official: true };
}

async function fromMarket(): Promise<FxQuote> {
  const res = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  const j: any = await res.json();
  const r = +j?.rates?.EGP;
  if (!valid(r)) throw new Error('سعر غير صالح');
  return { buy: r, sell: r, source: 'سعر السوق (احتياطي — تعذّر الوصول لأسعار البنك الأهلي)', official: false };
}

export async function fetchUsdEgp(): Promise<FxQuote> {
  const errors: string[] = [];
  try { return await fromNbeBoard(); } catch (e: any) { errors.push(`البنك الأهلي: ${e?.message}`); }
  try { return await fromMarket(); } catch (e: any) { errors.push(`السوق: ${e?.message}`); }
  throw new Error(`تعذّر جلب سعر الصرف — ${errors.join(' | ')}`);
}

/**
 * يحدّث سعر الصرف في الإعدادات (كل الأسعار في المتجر تُحسب منه لحظيًا).
 * حماية: التحديث التلقائي يرفض أي قفزة أكبر من 15% عن السعر الحالي (غالبًا خطأ في المصدر).
 */
export async function refreshExchangeRate(opts: { manual?: boolean } = {}) {
  const s = await getSettings();
  if (!opts.manual && s.fx_auto === false) return { skipped: 'التحديث التلقائي متوقف' };
  const q = await fetchUsdEgp();
  const old = s.exchange_rate;
  const jump = old ? Math.abs(q.sell - old) / old : 0;
  if (!opts.manual && jump > 0.15) throw new Error(`تم رفض التحديث: السعر الجديد ${q.sell} يختلف ${Math.round(jump * 100)}% عن الحالي ${old} — راجعه وحدّثه يدويًا`);
  const rate = Math.round(q.sell * 100) / 100;
  const meta = { fx_buy: q.buy, fx_sell: q.sell, fx_source: q.source, fx_updated_at: new Date().toISOString() };
  try {
    await updateSettings({ exchange_rate: rate, ...meta });
  } catch {
    await updateSettings({ exchange_rate: rate }); // قبل تشغيل migration-008
  }
  return { old, rate, ...q };
}
