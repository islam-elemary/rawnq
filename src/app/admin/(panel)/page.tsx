import Link from 'next/link';
import { listOrders } from '@/lib/data';
import { formatEGP } from '@/lib/pricing';
import { STATUS_LABELS } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  const orders = await listOrders();
  const now = new Date();
  const month = orders.filter((o) => {
    const d = new Date(o.created_at);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const delivered = month.filter((o) => o.status === 'delivered');
  const profit = delivered.reduce((a, o) => a + (o.total - o.total_cost), 0);
  const count = (s: string[]) => orders.filter((o) => s.includes(o.status)).length;
  const refused = month.filter((o) => o.status === 'refused').length;
  const closed = delivered.length + refused;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="kufi">ملخص اليوم</h1>
          <div className="muted">{now.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        </div>
        <Link href="/admin/orders?s=pending_confirmation" className="btn">الطلبات التي تنتظر التأكيد</Link>
      </div>

      <div className="kpis">
        <div className="kpi"><span className="muted">بانتظار التأكيد</span><span className="v" style={{ color: '#7a5b14' }}>{count(['pending_confirmation'])}</span><span className="muted" style={{ fontSize: 12 }}>تواصل مع العميل قبل الشراء</span></div>
        <div className="kpi"><span className="muted">مؤكدة — تحتاج شراء</span><span className="v">{count(['confirmed'])}</span><span className="muted" style={{ fontSize: 12 }}>اشترِها من المورد</span></div>
        <div className="kpi"><span className="muted">في الطريق للمقر</span><span className="v">{count(['purchased', 'in_transit'])}</span><span className="muted" style={{ fontSize: 12 }}>شحنات المورد</span></div>
        <div className="kpi"><span className="muted">جاهزة / مع المندوب</span><span className="v">{count(['at_hub', 'packed', 'with_courier'])}</span><span className="muted" style={{ fontSize: 12 }}>للتوصيل والتحصيل</span></div>
        <div className="kpi dark"><span>صافي ربح الشهر (المسلَّم)</span><span className="v">{formatEGP(profit)}</span><span style={{ fontSize: 12 }}>نسبة الرفض: {closed ? Math.round((refused / closed) * 100) : 0}%</span></div>
      </div>

      <section className="panel">
        <h2>آخر الطلبات</h2>
        {orders.length === 0 ? (
          <p className="muted">لا توجد طلبات بعد. جرّب الطلب من المتجر.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>رقم</th><th>العميل</th><th>المنطقة</th><th>الإجمالي</th><th>الربح المتوقع</th><th>الحالة</th></tr></thead>
              <tbody>
                {orders.slice(0, 8).map((o) => (
                  <tr key={o.id}>
                    <td dir="ltr">#{o.id}</td>
                    <td>{o.customer_name}</td>
                    <td>{o.area}</td>
                    <td><b>{formatEGP(o.total)}</b></td>
                    <td style={{ color: '#1e6fa8' }}>{formatEGP(o.total - o.total_cost)}</td>
                    <td><span className={`status st-${o.status}`}>{STATUS_LABELS[o.status]}</span></td>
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
