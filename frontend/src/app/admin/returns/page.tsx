'use client';

import Link from 'next/link';
import { useState } from 'react';
import Img from '@/components/Img';
import ReturnActions, { quoteText, refundableOf, refundToText } from '@/components/admin/ReturnActions';
import ManualRefund from '@/components/admin/ManualRefund';
import { Card, Empty, ErrorNote, Loading, money, PageHeader, Pager, Pill, useLoad } from '@/components/admin/ui';
import { formatDate } from '@/lib/utils';

const TABS = [
  ['return_requested', 'To review'],
  ['return_approved', 'Awaiting pickup'],
  ['returned', 'Completed'],
] as const;

const requestedAt = (o: any) => [...(o.timeline || [])].reverse().find((t: any) => t.status === 'return_requested')?.at;

export default function AdminReturnsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('return_requested');
  const [page, setPage] = useState(1);
  const { data, error, loading, setData } = useLoad<any>(`/orders?status=${tab}&page=${page}`, [tab, page]);

  // Once approved/rejected, drop the order from the "To review" list right away.
  const handled = (o: any) => data && setData({ ...data, total: data.total - 1, items: data.items.filter((x: any) => x._id !== o._id) });

  return (
    <>
      <PageHeader title="Returns" subtitle={data ? `${data.total} ${tab === 'return_requested' ? 'waiting for review' : tab === 'return_approved' ? 'waiting for courier pickup' : 'completed'}` : undefined}>
        <div className="flex rounded-md border border-neutral-300 bg-white p-0.5">
          {TABS.map(([key, label]) => (
            <button key={key} onClick={() => { setTab(key); setPage(1); }} aria-pressed={tab === key} className={`rounded px-4 py-1.5 text-[13px] font-medium ${tab === key ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:text-neutral-900'}`}>{label}</button>
          ))}
        </div>
      </PageHeader>
      <ErrorNote message={error} />
      {loading && !data ? <Loading /> : !data?.items.length ? (
        <Card><Empty>{tab === 'return_requested' ? 'No return requests right now. When a customer asks for a return it shows up here and you get an email.' : tab === 'return_approved' ? 'No returns waiting for pickup.' : 'No completed returns yet.'}</Empty></Card>
      ) : (
        <div className="space-y-4">
          {data.items.map((o: any) => (
            <Card key={o._id}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/orders/${o._id}`} className="text-[15px] font-semibold underline underline-offset-4">{o.orderNumber}</Link>
                    <Pill value={o.status} /><Pill value={o.paymentStatus} />
                    <span className="text-[12px] uppercase text-neutral-500">{o.paymentMethod === 'cod' ? 'COD' : 'Online'}</span>
                  </div>
                  <p className="mt-1 text-[13px] text-neutral-600">{o.shippingAddress.fullName} · {o.shippingAddress.city} · <a href={`tel:${o.shippingAddress.phone}`} className="underline">{o.shippingAddress.phone}</a></p>
                  <p className="mt-0.5 text-[12px] text-neutral-500">Delivered {o.deliveredAt ? formatDate(o.deliveredAt) : '—'}{requestedAt(o) ? ` · Return asked ${formatDate(requestedAt(o), true)}` : ''}</p>
                </div>
                <div className="text-right">
                  <p className="text-[15px] font-semibold tabular-nums">{money(o.total)}</p>
                  {tab === 'returned' ? <p className="text-[12px] text-amber-700">Refunded {money(o.refundedAmount || 0)}{o.refundDueBy ? ` · due by ${formatDate(o.refundDueBy)}` : ''}</p> : <p className="text-[12px] text-neutral-500">{(o.returnQuote?.refund ?? refundableOf(o)) > 0 ? `Refund ${money(o.returnQuote?.refund ?? refundableOf(o))}` : 'Nothing to refund'}</p>}
                </div>
              </div>

              {tab === 'return_requested' && o.returnQuote && <p className="mt-3 text-[12px] text-neutral-600">{quoteText(o.returnQuote)}</p>}
              {tab !== 'return_requested' && (o.returnShipment?.awb ? <p className="mt-3 text-[13px]"><span className="font-medium">Return pickup:</span> {o.returnShipment.courier || 'Courier'} · AWB <a href={`https://shiprocket.co/tracking/${o.returnShipment.awb}`} target="_blank" rel="noopener noreferrer" className="font-mono underline">{o.returnShipment.awb}</a>{o.returnShipment.courierStatus ? ` · ${o.returnShipment.courierStatus}` : o.returnShipment.pickupScheduledAt ? ` · pickup ${o.returnShipment.pickupScheduledAt}` : ''}{tab === 'return_approved' ? ' · refund issues automatically on pickup' : ''}</p> : <p className="mt-3 text-[13px] text-amber-800"><span className="font-medium">Return pickup not booked</span>{o.returnShipment?.error ? ` — ${o.returnShipment.error}` : ''}. Open the order to book it.</p>)}
              {o.refundTo?.method && <p className="mt-3 text-[13px]"><span className="font-medium">Refund to:</span> {refundToText(o.refundTo, true)}</p>}
              {o.payout?.id && <p className="mt-1 text-[12px] text-neutral-500">RazorpayX payout {o.payout.status}{o.payout.utr ? ` · UTR ${o.payout.utr}` : ''}</p>}
              {o.cancelReason && <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-[13px] text-amber-900"><span className="font-medium">Customer&apos;s reason:</span> {o.cancelReason}</p>}

              <ul className="mt-3 flex flex-wrap gap-3">
                {o.items.map((i: any, n: number) => (
                  <li key={n} className="flex items-center gap-2 rounded-md border border-neutral-200 p-1.5 pr-3">
                    <span className="relative block h-12 w-9 shrink-0 overflow-hidden rounded bg-neutral-100"><Img src={i.image} alt="" sizes="36px" /></span>
                    <span className="text-[12px]"><span className="block max-w-[180px] truncate font-medium">{i.name}</span><span className="text-neutral-500">{i.size} / {i.color} × {i.qty}</span></span>
                  </li>
                ))}
              </ul>

              {tab === 'return_requested' && <div className="mt-4 border-t border-neutral-100 pt-4"><ReturnActions order={o} onDone={handled} /></div>}
              {tab === 'returned' && <div className="mt-4"><ManualRefund order={o} onDone={(u) => data && setData({ ...data, items: data.items.map((x: any) => (x._id === u._id ? u : x)) })} /></div>}
            </Card>
          ))}
          <Pager page={data.page} pages={data.pages} onPage={setPage} />
        </div>
      )}
    </>
  );
}

