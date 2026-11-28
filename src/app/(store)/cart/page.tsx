import type { Metadata } from 'next';
import { getAreas, getShippingZones } from '@/lib/data';
import CartView from './CartView';
import { currentCustomer } from '@/lib/customer';

export const metadata: Metadata = { title: 'سلة التسوق', robots: { index: false } };

export const dynamic = 'force-dynamic';

export default async function CartPage() {
  const [areas, zones, me] = await Promise.all([getAreas(), getShippingZones(), currentCustomer()]);
  return <CartView me={me ? { name: me.name, phone: me.phone } : undefined} areas={areas} zones={zones} instapay={process.env.NEXT_PUBLIC_INSTAPAY || undefined} />;
}
