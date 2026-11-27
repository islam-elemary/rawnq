import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_COOKIE, verifySessionToken } from './auth.ts';

/** يُستدعى في بداية كل إجراء إداري — حماية إضافية فوق middleware */
export async function requireAdmin() {
  const c = await cookies();
  if (!(await verifySessionToken(c.get(ADMIN_COOKIE)?.value))) redirect('/admin/login');
}
