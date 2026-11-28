import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { deleteReview, listReviews, listStoreProducts, setReviewApproved } from '@/lib/data';
import { requireAdmin } from '@/lib/admin';
import { Stars } from '@/components/ui';

export const dynamic = 'force-dynamic';

async function act(fd: FormData) {
  'use server';
  await requireAdmin();
  const id = Number(fd.get('id'));
  const op = String(fd.get('op'));
  if (op === 'delete') await deleteReview(id);
  else await setReviewApproved(id, op === 'show');
  revalidatePath('/', 'layout');
}

export default async function ReviewsPage() {
  const [reviews, products] = await Promise.all([listReviews(), listStoreProducts()]);
  const title = (id: string) => products.find((p) => p.id === id)?.title_ar;
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
  return (
    <>
      <h1 className="kufi">تقييمات العملاء</h1>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        العميل يقيّم من رابط تتبع الطلب بعد تغيير حالته إلى «تم التسليم» — أرسل له الرابط بزر «اطلب تقييم» في صفحة الطلبات.
        أول تقييم في كل طلب يمنحه كوبون خصم 20 ج.م لمرة واحدة صالح 3 أيام (على طلب لا يقل عن 500 ج.م). التقييمات تُنشر تلقائيًا ويمكنك إخفاء أي تقييم.
      </p>
      <section className="panel">
        <h2>{reviews.length} تقييم {reviews.length > 0 && <span style={{ fontWeight: 400 }}>— المتوسط <Stars value={avg} /> {avg.toFixed(1)}</span>}</h2>
        {reviews.length === 0 ? <p className="muted">لا توجد تقييمات بعد.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>التاريخ</th><th>المنتج</th><th>العميل</th><th>التقييم</th><th>التعليق</th><th>الكوبون</th><th></th></tr></thead>
              <tbody>
                {reviews.map((r) => (
                  <tr key={r.id} style={r.approved ? undefined : { opacity: 0.55 }}>
                    <td>{new Date(r.created_at).toLocaleDateString('ar-EG')}</td>
                    <td style={{ maxWidth: 220 }}>{title(r.product_id) ? <Link href={`/p/${r.product_id}`} target="_blank">{title(r.product_id)}</Link> : <span className="muted">منتج محذوف</span>}</td>
                    <td>{r.name}<div className="muted" style={{ fontSize: 12 }} dir="ltr">#{r.order_id}</div></td>
                    <td style={{ whiteSpace: 'nowrap' }}><Stars value={r.rating} /></td>
                    <td style={{ maxWidth: 280, fontSize: 13 }}>{r.comment ?? <span className="muted">—</span>}</td>
                    <td dir="ltr">{r.coupon_code ?? '—'}</td>
                    <td>
                      <div className="row-form">
                        <form action={act}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="op" value={r.approved ? 'hide' : 'show'} />
                          <button className="btn btn-outline btn-sm">{r.approved ? 'إخفاء' : 'إظهار'}</button></form>
                        <form action={act}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="op" value="delete" />
                          <button className="btn btn-outline btn-sm" style={{ color: '#8c2f17' }}>حذف</button></form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
