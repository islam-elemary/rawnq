import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { listCustomers, listReturns, setReturnStatus } from '@/lib/data';
import { requireAdmin } from '@/lib/admin';
import { RETURN_STATUS_LABELS, type ReturnStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function act(fd: FormData) {
  'use server';
  await requireAdmin();
  await setReturnStatus(Number(fd.get('id')), String(fd.get('status')) as ReturnStatus);
  revalidatePath('/admin', 'layout');
  revalidatePath('/account');
}

const NEXT: Partial<Record<ReturnStatus, ReturnStatus[]>> = {
  requested: ['approved', 'rejected'],
  approved: ['received', 'rejected'],
  received: ['refunded', 'exchanged'],
};

function wa(phone: string, text: string) {
  return `https://wa.me/20${phone.slice(1)}?text=${encodeURIComponent(text)}`;
}

export default async function ReturnsPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { s } = await searchParams;
  const [all, customers] = await Promise.all([listReturns(), listCustomers()]);
  const name = (p: string) => customers.find((c) => c.phone === p)?.name ?? '';
  const open = all.filter((r) => ['requested', 'approved', 'received'].includes(r.status));
  const rows = s === 'all' ? all : open;
  return (
    <>
      <h1 className="kufi">الاسترجاع والاستبدال</h1>
      <div className="tabs">
        <Link href="/admin/returns" className={s !== 'all' ? 'on' : ''}>المفتوحة ({open.length})</Link>
        <Link href="/admin/returns?s=all" className={s === 'all' ? 'on' : ''}>الكل ({all.length})</Link>
      </div>
      <section className="panel">
        {rows.length === 0 ? <p className="muted">لا توجد طلبات استرجاع.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>رقم</th><th>العميل</th><th>المنتج</th><th>النوع والسبب</th><th>الحالة</th><th>الإجراء</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const msg = `مرحبًا ${name(r.phone)}، معك رونق بخصوص طلب ${r.kind === 'exchange' ? 'الاستبدال' : 'الاسترجاع'} رقم ${r.id} (${r.title}). حالة الطلب: ${RETURN_STATUS_LABELS[r.status]}.`;
                  return (
                    <tr key={r.id}>
                      <td dir="ltr">#{r.id}<div className="muted" style={{ fontSize: 12 }}>{new Date(r.created_at).toLocaleDateString('ar-EG')}</div></td>
                      <td><b>{name(r.phone)}</b><div><a href={wa(r.phone, msg)} target="_blank" rel="noreferrer" style={{ color: '#1e6fa8' }} dir="ltr">{r.phone}</a></div></td>
                      <td style={{ maxWidth: 240, fontSize: 13 }}>{r.qty}× {r.title}<div className="muted">طلب <Link href="/admin/orders" dir="ltr">#{r.order_id}</Link></div></td>
                      <td style={{ fontSize: 13 }}><b>{r.kind === 'exchange' ? 'استبدال' : 'استرداد المبلغ'}</b><div>{r.reason}</div>{r.note && <div className="muted">{r.note}</div>}</td>
                      <td><span className={`status ${r.status === 'rejected' ? 'st-refused' : ['refunded', 'exchanged'].includes(r.status) ? 'st-delivered' : 'st-pending_confirmation'}`}>{RETURN_STATUS_LABELS[r.status]}</span></td>
                      <td>
                        <div className="row-form" style={{ flexWrap: 'wrap' }}>
                          {(NEXT[r.status] ?? []).map((n) => (
                            <form key={n} action={act}>
                              <input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value={n} />
                              <button className={`btn btn-sm ${n === 'rejected' ? 'btn-outline' : ''}`} style={n === 'rejected' ? { color: '#8c2f17' } : undefined}>
                                {{ approved: 'موافقة', rejected: 'رفض', received: 'تم الاستلام', refunded: 'تم رد المبلغ', exchanged: 'تم الاستبدال' }[n as string]}
                              </button>
                            </form>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
