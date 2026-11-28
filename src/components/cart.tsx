'use client';
import { createContext, useContext, useEffect, useState } from 'react';

export type CartLine = {
  key: string;
  product_id: string;
  title: string;
  price: number; // للعرض فقط — السعر الحقيقي يُعاد حسابه على الخادم
  image?: string;
  color?: string;
  size?: string;
  qty: number;
};

type Ctx = {
  lines: CartLine[];
  count: number;
  total: number;
  add: (l: Omit<CartLine, 'key' | 'qty'>, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  /** إرجاع منتجات محذوفة (تراجع) */
  restore: (items: CartLine[]) => void;
  clear: () => void;
};

const CartCtx = createContext<Ctx | null>(null);
const KEY = 'rawnq_cart_v1';

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setLines(JSON.parse(raw));
    } catch {}
  }, []);

  function save(next: CartLine[]) {
    setLines(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  }

  const value: Ctx = {
    lines,
    count: lines.reduce((a, l) => a + l.qty, 0),
    total: lines.reduce((a, l) => a + l.qty * l.price, 0),
    add(l, qty = 1) {
      const key = `${l.product_id}|${l.color ?? ''}|${l.size ?? ''}`;
      const ex = lines.find((x) => x.key === key);
      save(ex ? lines.map((x) => (x.key === key ? { ...x, qty: Math.min(10, x.qty + qty) } : x)) : [...lines, { ...l, key, qty }]);
    },
    setQty(key, qty) {
      save(qty <= 0 ? lines.filter((x) => x.key !== key) : lines.map((x) => (x.key === key ? { ...x, qty: Math.min(10, qty) } : x)));
    },
    clear() { save([]); },
    restore(items) {
      const merged = [...lines];
      for (const it of items) {
        const ex = merged.find((x) => x.key === it.key);
        if (ex) ex.qty = Math.min(10, ex.qty + it.qty); else merged.push(it);
      }
      save(merged);
    },
  };
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export function useCart() {
  const c = useContext(CartCtx);
  if (!c) throw new Error('CartProvider missing');
  return c;
}

export function CartBadge() {
  const { count } = useCart();
  return count > 0 ? <span className="badge">{count}</span> : null;
}
