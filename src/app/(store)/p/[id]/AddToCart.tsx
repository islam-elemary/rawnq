'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '@/components/cart';
import { Icon } from '@/components/ui';
import type { Color } from '@/lib/types';
import { colorHex } from '@/lib/colors';
import { COLOR_EVENT } from './Gallery';

type Props = { product: { id: string; title: string; price: number; image?: string; colors: Color[]; sizes: string[] } };

export default function AddToCart({ product }: Props) {
  const { add } = useCart();
  const router = useRouter();
  const [color, setColor] = useState(product.colors[0]?.name);
  const [size, setSize] = useState<string | undefined>(undefined);
  const [err, setErr] = useState('');
  const [added, setAdded] = useState(false);

  function put(goToCart: boolean) {
    if (product.sizes.length && !size) { setErr('اختر المقاس أولًا'); return; }
    setErr('');
    add({ product_id: product.id, title: product.title, price: product.price, image: product.image, color, size });
    if (goToCart) router.push('/cart');
    else { setAdded(true); setTimeout(() => setAdded(false), 1800); }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {product.colors.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>اللون: <span className="muted" style={{ fontWeight: 400 }}>{color}</span></div>
          <div className="swatches">
            {product.colors.map((c) => (
              <button key={c.name} type="button" aria-label={c.name} aria-pressed={color === c.name}
                className={`swatch ${color === c.name ? 'on' : ''}`} onClick={() => { setColor(c.name); window.dispatchEvent(new CustomEvent(COLOR_EVENT, { detail: c.image ?? null })); }}>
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
      {product.sizes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
            <span style={{ fontWeight: 600 }}>المقاس</span>
            <a href="#size-guide" style={{ color: '#8a6b22' }} onClick={() => { const d = document.getElementById('size-guide') as HTMLDetailsElement | null; if (d) d.open = true; }}>مرجع المقاسات</a>
          </div>
          <div className="sizes">
            {product.sizes.map((s) => (
              <button key={s} type="button" aria-pressed={size === s} className={`size ${size === s ? 'on' : ''}`} onClick={() => setSize(s)}>{s}</button>
            ))}
          </div>
        </div>
      )}
      {err && <div className="error" role="alert">{err}</div>}
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" className="btn" style={{ flex: 1, minHeight: 52 }} onClick={() => put(true)}>اطلب الآن</button>
        <button type="button" className="btn btn-outline" style={{ minHeight: 52, minWidth: 52 }} onClick={() => put(false)} aria-label="أضف للسلة">
          <Icon name={added ? 'check' : 'bag'} />
        </button>
      </div>
      {added && <div className="muted" role="status" style={{ fontSize: 13 }}>تمت الإضافة إلى السلة</div>}
    </div>
  );
}
