import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { listAllProducts, listOrders, setOrderStatus } from '@/lib/data';
import { requireAdmin } from '@/lib/admin';
import { formatEGP } from '@/lib/pricing';
import { STATUS_FLOW, STATUS_LABELS, type OrderStatus } from '@/lib/types';
import { PAYMENT_LABELS, REVIEW_COUPON_DAYS, REVIEW_COUPON_MIN_ORDER, REVIEW_COUPON_VALUE } from '@/lib/policy';
import { orderToken } from '@/lib/auth';
import { siteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

async function changeStatus(fd: FormData) {
  'use server';
  await requireAdmin();
  const id = Number(fd.get('id'));
  const status = String(fd.get('status')) as OrderStatus;
  if (!(status in STATUS_LABELS)) return;
  await setOrderStatus(id, status);
  revalidatePath('/admin', 'layout');
}

function nextStatus(s: OrderStatus): OrderStatus | null {
  const i = STATUS_FLOW.indexOf(s);
  return i >= 0 && i < STATUS_FLOW.length - 1 ? STATUS_FLOW[i + 1] : null;
}

function waLink(phone: string, text: string) {
  const intl = phone.replace(/^\+/, '').replace(/^0/, '20');
  return `https://wa.me/${intl.startsWith('20') ? intl : '20' + intl}?text=${encodeURIComponent(text)}`;
}

const TABS: (OrderStatus | 'all')[] = ['all', 'pending_confirmation', 'confirmed', 'purchased', 'in_transit', 'at_hub', 'packed', 'with_courier', 'delivered', 'refused'];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { s } = await searchParams;
  const status = s && s in STATUS_LABELS ? (s as OrderStatus) : undefined;
  const [orders, products] = await Promise.all([listOrders(status), listAllProducts()]);
  const tokens = new Map(await Promise.all(orders.map(async (o) => [o.id, await orderToken(o.id)] as const)));
  const trackUrl = (id: number) => `${siteUrl()}/track/${id}?t=${tokens.get(id)}`;
  const swatch = (pid: string, color: string | null) =>
    products.find((p) => p.id === pid)?.colors.find((c) => c.name === color)?.image;

  return (
    <>
      <h1 className="kufi">الطلبات</h1>
      <div className="tabs">
        {TABS.map((t) => (
          <Link key={t} href={t === 'all' ? '/admin/orders' : `/admin/orders?s=${t}`} className={(t === 'all' ? !status : status === t) ? 'on' : ''}>
            {t === 'all' ? 'الكل' : STATUS_LABELS[t]}
          </Link>
        ))}
      </div>
      <section className="panel">
        {orders.length === 0 ? <p className="muted">لا توجد طلبات في هذه الحالة.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>رقم</th><th>العميل</th><th>المنتجات</th><th>الإجمالي / الربح</th><th>الحالة</th><th>الإجراء</th></tr></thead>
              <tbody>
                {orders.map((o) => {
                  const nx = nextStatus(o.status);
                  const confirmMsg = `مرحبًا ${o.customer_name}، معك رونق. نؤكد طلبك رقم ${o.id} بإجمالي ${formatEGP(o.total)}${o.payment_method ? ` (${PAYMENT_LABELS[o.payment_method]}، المقدّم المطلوب ${formatEGP(o.deposit ?? 0)})` : ''}${o.free_shipping ? ' والشحن مجاني' : o.shipping_fee ? ` + توصيل ${formatEGP(o.shipping_fee)}` : ''}. هل نؤكد الطلب؟`;
                  return (
                    <tr key={o.id}>
                      <td dir="ltr">#{o.id}<div className="muted" style={{ fontSize: 12 }}>{new Date(o.created_at).toLocaleDateString('ar-EG')}</div></td>
                      <td style={{ minWidth: 170 }}>
                        <b>{o.customer_name}</b>
                        <div><a href={waLink(o.phone, confirmMsg)} target="_blank" rel="noreferrer" style={{ color: '#1e6fa8' }} dir="ltr">{o.phone}</a></div>
                        <div className="muted" style={{ fontSize: 13 }}>{o.area} — {o.address}</div>
                        {o.payment_method && (
                          <div style={{ fontSize: 12, marginTop: 4 }}>
                            <span className="status st-confirmed">{PAYMENT_LABELS[o.payment_method]}</span>{' '}
                            مقدّم مطلوب: <b>{formatEGP(o.deposit ?? 0)}</b>
                            {o.coupon_code ? <> — كوبون <b dir="ltr">{o.coupon_code}</b> (-{formatEGP(o.discount ?? 0)})</> : null}
                            {o.free_shipping ? <> — <b style={{ color: '#1e6fa8' }}>شحن مجاني (على رونق)</b></> : <> — توصيل <b>{formatEGP(o.shipping_fee ?? 0)}</b> (الإجمالي {formatEGP(o.total + (o.shipping_fee ?? 0))})</>}
                          </div>
                        )}
                        {o.notes && <div className="muted" style={{ fontSize: 12 }}>ملاحظة: {o.notes}</div>}
                      </td>
                      <td style={{ minWidth: 220 }}>
                        {o.items.map((it, i) => (
                          <div key={i} style={{ fontSize: 13, marginBottom: 4 }}>
                            {swatch(it.product_id, it.color) && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={swatch(it.product_id, it.color)} alt={it.color ?? ''} title="اختر نفس هذا اللون عند الشراء من المورد"
                                style={{ width: 22, height: 22, borderRadius: 11, verticalAlign: 'middle', marginInlineEnd: 6, border: '1px solid #ddd' }} />
                            )}
                            {it.qty}× {it.title} {[it.color, it.size].filter(Boolean).length > 0 && <span className="muted">({[it.color, it.size].filter(Boolean).join(' · ')})</span>}
                            {it.supplier_url && <> — <a href={it.supplier_url} target="_blank" rel="noreferrer" style={{ color: '#1e6fa8' }}>رابط المورد</a></>}
                          </div>
                        ))}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}><b>{formatEGP(o.total)}</b><div style={{ color: '#1e6fa8', fontSize: 13 }}>ربح {formatEGP(o.total - o.total_cost)}</div></td>
                      <td><span className={`status st-${o.status}`}>{STATUS_LABELS[o.status]}</span></td>
                      <td style={{ minWidth: 210 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {nx && (
                            <form action={changeStatus}>
                              <input type="hidden" name="id" value={o.id} />
                              <input type="hidden" name="status" value={nx} />
                              <button className="btn btn-sm" style={{ width: '100%' }}>← {STATUS_LABELS[nx]}</button>
                            </form>
                          )}
                          {o.status === 'delivered' ? (
                            <a className="btn btn-gold btn-sm" target="_blank" rel="noreferrer"
                              href={waLink(o.phone, `مرحبًا ${o.customer_name} 💙 نتمنى أن تكون طلبيتك من رونق (رقم ${o.id}) نالت إعجابك. قيّم مشترياتك من الرابط واحصل فورًا على كوبون خصم ${REVIEW_COUPON_VALUE} ج.م على طلبك القادم (من ${REVIEW_COUPON_MIN_ORDER} ج.م) صالح ${REVIEW_COUPON_DAYS} أيام:\n${trackUrl(o.id)}`)}>
                              ⭐ اطلب تقييم (واتساب)
                            </a>
                          ) : (
                            <a className="btn btn-outline btn-sm" target="_blank" rel="noreferrer"
                              href={waLink(o.phone, `مرحبًا ${o.customer_name}، حالة طلبك من رونق رقم ${o.id}: ${STATUS_LABELS[o.status]}. تابع طلبك من هنا:\n${trackUrl(o.id)}`)}>
                              إرسال رابط التتبع
                            </a>
                          )}
                          <form action={changeStatus} className="row-form">
                            <input type="hidden" name="id" value={o.id} />
                            <select name="status" className="input" style={{ minHeight: 36, padding: '4px 8px', flex: 1, fontSize: 13 }} defaultValue={o.status} aria-label="تغيير الحالة">
                              {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                            </select>
                            <button className="btn btn-outline btn-sm">حفظ</button>
                          </form>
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
