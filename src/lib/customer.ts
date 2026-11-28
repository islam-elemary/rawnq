import 'server-only';
import { cookies } from 'next/headers';
import { CUSTOMER_COOKIE, CUSTOMER_MAX_AGE, makeCustomerToken, verifyCustomerToken } from './auth.ts';
import { getCustomer } from './data.ts';

/** رقم العميل المسجّل دخوله (أو null) */
export async function currentCustomerPhone(): Promise<string | null> {
  return verifyCustomerToken((await cookies()).get(CUSTOMER_COOKIE)?.value);
}

export async function currentCustomer() {
  const phone = await currentCustomerPhone();
  if (!phone) return null;
  return (await getCustomer(phone)) ?? { phone, name: '' };
}

/** تسجيل دخول العميل (يُستدعى من server action فقط) */
export async function signInCustomer(phone: string) {
  (await cookies()).set(CUSTOMER_COOKIE, await makeCustomerToken(phone), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: CUSTOMER_MAX_AGE,
  });
}

export async function signOutCustomer() {
  (await cookies()).delete(CUSTOMER_COOKIE);
}
