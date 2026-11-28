import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceProduct, roundTo9, isSellable } from './pricing.ts';
import type { Settings } from './types.ts';

const zero: Settings = {
  exchange_rate: 1,
  fx_buffer: 0,
  intl_shipping_per_item: 0,
  customs_pct: 0,
  packaging_per_item: 0,
  local_delivery_per_item: 0,
  returns_reserve_pct: 0,
  min_sale_price: 100,
  price_alert_pct: 0.05,
};

test('الهامش على سعر البيع: تكلفة 400 وهامش 20% = 500 قبل التقريب', () => {
  const r = priceProduct(400, 0.2, zero);
  assert.equal(r.rawPrice, 500);
  assert.equal(r.price, 509);
});

test('التقريب ينتهي دائمًا بـ 9 ولا يقل عن السعر', () => {
  assert.equal(roundTo9(489), 489);
  assert.equal(roundTo9(489.2), 499);
  assert.equal(roundTo9(490), 499);
  assert.equal(roundTo9(500), 509);
  for (const x of [101.5, 233, 999.01, 1000]) {
    const r = roundTo9(x);
    assert.ok(r >= x);
    assert.equal(r % 10, 9);
  }
});

test('كل التكاليف تدخل في السعر', () => {
  const s: Settings = {
    ...zero,
    exchange_rate: 50,
    fx_buffer: 0.04,
    intl_shipping_per_item: 30,
    customs_pct: 0.1,
    packaging_per_item: 5,
    local_delivery_per_item: 15,
    returns_reserve_pct: 0.05,
  };
  const r = priceProduct(10, 0.3, s);
  // 10 × 52 = 520 ؛ + 30 + 52 + 5 + 15 = 622 ؛ × 1.05 = 653.1 ؛ ÷ 0.7 = 933
  assert.equal(r.costEgp, 520);
  assert.equal(r.totalCost, 653.1);
  assert.equal(r.rawPrice, 933);
  assert.equal(r.price, 939);
  assert.ok(r.marginOnSale >= 0.3);
});

test('الحد الأدنى لسعر البيع', () => {
  assert.equal(isSellable(99, zero), false);
  assert.equal(isSellable(100, zero), true);
});

test('EGP cost skips exchange rate', () => {
  const s = { exchange_rate: 50, fx_buffer: 0.1, intl_shipping_per_item: 0, customs_pct: 0, packaging_per_item: 0, local_delivery_per_item: 0, returns_reserve_pct: 0, min_sale_price: 0, price_alert_pct: 0 };
  const r = priceProduct(500, 0.2, s, 'EGP');
  assert.equal(r.costEgp, 500);
  assert.equal(r.totalCost, 500);
});
