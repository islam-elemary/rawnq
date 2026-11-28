import Link from 'next/link';
import { listAllProducts, listOrders, listReturns, listReviews, normPhone } from '@/lib/data';
import { formatEGP } from '@/lib/pricing';
import { STATUS_LABELS, type Order } from '@/lib/types';
import { Stars } from '@/components/ui';

export const dynamic = 'force-dynamic';

const PERIODS = [
  { k: '7', label: '7 أيام' },
  { k: '30', label: '30 يومًا' },
  { k: '90', label: '90 يومًا' },
  { k: 'all', label: 'الكل' },
];
const DAY = 86400000;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const fmtPct = (a: number, b: number) => (b ? `${pct(a, b)}%` : '—');

/** شريط أفقي بلون واحد (القيمة نصًا بجانبه — اللون لا يحمل المعنى وحده) */
function HBar({ label, value, max, text }: { label: string; value: number; max: number; text: string }) {
  return (
    <div className="hbar" title={`${label}: ${text}`}>
      <span className="hbar-l">{label}</span>
      <span className="hbar-t"><i style={{ width: `${max && value > 0 ? Math.max(2, (value / max) * 100) : 0}%` }} /></span>
      <span className="hbar-v">{text}</span>
    </div>
  );
}

function Kpi({ label, value, sub, dark }: { label: string; value: string; sub?: string; dark?: boolean }) {
  return (
    <div className={`kpi ${dark ? 'dark' : ''}`}>
      <span className={dark ? '' : 'muted'}>{label}</span>
      <span className="v">{value}</span>
      {sub && <span className={dark ? '' : 'muted'} style={{ fontSize: 12 }}>{sub}</span>}
    </div>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d = '30' } = await searchParams;
  const [all, reviews, returns, products] = await Promise.all([listOrders(undefined, 3000), listReviews(), listReturns(), listAllProducts()]);
  const now = Date.now();
  const days = d === 'all' ? null : Number(d) || 30;
  const since = days ? now - days * DAY : 0;
  const inP = (iso: string) => new Date(iso).getTime() >= since;
  const orders = all.filter((o) => inP(o.created_at));
  const count = (s: string[]) => all.filter((o) => s.includes(o.status)).length;

  // ----- الأداء -----
  const live = orders.filter((o) => !['cancelled', 'refused', 'returned'].includes(o.status));
  const delivered = orders.filter((o) => o.status === 'delivered');
  const refused = orders.filter((o) => o.status === 'refused' || o.status === 'returned').length;
  const cancelled = orders.filter((o) => o.status === 'cancelled').length;
  const sales = live.reduce((a, o) => a + o.total, 0);
  const deliveredSales = delivered.reduce((a, o) => a + o.total, 0);
  const profit = delivered.reduce((a, o) => a + (o.total - o.total_cost), 0);
  const expProfit = live.reduce((a, o) => a + (o.total - o.total_cost), 0);
  const aov = live.length ? sales / live.length : 0;
  const ful = delivered.filter((o) => o.delivered_at).map((o) => (new Date(o.delivered_at!).getTime() - new Date(o.created_at).getTime()) / DAY);
  const avgFul = ful.length ? ful.reduce((a, x) => a + x, 0) / ful.length : null;
  const couponOrders = orders.filter((o) => o.coupon_code);
  const discounts = couponOrders.reduce((a, o) => a + (o.discount ?? 0), 0);
  const cod = live.filter((o) => o.payment_method === 'cod').length;

  // العملاء
  const ph = (o: Order) => normPhone(o.phone) ?? o.phone;
  const allCount = new Map<string, number>();
  for (const o of all) allCount.set(ph(o), (allCount.get(ph(o)) ?? 0) + 1);
  const periodCust = new Set(orders.map(ph));
  const repeat = [...periodCust].filter((p) => (allCount.get(p) ?? 0) > 1).length;
  const firstOrder = new Map<string, number>();
  for (const o of all) { const t = new Date(o.created_at).getTime(); const p = ph(o); if (!firstOrder.has(p) || t < firstOrder.get(p)!) firstOrder.set(p, t); }
  const newCust = [...periodCust].filter((p) => (firstOrder.get(p) ?? 0) >= since).length;

  // المبيعات اليومية (آخر 30 يومًا كحد أقصى للرسم)
  const chartDays = Math.min(days ?? 30, 30);
  const daily = Array.from({ length: chartDays }, (_, i) => {
    const start = new Date(now - (chartDays - 1 - i) * DAY); start.setHours(0, 0, 0, 0);
    const end = start.getTime() + DAY;
    const os = all.filter((o) => { const t = new Date(o.created_at).getTime(); return t >= start.getTime() && t < end && !['cancelled'].includes(o.status); });
    return { date: start, n: os.length, v: os.reduce((a, o) => a + o.total, 0) };
  });
  const maxDaily = Math.max(1, ...daily.map((x) => x.v));

  // أكثر المنتجات مبيعًا
  const byProd = new Map<string, { title: string; qty: number; rev: number }>();
  for (const o of live) for (const it of o.items) {
    const x = byProd.get(it.product_id) ?? { title: it.title, qty: 0, rev: 0 };
    x.qty += it.qty; x.rev += it.qty * it.unit_price; byProd.set(it.product_id, x);
  }
  const top = [...byProd.values()].sort((a, b) => b.qty - a.qty).slice(0, 6);
  const cat = new Map(products.map((p) => [p.id, p.categoryName]));
  const byCat = new Map<string, number>();
  for (const o of live) for (const it of o.items) { const c = cat.get(it.product_id) ?? 'أخرى'; byCat.set(c, (byCat.get(c) ?? 0) + it.qty * it.unit_price); }
  const cats = [...byCat].sort((a, b) => b[1] - a[1]);

  // ----- رضا العملاء -----
  const rv = reviews.filter((r) => inP(r.created_at));
  const avg = rv.length ? rv.reduce((a, r) => a + r.rating, 0) / rv.length : 0;
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, c: rv.filter((r) => r.rating === n).length }));
  const happy = rv.filter((r) => r.rating >= 4).length;
  const reviewedOrders = new Set(rv.map((r) => r.order_id)).size;
  const rt = returns.filter((r) => inP(r.created_at));
  const deliveredItems = delivered.reduce((a, o) => a + o.items.reduce((b, i) => b + i.qty, 0), 0);
  const returnedItems = rt.filter((r) => r.status !== 'rejected').reduce((a, r) => a + r.qty, 0);
  const reasons = new Map<string, number>();
  for (const r of rt) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + r.qty);
  const low = rv.filter((r) => r.rating <= 3).slice(0, 5);
  const title = (id: string) => products.find((p) => p.id === id)?.title_ar ?? 'منتج';
  const openReturns = returns.filter((r) => ['requested', 'approved', 'received'].includes(r.status)).length;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="kufi">لوحة الأداء</h1>
          <div className="muted">{new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
        </div>
        <nav className="tabs" aria-label="الفترة" style={{ margin: 0 }}>
          {PERIODS.map((p) => <Link key={p.k} href={`/admin?d=${p.k}`} className={d === p.k ? 'on' : ''}>{p.label}</Link>)}
        </nav>
      </div>

      {/* مهام الآن */}
      <div className="kpis">
        <Link href="/admin/orders?s=pending_confirmation" className="kpi" style={{ textDecoration: 'none' }}><span className="muted">بانتظار التأكيد</span><span className="v" style={{ color: '#7a5b14' }}>{count(['pending_confirmation'])}</span><span className="muted" style={{ fontSize: 12 }}>تواصل مع العميل</span></Link>
        <Link href="/admin/orders?s=confirmed" className="kpi" style={{ textDecoration: 'none' }}><span className="muted">مؤكدة — تحتاج شراء</span><span className="v">{count(['confirmed'])}</span><span className="muted" style={{ fontSize: 12 }}>اشترِها من المورد</span></Link>
        <div className="kpi"><span className="muted">في الطريق / جاهزة</span><span className="v">{count(['purchased', 'in_transit', 'at_hub', 'packed', 'with_courier'])}</span><span className="muted" style={{ fontSize: 12 }}>حتى التسليم</span></div>
        <Link href="/admin/returns" className="kpi" style={{ textDecoration: 'none' }}><span className="muted">استرجاع مفتوح</span><span className="v" style={{ color: openReturns ? '#8c2f17' : undefined }}>{openReturns}</span><span className="muted" style={{ fontSize: 12 }}>يحتاج متابعة</span></Link>
      </div>

      <h2 className="kufi dash-h">الأداء — {PERIODS.find((p) => p.k === d)?.label ?? '30 يومًا'}</h2>
      <div className="kpis">
        <Kpi dark label="صافي الربح (طلبات مسلَّمة)" value={formatEGP(profit)} sub={`هامش ${fmtPct(profit, deliveredSales)} — المتوقع مع الطلبات الجارية ${formatEGP(expProfit)}`} />
        <Kpi label="المبيعات" value={formatEGP(sales)} sub={`${live.length} طلب نشط · مسلَّم ${formatEGP(deliveredSales)}`} />
        <Kpi label="متوسط قيمة الطلب" value={formatEGP(Math.round(aov))} sub={`${orders.length} طلب إجمالًا`} />
        <Kpi label="نسبة التسليم الناجح" value={fmtPct(delivered.length, delivered.length + refused)} sub={`مرفوض/مرتجع ${refused} · ملغي ${cancelled} (${fmtPct(cancelled, orders.length)})`} />
        <Kpi label="متوسط مدة التنفيذ" value={avgFul == null ? '—' : `${avgFul.toFixed(1)} يوم`} sub="من الطلب حتى التسليم" />
        <Kpi label="العملاء" value={String(periodCust.size)} sub={`جدد ${newCust} · عملاء متكررون ${fmtPct(repeat, periodCust.size)}`} />
        <Kpi label="الكوبونات" value={String(couponOrders.length)} sub={`خصومات ${formatEGP(discounts)}`} />
        <Kpi label="الدفع عند الاستلام" value={fmtPct(cod, live.length)} sub="من الطلبات — والباقي InstaPay مقدمًا" />
      </div>

      <section className="panel">
        <h2>المبيعات اليومية — آخر {chartDays} يومًا</h2>
        <div className="vbars" role="img" aria-label="المبيعات اليومية">
          {daily.map((x) => (
            <div key={x.date.toISOString()} className="vbar" title={`${x.date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })}: ${formatEGP(x.v)} — ${x.n} طلب`}>
              <i style={{ height: `${x.v ? Math.max(3, (x.v / maxDaily) * 100) : 0}%` }} />
            </div>
          ))}
        </div>
        <div dir="ltr" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }} className="muted">
          <span>{daily[0]?.date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })}</span>
          <span>أعلى يوم: {formatEGP(maxDaily === 1 ? 0 : maxDaily)}</span>
          <span>اليوم</span>
        </div>
      </section>

      <div className="dash-2">
        <section className="panel">
          <h2>الأكثر مبيعًا</h2>
          {top.length === 0 ? <p className="muted">لا توجد مبيعات في هذه الفترة.</p> :
            top.map((t) => <HBar key={t.title} label={t.title} value={t.qty} max={top[0].qty} text={`${t.qty} قطعة`} />)}
        </section>
        <section className="panel">
          <h2>المبيعات حسب القسم</h2>
          {cats.length === 0 ? <p className="muted">—</p> :
            cats.map(([c, v]) => <HBar key={c} label={c} value={v} max={cats[0][1]} text={formatEGP(v)} />)}
        </section>
      </div>

      <h2 className="kufi dash-h">رضا العملاء</h2>
      <div className="kpis">
        <Kpi dark label="متوسط التقييم" value={rv.length ? `${avg.toFixed(1)} / 5` : '—'} sub={`${rv.length} تقييم`} />
        <Kpi label="نسبة الرضا (4–5 نجوم)" value={fmtPct(happy, rv.length)} sub="من إجمالي التقييمات" />
        <Kpi label="نسبة التقييم" value={fmtPct(reviewedOrders, delivered.length)} sub="من الطلبات المسلَّمة" />
        <Kpi label="نسبة الاسترجاع" value={fmtPct(returnedItems, deliveredItems)} sub={`${returnedItems} قطعة من ${deliveredItems}`} />
      </div>

      <div className="dash-2">
        <section className="panel">
          <h2>توزيع التقييمات {rv.length > 0 && <Stars value={avg} />}</h2>
          {dist.map((x) => <HBar key={x.n} label={`${x.n} ★`} value={x.c} max={Math.max(1, ...dist.map((y) => y.c))} text={`${x.c} (${fmtPct(x.c, rv.length)})`} />)}
        </section>
        <section className="panel">
          <h2>أسباب الاسترجاع</h2>
          {reasons.size === 0 ? <p className="muted">لا توجد طلبات استرجاع في هذه الفترة 👍</p> :
            [...reasons].sort((a, b) => b[1] - a[1]).map(([r, n], _, arr) => <HBar key={r} label={r} value={n} max={arr[0][1]} text={`${n}`} />)}
        </section>
      </div>

      <section className="panel">
        <h2>تقييمات تحتاج انتباهك (3 نجوم أو أقل)</h2>
        {low.length === 0 ? <p className="muted">لا توجد تقييمات منخفضة 👍</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>التاريخ</th><th>العميل</th><th>المنتج</th><th>التقييم</th><th>التعليق</th></tr></thead>
              <tbody>
                {low.map((r) => (
                  <tr key={r.id}>
                    <td>{new Date(r.created_at).toLocaleDateString('ar-EG')}</td>
                    <td>{r.name} <span className="muted" dir="ltr">#{r.order_id}</span></td>
                    <td style={{ maxWidth: 220 }}>{title(r.product_id)}</td>
                    <td><Stars value={r.rating} /></td>
                    <td style={{ fontSize: 13 }}>{r.comment ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>آخر الطلبات</h2>
        {all.length === 0 ? <p className="muted">لا توجد طلبات بعد.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>رقم</th><th>العميل</th><th>المنطقة</th><th>الإجمالي</th><th>الربح</th><th>الحالة</th></tr></thead>
              <tbody>
                {all.slice(0, 8).map((o) => (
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
