'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { aapi, abtnDanger, abtnGhost, BackLink, Card, Empty, ErrorNote, Loading, money, PageHeader, Pill, td, th, useLoad } from '@/components/admin/ui';
import { errorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export default function AdminCustomerPage({ params }: { params: { id: string } }) {
  const { toast } = useStore();
  const { data, error, loading, setData } = useLoad<any>(`/customers/${params.id}`);
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorNote message={error} />;
  const c = data.customer;
  const real = data.orders.filter((o: any) => o.status !== 'cancelled' && (o.paymentMethod === 'cod' || o.paymentStatus === 'paid'));
  const spent = real.reduce((n: number, o: any) => n + o.total, 0);

  const toggleBlock = async () => {
    if (!c.isBlocked && !window.confirm('Suspend this customer? They will not be able to sign in or place orders.')) return;
    setBusy(true);
    try {
      const res = await aapi(`/customers/${params.id}`, { method: 'PATCH', body: { isBlocked: !c.isBlocked } });
      setData({ ...data, customer: res.customer });
      toast(res.customer.isBlocked ? 'Customer suspended' : 'Customer reactivated');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy(false);
  };

  return (
    <>
      <BackLink href="/admin/customers">Customers</BackLink>
      <PageHeader title={c.name} subtitle={`Customer since ${formatDate(c.createdAt)}`}>
        {c.isBlocked && <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-medium text-red-800">Suspended</span>}
        <button onClick={toggleBlock} disabled={busy} className={c.isBlocked ? abtnGhost : abtnDanger}>{c.isBlocked ? 'Reactivate account' : 'Suspend account'}</button>
      </PageHeader>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6">
          <Card title="Contact">
            <dl className="space-y-2 text-[13px]">
              <div><dt className="text-neutral-500">Email</dt><dd><a href={`mailto:${c.email}`} className="underline">{c.email}</a> {c.isVerified ? <span className="text-emerald-700">· verified</span> : <span className="text-amber-700">· not verified</span>}</dd></div>
              <div><dt className="text-neutral-500">Phone</dt><dd>{c.phone || '—'}</dd></div>
            </dl>
          </Card>
          <Card title="Lifetime value">
            <p className="text-2xl font-semibold tabular-nums">{money(spent)}</p>
            <p className="text-[13px] text-neutral-500">{real.length} completed or active order{real.length === 1 ? '' : 's'}</p>
          </Card>
          <Card title="Saved addresses">
            {data.addresses.length ? (
              <ul className="space-y-4 text-[13px] leading-6">
                {data.addresses.map((a: any) => (<li key={a._id}>{a.fullName} · {a.phone}<br /><span className="text-neutral-600">{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.pincode}</span></li>))}
              </ul>
            ) : <p className="text-[13px] text-neutral-500">No saved addresses.</p>}
          </Card>
        </div>

        <Card title="Order history" className="overflow-hidden xl:col-span-2 [&>div:last-child]:p-0">
          {data.orders.length ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-neutral-200 bg-neutral-50"><tr><th className={th}>Order</th><th className={th}>Date</th><th className={th}>Payment</th><th className={th}>Status</th><th className={`${th} text-right`}>Total</th></tr></thead>
                <tbody className="divide-y divide-neutral-100">
                  {data.orders.map((o: any) => (
                    <tr key={o._id} className="hover:bg-neutral-50">
                      <td className={td}><Link href={`/admin/orders/${o._id}`} className="font-medium underline underline-offset-4">{o.orderNumber}</Link></td>
                      <td className={`${td} whitespace-nowrap text-neutral-500`}>{formatDate(o.createdAt)}</td>
                      <td className={td}><Pill value={o.paymentStatus} /></td>
                      <td className={td}><Pill value={o.status} /></td>
                      <td className={`${td} text-right tabular-nums`}>{money(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>This customer has not ordered yet.</Empty>}
        </Card>
      </div>
    </>
  );
}
