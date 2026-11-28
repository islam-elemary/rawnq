'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '@/components/cart';
import { Icon } from '@/components/ui';
import type { Color } from '@/lib/types';
import { colorHex } from '@/lib/colors';
import { COLOR_EVENT } from './Gallery';
import { formatEGP } from '@/lib/pricing';

type Props = { product: { id: string; title: string; price: number; image?: string; colors: Color[]; sizes: string[]; inStock: boolean; discountPct?: number; discountUntil?: string | null; compareAt?: number } };

export default function AddToCart({ product }: Props) {
  const { add } = useCart();
  const router = useRouter();
  const [color, setColor] = useState(product.colors[0]?.name);
  const [size, setSize] = useState<string | undefined>(undefined);
  const [err, setErr] = useState('');
  const [added, setAdded] = useState(false);

  const sel = product.colors.find((c) => c.name === color);
  const price = sel?.price ?? product.price;
  const sizes = sel?.sizes?.length ? sel.sizes : product.sizes;
  const image = sel?.images?.[0] ?? sel?.image ?? product.image;

  function pick(c: Color) {
    setColor(c.name);
    if (size && c.sizes?.length && !c.sizes.includes(size)) setSize(undefined);
    window.dispatchEvent(new CustomEvent(COLOR_EVENT, { detail: { image: c.image ?? null, images: c.images ?? null } }));
  }

  function put(goToCart: boolean) {
    if (sizes.length && !size) { setErr('اختر المقاس أولًا'); return; }
    setErr('');
    add({ product_id: product.id, title: product.title, price, image, color, size });
    if (goToCart) router.push('/cart');
    else { setAdded(true); setTimeout(() => setAdded(false), 1800); }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div className="price" style={{ fontSize: 26 }}>
          {formatEGP(price)}
          {(sel?.compareAt ?? product.compareAt) ? <s className="compare">{formatEGP((sel?.compareAt ?? product.compareAt)!)}</s> : null}
        </div>
        {product.discountPct ? (
          <div className="offer-note">
            عرض خاص: خصم {Math.round(product.discountPct * 100)}%
            {product.discountUntil ? ` حتى ${new Date(product.discountUntil).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })}` : ''}
          </div>
        ) : null}
        {sel?.approx && (
          <div className="muted" style={{ fontSize: 12 }}>سعر هذا اللون قد يختلف قليلاً، وسنؤكده معك قبل تأكيد الطلب.</div>
        )}
      </div>
      {product.colors.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>اللون: <span className="muted" style={{ fontWeight: 400 }}>{color}</span></div>
          <div className="swatches">
            {product.colors.map((c) => (
              <button key={c.name} type="button" aria-label={c.name} aria-pressed={color === c.name}
                className={`swatch ${color === c.name ? 'on' : ''}`} onClick={() => pick(c)}>
                {c.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.image} alt="" style={{ width: '100%', height: '100%', borderRadius: 18, objectFit: 'cover', display: 'block' }} />
                ) : (
                  <span style={{ background: colorHex(c.name, c.hex) }} />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
      {sizes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
            <span style={{ fontWeight: 600 }}>المقاس</span>
            <a href="#size-guide" style={{ color: '#8a6b22' }} onClick={() => { const d = document.getElementById('size-guide') as HTMLDetailsElement | null; if (d) d.open = true; }}>مرجع المقاسات</a>
          </div>
          <div className="sizes">
            {sizes.map((s) => (
              <button key={s} type="button" aria-pressed={size === s} className={`size ${size === s ? 'on' : ''}`} onClick={() => setSize(s)}>{s}</button>
            ))}
          </div>
        </div>
      )}
      {err && <div className="error" role="alert">{err}</div>}
      {!product.inStock ? (
        <div className="error" role="status" style={{ textAlign: 'center', fontWeight: 600 }}>غير متوفر حاليًا — تابعنا، قد يعود قريبًا</div>
      ) : (
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" className="btn" style={{ flex: 1, minHeight: 52 }} onClick={() => put(true)}>اطلب الآن</button>
        <button type="button" className="btn btn-outline" style={{ minHeight: 52, minWidth: 52 }} onClick={() => put(false)} aria-label="أضف للسلة">
          <Icon name={added ? 'check' : 'bag'} />
        </button>
      </div>
      )}
      {added && <div className="muted" role="status" style={{ fontSize: 13 }}>تمت الإضافة إلى السلة</div>}
    </div>
  );
}
