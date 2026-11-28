/** جلسة الإدارة: كوكي موقّع بـ HMAC-SHA256 (يعمل في الخادم وفي middleware). */
export const ADMIN_COOKIE = 'rawnq_admin';
const MAX_AGE = 60 * 60 * 24 * 7; // أسبوع

function secret() {
  return process.env.SESSION_SECRET || 'dev-only-secret-change-me';
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function makeSessionToken(): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  return `${exp}.${await hmac(String(exp))}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || +exp < Date.now() / 1000) return false;
  const expected = await hmac(exp);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export function checkPassword(pw: string): boolean {
  const real = process.env.ADMIN_PASSWORD || 'rawnq-demo';
  if (pw.length !== real.length) return false;
  let diff = 0;
  for (let i = 0; i < pw.length; i++) diff |= pw.charCodeAt(i) ^ real.charCodeAt(i);
  return diff === 0;
}

export const SESSION_MAX_AGE = MAX_AGE;

/** رمز رابط تتبع الطلب والتقييم — يمنع فتح طلبات الآخرين بتخمين الرقم */
export async function orderToken(id: number): Promise<string> {
  return (await hmac(`order:${id}`)).slice(0, 20);
}

export async function verifyOrderToken(id: number, t: string | undefined): Promise<boolean> {
  if (!t) return false;
  const expected = await orderToken(id);
  if (expected.length !== t.length) return false;
  let diff = 0;
  for (let i = 0; i < t.length; i++) diff |= t.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
