import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_COOKIE, SESSION_MAX_AGE, checkPassword, makeSessionToken } from '@/lib/auth';
import { Logo } from '@/components/ui';

async function login(fd: FormData) {
  'use server';
  const pw = String(fd.get('password') ?? '');
  if (!checkPassword(pw)) redirect('/admin/login?e=1');
  (await cookies()).set(ADMIN_COOKIE, await makeSessionToken(), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: SESSION_MAX_AGE,
  });
  redirect('/admin');
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <div className="login">
      <form action={login}>
        <div style={{ textAlign: 'center' }}><Logo size={36} light={false} /></div>
        <h1 style={{ margin: 0, fontSize: 18, textAlign: 'center' }}>دخول لوحة الإدارة</h1>
        <div className="field">
          <label htmlFor="password">كلمة المرور</label>
          <input id="password" name="password" type="password" className="input" required autoFocus />
        </div>
        {e && <div className="error" role="alert">كلمة المرور غير صحيحة</div>}
        <button className="btn">دخول</button>
      </form>
    </div>
  );
}
