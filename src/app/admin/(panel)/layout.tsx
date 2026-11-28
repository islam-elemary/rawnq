import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_COOKIE } from '@/lib/auth';
import { requireAdmin } from '@/lib/admin';
import { isDemo } from '@/lib/data';
import { Icon, Logo } from '@/components/ui';

async function logout() {
  'use server';
  (await cookies()).delete(ADMIN_COOKIE);
  redirect('/admin/login');
}

const links = [
  { href: '/admin', icon: 'grid', label: 'الرئيسية' },
  { href: '/admin/orders', icon: 'list', label: 'الطلبات' },
  { href: '/admin/products', icon: 'bag', label: 'المنتجات والاستيراد' },
  { href: '/admin/pricing', icon: 'percent', label: 'التسعير والهوامش' },
  { href: '/admin/shipping', icon: 'truck', label: 'أسعار التوصيل' },
  { href: '/admin/offers', icon: 'percent', label: 'العروض والكوبونات' },
  { href: '/admin/returns', icon: 'truck', label: 'الاسترجاع' },
  { href: '/admin/reviews', icon: 'star', label: 'التقييمات' },
  { href: '/admin/notifications', icon: 'bell', label: 'الإشعارات' },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="admin">
      <aside className="admin-side">
        <Logo size={28} sub="الإدارة" />
        <nav>
          {links.map((l) => (
            <Link key={l.href} href={l.href}><Icon name={l.icon} size={18} color="#d9b45a" />{l.label}</Link>
          ))}
          <Link href="/" target="_blank"><Icon name="home" size={18} color="#9db8d0" />عرض المتجر</Link>
          <form action={logout}>
            <button style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', fontSize: 14 }}>
              <Icon name="logout" size={18} color="#9db8d0" />خروج
            </button>
          </form>
        </nav>
      </aside>
      <main className="admin-main">
        {isDemo && (
          <div className="demo-banner">
            وضع العرض التجريبي: البيانات مؤقتة وتُمسح عند إعادة التشغيل. اربط Supabase لحفظ البيانات بشكل دائم.
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
