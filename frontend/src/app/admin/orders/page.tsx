'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ainput, Card, Empty, ErrorNote, Loading, money, PageHeader, Pager, Pill, td, th, useLoad } from '@/components/admin/ui';
import { formatDate, STATUS_LABEL } from '@/lib/utils';

const STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'return_requested', 'return_approved', 'returned'];
const PAYMENTS = ['paid', 'pending', 'failed', 'refunded', 'partially_refunded'];

export default function AdminOrdersPage() {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [status, setStatus] = useState('');
  const [payment, setPayment] = useState('');
  const [page, setPage] = useState(1);
  const [ready, setReady] = useState(false);

  // Allow deep links from the dashboard, e.g. /admin/orders?status=delivered
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get('status');
    if (s && STATUSES.includes(s)) setStatus(s);
    setReady(true);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams({ page: String(page) });
  if (term) qs.set('q', term);
  if (status) qs.set('status', status);
  if (payment) qs.set('payment', payment);
  const { data, error, loading } = useLoad<any>(ready ? `/orders?${qs}` : null);

  return (
    <>
      <PageHeader title="Orders" subtitle={data ? `${data.total} order${data.total === 1 ? '' : 's'}` : undefined}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order no, name, email, phone…" aria-label="Search orders" className={`${ainput} w-64`} />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by order status" className={`${ainput} w-44`}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (<option key={s} value={s}>{STATUS_LABEL[s]}</option>))}
        </select>
        <select value={payment} onChange={(e) => { setPayment(e.target.value); setPage(1); }} aria-label="Filter by payment status" className={`${ainput} w-44`}>
          <option value="">All payments</option>
          {PAYMENTS.map((s) => (<option key={s} value={s}>{STATUS_LABEL[s]}{s === 'pending' ? ' (incl. abandoned)' : ''}</option>))}
        </select>
      </PageHeader>
      <ErrorNote message={error} />
      <Card className="overflow-hidden [&>div]:p-0">
        {(loading && !data) || !ready ? <Loading /> : !data?.items.length ? <Empty>No orders match these filters.</Empty> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-neutral-200 bg-neutral-50"><tr><th className={th}>Order</th><th className={th}>Date</th><th className={th}>Customer</th><th className={th}>Items</th><th className={th}>Payment</th><th className={th}>Status</th><th className={`${th} text-right`}>Total</th></tr></thead>
                <tbody className="divide-y divide-neutral-100">
                  {data.items.map((o: any) => (
                    <tr key={o._id} className="hover:bg-neutral-50">
                      <td className={td}><Link href={`/admin/orders/${o._id}`} className="font-medium underline underline-offset-4">{o.orderNumber}</Link></td>
                      <td className={`${td} whitespace-nowrap text-neutral-500`}>{formatDate(o.createdAt, true)}</td>
                      <td className={td}><span className="block">{o.shippingAddress.fullName}</span><span className="text-[12px] text-neutral-500">{o.shippingAddress.city}, {o.shippingAddress.pincode}</span></td>
                      <td className={`${td} tabular-nums`}>{o.items.reduce((n: number, i: any) => n + i.qty, 0)}</td>
                      <td className={td}><span className="mr-2 text-[12px] uppercase text-neutral-500">{o.paymentMethod === 'cod' ? 'COD' : 'Online'}</span><Pill value={o.paymentStatus} /></td>
                      <td className={td}><Pill value={o.status} /></td>
                      <td className={`${td} text-right font-medium tabular-nums`}>{money(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
