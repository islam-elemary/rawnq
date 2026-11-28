import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStoreProduct } from '@/lib/data';
import { formatEGP } from '@/lib/pricing';
import { ProductImage } from '@/components/ui';
import AddToCart from './AddToCart';
import ProductInfo from '@/components/ProductInfo';

export const dynamic = 'force-dynamic';

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getStoreProduct(id);
  if (!p) notFound();
  const imgs = p.images.length ? p.images : [undefined];

  return (
    <div className="pdp">
      <div className="gallery">
        {imgs.map((src, i) => <ProductImage key={i} src={src} alt={`${p.title_ar} — صورة ${i + 1}`} />)}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <div className="muted" style={{ fontSize: 13 }}>
            <Link href={`/?c=${p.category}`}>{p.categoryName}</Link>
          </div>
          <h1 style={{ margin: '4px 0', fontSize: 20, fontWeight: 600 }}>{p.title_ar}</h1>
          <div className="price" style={{ fontSize: 26 }}>{formatEGP(p.price)}</div>
        </div>
        <AddToCart
          product={{ id: p.id, title: p.title_ar, price: p.price, image: p.images[0], colors: p.colors, sizes: p.sizes }}
        />
        <ProductInfo p={p} />
      </div>
    </div>
  );
}
