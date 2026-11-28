import type { Metadata } from 'next';
import { getAreas, getShippingZones } from '@/lib/data';
import CartView from './CartView';

export const metadata: Metadata = { title: 'سلة التسوق', robots: { index: false } };

export const dynamic = 'force-dynamic';

export default async function CartPage() {
  const [areas, zones] = await Promise.all([getAreas(), getShippingZones()]);
  return <CartView areas={areas} zones={zones} instapay={process.env.NEXT_PUBLIC_INSTAPAY || undefined} />;
}
