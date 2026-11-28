import { colorHex, isColorName } from './colors.ts';
import type { Color } from './types.ts';

/** هل القيمة مقاس حقيقي؟ (حروف المقاسات، أرقام، أعمار، مقاس واحد...) */
export function isSizeValue(v: string): boolean {
  const s = v.trim().replace(/^(EU|US|UK|CN|AU)\s*/i, '');
  if (!s || s.length > 24 || /https?:|\.(jpe?g|png|webp)/i.test(s)) return false;
  return /^(XXS|XS|S|M|L|XL|XXL|XXXL|[2-9]XL|[0-9]X|0X)(\s*\(?[\d\-/. ]*\)?)?(\s*(plus|petite|tall))?$/i.test(s)
    || /^(S|M|L|XL)\s*[/-]\s*(M|L|XL|XXL)$/i.test(s)
    || /^\d{1,3}(\.\d)?(\s*\(?[\d\-/. a-z]*\)?)?$/i.test(s)
    || /^\d{1,2}\s*-\s*\d{1,2}\s*(M|Y|T|Yrs?|Years?|Months?|شهر|سنة|سنوات)?$/i.test(s)
    || /^\d{1,2}\s*(M|Y|T|Yrs?|Years?|Months?|شهر|سنة|سنوات)$/i.test(s)
    || /^(W\d{2}\s*L\d{2}|\d{2}\s*[x×]\s*\d{2})$/i.test(s)
    || /^(one[\s-]?size|free[\s-]?size|onesize|os|مقاس واحد|فري سايز|standard|regular)$/i.test(s)
    || /^(صغير|وسط|كبير|كبير جدا)$/.test(s);
}

const GENERIC_COLOR = /^(multi[\s-]?colou?r|as\s+(shown|picture)|متعدد الألوان|كما في الصورة|default|one\s*colou?r)$/i;

/**
 * يمنع أخطاء المورد في المتغيرات قبل الحفظ:
 * - ألوان مكتوبة في خانة المقاس ⇒ تُنقل إلى الألوان.
 * - روابط صور أو نصوص طويلة في المقاسات ⇒ تُحذف.
 * - قيم ليست مقاسات ولا ألوان (نادرًا) ⇒ تُحذف مع تنبيه.
 */
export function sanitizeVariants<T extends { colors: Color[]; sizes: string[]; title_ar?: string; title_src?: string }>(p: T): { product: T; fixed: string | null } {
  const sizes = [...new Set((p.sizes ?? []).map((s) => String(s).trim()).filter(Boolean))];
  const real = sizes.filter(isSizeValue);
  const colorish = sizes.filter((s) => !isSizeValue(s) && isColorName(s));
  const junk = sizes.filter((s) => !isSizeValue(s) && !isColorName(s));
  if (!colorish.length && !junk.length) return { product: { ...p, sizes }, fixed: null };

  let colors = p.colors ?? [];
  const notes: string[] = [];
  if (colorish.length) {
    const generic = !colors.length || (colors.length === 1 && GENERIC_COLOR.test(colors[0].name.trim()));
    if (generic) {
      colors = colorish.map((name) => ({ name, hex: colorHex(name) })); // صورة واحدة لكل الألوان ⇒ نعرض دوائر الألوان
    } else {
      const have = new Set(colors.map((c) => c.name.toLowerCase()));
      colors = [...colors, ...colorish.filter((n) => !have.has(n.toLowerCase())).map((name) => ({ name, hex: colorHex(name) }))];
    }
    notes.push(`نُقلت ${colorish.length} ألوان من خانة المقاس إلى الألوان`);
  }
  if (junk.length) notes.push(`حُذفت قيم غير صالحة من المقاسات: ${junk.slice(0, 3).join('، ')}`);
  // إزالة " — Multicolor" من العنوان إن صار للمنتج ألوان حقيقية
  const strip = (t?: string) => (t && colorish.length ? t.replace(/\s*[—-]\s*(multi[\s-]?colou?r|متعدد الألوان)\s*$/i, '') : t);
  return {
    product: { ...p, colors, sizes: real, ...(p.title_ar ? { title_ar: strip(p.title_ar) } : {}), ...(p.title_src ? { title_src: strip(p.title_src) } : {}) },
    fixed: notes.join('، '),
  };
}
