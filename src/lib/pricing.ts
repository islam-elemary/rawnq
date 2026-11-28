import type { Settings } from './types.ts';

export type PriceBreakdown = {
  costEgp: number;
  totalCost: number; // التكلفة الكلية لكل قطعة شاملة كل المصاريف والاحتياطي
  rawPrice: number;
  price: number; // سعر البيع النهائي بعد التقريب
  profit: number;
  marginOnSale: number;
};

/**
 * سعر البيع = التكلفة الكلية ÷ (1 − الهامش) — الهامش محسوب على سعر البيع.
 * كل التكاليف مدمجة في السعر، ولا تظهر للعميل أي رسوم إضافية.
 */
export function priceProduct(cost: number, margin: number, s: Settings, currency = 'USD'): PriceBreakdown {
  if (margin < 0 || margin >= 1) throw new Error('الهامش يجب أن يكون بين 0 و 1');
  // تكلفة بالجنيه مباشرة (متجر المورد المصري أو التكلفة اليدوية) لا تحتاج سعر صرف
  const rate = currency === 'EGP' ? 1 : s.exchange_rate * (1 + s.fx_buffer);
  const costEgp = cost * rate;
  const base =
    costEgp +
    s.intl_shipping_per_item +
    costEgp * s.customs_pct +
    s.packaging_per_item +
    s.local_delivery_per_item;
  const totalCost = base * (1 + s.returns_reserve_pct);
  const rawPrice = totalCost / (1 - margin);
  const price = roundTo9(rawPrice);
  return {
    costEgp: round2(costEgp),
    totalCost: round2(totalCost),
    rawPrice: round2(rawPrice),
    price,
    profit: round2(price - totalCost),
    marginOnSale: price > 0 ? round2((price - totalCost) / price) : 0,
  };
}

/** تقريب لأعلى لأقرب سعر ينتهي بـ 9 (مثل 499، 649). */
export function roundTo9(x: number): number {
  const up = Math.ceil(x);
  const r = Math.ceil((up + 1) / 10) * 10 - 1;
  return r;
}

export function isSellable(price: number, s: Settings): boolean {
  return price >= s.min_sale_price;
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function formatEGP(n: number): string {
  return `${Math.round(n).toLocaleString('en-US')} ج.م`;
}
