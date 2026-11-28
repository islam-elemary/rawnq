import { getAreas } from '@/lib/data';
import CartView from './CartView';

export const dynamic = 'force-dynamic';

export default async function CartPage() {
  const areas = await getAreas();
  return <CartView areas={areas} instapay={process.env.NEXT_PUBLIC_INSTAPAY || undefined} />;
}
