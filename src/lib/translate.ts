import 'server-only';
import type { Color } from './types.ts';

/**
 * ترجمة أسماء المنتجات والألوان إلى العربية، مع حذف اسم المورد وأي علامة تجارية.
 * تستخدم Claude API (ANTHROPIC_API_KEY). بدون المفتاح: تنظيف الاسم من اسم المورد فقط.
 */

const SUPPLIER_WORDS = /\b(temu|shein|she\s*in|sheglam|romwe|emery\s*rose|dazy|cuccoo|motf|forever\s*21|lune)\b|شي\s*إ?ا?ن|تيمو/gi;

export function stripSupplier(text: string): string {
  return text.replace(SUPPLIER_WORDS, '').replace(/\s{2,}/g, ' ').replace(/^[\s,،\-|]+|[\s,،\-|]+$/g, '').trim();
}

export const hasArabic = (s: string) => /[؀-ۿ]/.test(s);
export const needsTranslation = (title: string, colors: Color[]) =>
  !hasArabic(title) || colors.some((c) => c.name && !hasArabic(c.name));

type Item = { title: string; colors: string[] };
type Out = { title: string; colors: string[] };

const PROMPT = `أنت محرر منتجات لمتجر أزياء مصري اسمه "رونق".
لكل منتج في القائمة اكتب:
- "t": اسمًا عربيًا تسويقيًا قصيرًا وواضحًا (من 3 إلى 9 كلمات، بحد أقصى 60 حرفًا) يصف نوع القطعة وأهم ميزة فيها.
- "c": ترجمة أسماء الألوان إلى العربية بنفس الترتيب.
قواعد صارمة:
- لا تذكر أبدًا اسم أي مورد أو متجر أو علامة تجارية (مثل SHEIN أو أي اسم ماركة)، ولا كلمات مثل "مستورد" أو "أصلي".
- لا تذكر الأسعار أو الشحن، ولا تستخدم رموزًا تعبيرية.
- استخدم عربية فصحى بسيطة يفهمها العميل المصري، والمقاسات تبقى كما هي.
أعد مصفوفة JSON فقط بنفس عدد المنتجات وترتيبها، بالشكل: [{"t":"...","c":["..."]}]`;

async function callClaude(items: Item[]): Promise<Out[] | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: process.env.TRANSLATE_MODEL || 'claude-haiku-5-5',
      max_tokens: 4000,
      system: PROMPT,
      messages: [{ role: 'user', content: JSON.stringify(items.map((i) => ({ title: i.title, colors: i.colors }))) }],
    }),
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    if (res.status === 401) throw new Error('مفتاح ANTHROPIC_API_KEY غير صحيح');
    if (/credit|balance|billing/i.test(body)) throw new Error('رصيد Claude Console غير كافٍ — اشحن رصيدًا من Billing');
    if (res.status === 404 || /model/i.test(body)) throw new Error(`اسم النموذج غير متاح: ${body.slice(0, 120)}`);
    throw new Error(`${res.status} ${body.slice(0, 150)}`);
  }
  const data = await res.json();
  const text: string = (data.content ?? []).map((b: any) => b.text ?? '').join('');
  const json = text.slice(text.indexOf('['), text.lastIndexOf(']') + 1);
  const arr = JSON.parse(json) as { t?: string; c?: string[] }[];
  if (!Array.isArray(arr) || arr.length !== items.length) throw new Error('الترجمة: عدد النتائج غير مطابق');
  return arr.map((r, i) => ({
    title: stripSupplier(String(r.t ?? '')) || stripSupplier(items[i].title),
    colors: items[i].colors.map((c, j) => stripSupplier(String(r.c?.[j] ?? c)) || c),
  }));
}

/** يترجم على دفعات من 20 منتجًا؛ عند أي فشل يرجع الاسم الأصلي بعد حذف اسم المورد */
/** آخر خطأ ترجمة (يُعرض للإدارة في رسالة الاستيراد) */
export let lastTranslateError: string | null = null;

export async function translateItems(items: Item[]): Promise<Out[]> {
  lastTranslateError = null;
  const out: Out[] = [];
  for (let i = 0; i < items.length; i += 20) {
    const batch = items.slice(i, i + 20);
    let tr: Out[] | null = null;
    try {
      tr = await callClaude(batch);
    } catch (e: any) {
      console.error(e);
      lastTranslateError = String(e?.message ?? e).slice(0, 220);
    }
    out.push(...(tr ?? batch.map((b) => ({ title: stripSupplier(b.title), colors: b.colors }))));
  }
  return out;
}

export const translationEnabled = () => !!process.env.ANTHROPIC_API_KEY;
