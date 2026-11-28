/** تحويل اسم اللون (عربي أو إنجليزي) إلى درجة لون للعرض */
const MAP: [RegExp, string][] = [
  [/off[\s-]?white|ivory|cream|كريمي|أوف وايت|عاجي/i, '#f3ecdc'],
  [/white|أبيض|ابيض/i, '#ffffff'],
  [/black|أسود|اسود/i, '#1b1b1b'],
  [/navy|كحلي/i, '#1f2a44'],
  [/sky|baby blue|light blue|سماوي|لبني/i, '#8cc8ec'],
  [/blue|أزرق|ازرق/i, '#2f5fae'],
  [/burgundy|wine|maroon|claret|نبيتي|خمري|عنابي/i, '#6d1a2b'],
  [/teal|turquoise|تركواز|فيروزي/i, '#1f8a8a'],
  [/coral|peach|خوخي/i, '#f08a6c'],
  [/rust|brick|طوبي/i, '#a4471f'],
  [/\btan\b|taupe|mocha|champagne|شامبين/i, '#b59a7a'],
  [/red|أحمر|احمر/i, '#c0262d'],
  [/hot pink|fuchsia|فوشيا/i, '#d63384'],
  [/pink|rose|وردي|بمبي|روز/i, '#f2a7bf'],
  [/purple|violet|lilac|lavender|بنفسجي|موف|ليلكي/i, '#8a63b8'],
  [/olive|army|زيتي/i, '#6b6b3a'],
  [/mint|نعناعي/i, '#a8e0c8'],
  [/green|أخضر|اخضر/i, '#2e8b57'],
  [/khaki|كاكي/i, '#b9a77a'],
  [/beige|apricot|nude|بيج|مشمشي/i, '#d9c3a0'],
  [/camel|جملي/i, '#c19a6b'],
  [/coffee|chocolate|brown|بني|شوكولات/i, '#6f4a2f'],
  [/mustard|خردلي/i, '#d1a032'],
  [/yellow|أصفر|اصفر/i, '#f2cf3a'],
  [/orange|برتقالي/i, '#e8792b'],
  [/silver|فضي/i, '#c0c0c0'],
  [/gold|ذهبي/i, '#c9a24b'],
  [/dark gr[ae]y|charcoal|رمادي غامق|فحمي/i, '#4a4a4a'],
  [/gr[ae]y|رمادي/i, '#9aa3ab'],
];

export function colorHex(name: string, fallback = '#c9c2b2'): string {
  if (/multi|colorful|متعدد|ملون/i.test(name)) return 'conic-gradient(#e8792b,#f2cf3a,#2e8b57,#2f5fae,#8a63b8,#e8792b)';
  for (const [re, hex] of MAP) if (re.test(name)) return hex;
  return fallback;
}

/** هل النص اسم لون/نقشة (وليس مقاسًا)؟ */
export function isColorName(name: string): boolean {
  const n = name.trim();
  if (!n || n.length > 30) return false;
  if (MAP.some(([re]) => re.test(n))) return true;
  return /multi[\s-]?colou?r|متعدد الألوان|ملون|leopard|نمري|floral|ورد|plaid|كاروه|stripe|مقلم|print|مطبوع|camo|تمويه|transparent|شفاف|clear|nude|as\s+(shown|picture)|كما في الصورة/i.test(n);
}
