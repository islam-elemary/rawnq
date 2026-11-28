import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStoreProduct } from '@/lib/data';
import { formatEGP } from '@/lib/pricing';
import AddToCart from './AddToCart';
import Gallery from './Gallery';
import ProductInfo from '@/components/ProductInfo';

export const dynamic = 'force-dynamic';

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getStoreProduct(id);
  if (!p) notFound();

  return (
    <div className="pdp">
      <Gallery images={p.images} title={p.title_ar} />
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
