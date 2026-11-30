'use client';

import Link from 'next/link';
import { useState } from 'react';
import Img from '@/components/Img';
import { Card, Empty, ErrorNote, Loading, money, PageHeader, Pill, td, th, useLoad, abtnGhost } from '@/components/admin/ui';
import { formatDate } from '@/lib/utils';

type Point = { date: string; revenue: number; orders: number };

/** Dependency-free bar chart with hover read-out. */
function RevenueChart({ series }: { series: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [metric, setMetric] = useState<'revenue' | 'orders'>('revenue');
  const W = 720;
  const H = 220;
  const pad = { l: 8, r: 8, t: 12, b: 24 };
  const max = Math.max(1, ...series.map((p) => p[metric]));
  const bw = (W - pad.l - pad.r) / series.length;
  const active = hover != null ? series[hover] : null;
  const total = series.reduce((n, p) => n + p[metric], 0);
  const label = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] text-neutral-500">{active ? label(active.date) : 'Last 30 days'}</p>
          <p className="text-2xl font-semibold tabular-nums">{metric === 'revenue' ? money(active ? active.revenue : total) : `${active ? active.orders : total} orders`}</p>
        </div>
        <div className="flex rounded-md border border-neutral-300 p-0.5 text-[12px]" role="tablist" aria-label="Chart metric">
          {(['revenue', 'orders'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={metric === m} onClick={() => setMetric(m)} className={`rounded px-3 py-1 font-medium capitalize ${metric === m ? 'bg-neutral-900 text-white' : 'text-neutral-600'}`}>{m}</button>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${metric} per day for the last 30 days`} onMouseLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75, 1].map((g) => (<line key={g} x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * (1 - g)} y2={pad.t + (H - pad.t - pad.b) * (1 - g)} stroke="#e5e5e5" strokeDasharray="3 4" />))}
        {series.map((p, i) => {
          const h = Math.max(p[metric] > 0 ? 2 : 0, ((H - pad.t - pad.b) * p[metric]) / max);
          return (
            <g key={p.date} onMouseEnter={() => setHover(i)}>
              <rect x={pad.l + i * bw} y={0} width={bw} height={H} fill="transparent" />
              <rect x={pad.l + i * bw + bw * 0.18} y={H - pad.b - h} width={bw * 0.64} height={h} rx={2} fill={hover === i ? '#0a0a0a' : '#a3a3a3'} />
              {(i % 5 === 0 || i === series.length - 1) && <text x={pad.l + i * bw + bw / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="#737373">{label(p.date)}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function DashboardPage() {
  const { data, error, loading, reload } = useLoad<any>('/dashboard');
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorNote message={error} />;
  const s = data.stats;
  const tiles: [string, string, string?][] = [
    ['Total revenue', money(s.revenue)],
    ['Total orders', String(s.totalOrders), '/admin/orders'],
    ['Pending orders', String(s.pendingOrders), '/admin/orders?status=confirmed'],
    ['Completed orders', String(s.completedOrders), '/admin/orders?status=delivered'],
    ['Customers', String(s.totalCustomers), '/admin/customers'],
    ['Products', String(s.totalProducts), '/admin/products'],
  ];
  const statusTotal = data.statusBreakdown.reduce((n: number, x: any) => n + x.count, 0) || 1;

  return (
    <>
      <PageHeader title="Dashboard" subtitle="How the store is doing right now."><button onClick={reload} className={abtnGhost}>Refresh</button></PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {tiles.map(([label, value, href]) => {
          const inner = (<><p className="text-[12px] text-neutral-500">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{value}</p></>);
          return href ? <Link key={label} href={href} className="rounded-lg border border-neutral-200 bg-white p-4 transition-colors hover:border-neutral-400">{inner}</Link> : <div key={label} className="rounded-lg border border-neutral-200 bg-white p-4">{inner}</div>;
        })}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Sales analytics" className="xl:col-span-2"><RevenueChart series={data.series} /></Card>
        <Card title="Orders by status">
          {data.statusBreakdown.length ? (
            <ul className="space-y-3">
              {data.statusBreakdown.sort((a: any, b: any) => b.count - a.count).map((x: any) => (
                <li key={x.status}>
                  <div className="mb-1 flex justify-between text-[13px]"><span className="capitalize">{x.status.replace(/_/g, ' ')}</span><span className="tabular-nums text-neutral-500">{x.count}</span></div>
                  <div className="h-1.5 rounded-full bg-neutral-100"><div className="h-full rounded-full bg-neutral-900" style={{ width: `${(x.count / statusTotal) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <Empty>No orders yet.</Empty>}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Recent orders" className="xl:col-span-2" actions={<Link href="/admin/orders" className="text-[12px] font-medium underline underline-offset-4">View all</Link>}>
          {data.recentOrders.length ? (
            <div className="-m-5 overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-neutral-200 bg-neutral-50"><tr><th className={th}>Order</th><th className={th}>Customer</th><th className={th}>Date</th><th className={th}>Status</th><th className={`${th} text-right`}>Total</th></tr></thead>
                <tbody className="divide-y divide-neutral-100">
                  {data.recentOrders.map((o: any) => (
                    <tr key={o._id} className="hover:bg-neutral-50">
                      <td className={td}><Link href={`/admin/orders/${o._id}`} className="font-medium underline underline-offset-4">{o.orderNumber}</Link></td>
                      <td className={td}>{o.shippingAddress?.fullName}</td>
                      <td className={`${td} whitespace-nowrap text-neutral-500`}>{formatDate(o.createdAt)}</td>
                      <td className={td}><Pill value={o.status} /></td>
                      <td className={`${td} text-right tabular-nums`}>{money(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>Orders will appear here as soon as customers start buying.</Empty>}
        </Card>

        <div className="space-y-6">
          <Card title="Top products">
            {data.topProducts.length ? (
              <ul className="space-y-3">
                {data.topProducts.map((p: any) => (
                  <li key={p._id} className="flex items-center gap-3">
                    <span className="relative block h-12 w-9 shrink-0 overflow-hidden rounded bg-neutral-100"><Img src={p.image} alt="" sizes="36px" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{p.name}</span><span className="text-[12px] text-neutral-500">{p.units} sold · {money(p.revenue)}</span></span>
                  </li>
                ))}
              </ul>
            ) : <Empty>No sales yet.</Empty>}
          </Card>
          <Card title="Low stock">
            {data.lowStock.length ? (
              <ul className="space-y-2.5 text-[13px]">
                {data.lowStock.map((p: any) => {
                  const low = p.variants.filter((v: any) => v.stock <= 3);
                  return <li key={p._id}><Link href={`/admin/products/${p._id}`} className="font-medium underline underline-offset-4">{p.name}</Link><span className="block text-[12px] text-neutral-500">{low.slice(0, 4).map((v: any) => `${v.size}/${v.color}: ${v.stock}`).join(' · ')}{low.length > 4 ? ` · +${low.length - 4} more` : ''}</span></li>;
                })}
              </ul>
            ) : <Empty>Everything is well stocked.</Empty>}
          </Card>
        </div>
      </div>
    </>
  );
}
