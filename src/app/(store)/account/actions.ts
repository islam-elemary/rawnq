'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { createReturn, customerLogin, getCustomer } from '@/lib/data';
import { currentCustomerPhone, signInCustomer, signOutCustomer } from '@/lib/customer';
import { notifyReturn } from '@/lib/notify';
import { siteUrl } from '@/lib/site';

const go = (q: string) => redirect(`/account?${q}`);

export async function loginAction(fd: FormData) {
  let phone = '';
  try {
    phone = (await customerLogin(String(fd.get('name') ?? ''), String(fd.get('phone') ?? ''))).phone;
  } catch (e: any) {
    go(`e=${encodeURIComponent(e?.message ?? 'حدث خطأ')}&n=${encodeURIComponent(String(fd.get('name') ?? ''))}&p=${encodeURIComponent(String(fd.get('phone') ?? ''))}`);
  }
  await signInCustomer(phone);
  const next = String(fd.get('next') ?? '');
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/account');
}

export async function logoutAction() {
  await signOutCustomer();
  redirect('/account');
}

export async function returnAction(fd: FormData) {
  const phone = await currentCustomerPhone();
  if (!phone) redirect('/account');
  let res: Awaited<ReturnType<typeof createReturn>> | null = null;
  try {
    res = await createReturn({
      phone: phone!,
      orderId: Number(fd.get('order')),
      productId: String(fd.get('product') ?? ''),
      qty: Number(fd.get('qty') ?? 1),
      kind: String(fd.get('kind') ?? 'refund'),
      reason: String(fd.get('reason') ?? ''),
      note: String(fd.get('note') ?? ''),
    });
  } catch (e: any) {
    go(`e=${encodeURIComponent(e?.message ?? 'حدث خطأ')}#o${fd.get('order')}`);
  }
  const name = (await getCustomer(phone!))?.name ?? '';
  after(() => notifyReturn(res!, name, siteUrl()));
  revalidatePath('/account');
  go(`ok=${encodeURIComponent(`تم إرسال طلب ${res!.kind === 'exchange' ? 'الاستبدال' : 'الاسترجاع'} رقم ${res!.id}. سنتواصل معك على واتساب خلال 48 ساعة لترتيب استلام المنتج.`)}#returns`);
}
