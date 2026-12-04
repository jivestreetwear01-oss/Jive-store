'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import Img from '@/components/Img';
import ReturnActions, { refundToText } from '@/components/admin/ReturnActions';
import ManualRefund from '@/components/admin/ManualRefund';
import { aapi, abtn, abtnDanger, abtnGhost, ainput, BackLink, Card, ErrorNote, Field, Loading, Modal, money, PageHeader, Pill, useLoad } from '@/components/admin/ui';
import { Spinner } from '@/components/Icons';
import { downloadFile, errorMessage } from '@/lib/api';
import { formatDate, STATUS_LABEL } from '@/lib/utils';

const FLOW = ['confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered'];

export default function AdminOrderPage({ params }: { params: { id: string } }) {
  const { toast } = useStore();
  const { data, error, loading, setData } = useLoad<any>(`/orders/${params.id}`);
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [tracking, setTracking] = useState({ carrier: '', number: '', url: '' });
  const [busy, setBusy] = useState('');
  const [refund, setRefund] = useState<{ amount: string; note: string; speed: 'instant' | 'normal' } | null>(null);
  const order = data?.order;

  useEffect(() => {
    if (!order) return;
    setStatus(order.status);
    setTracking({ carrier: order.tracking?.carrier || '', number: order.tracking?.number || '', url: order.tracking?.url || '' });
  }, [order]);

  const patch = async (body: any, label: string, success: string) => {
    setBusy(label);
    try {
      const res = await aapi(`/orders/${params.id}`, { method: 'PATCH', body });
      setData({ ...data, order: { ...res.order, user: order.user } });
      setNote('');
      toast(success);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy('');
  };

  const submitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refund) return;
    setBusy('refund');
    try {
      const res = await aapi(`/orders/${params.id}/refund`, { body: { amount: Number(refund.amount), note: refund.note, speed: refund.speed } });
      setData({ ...data, order: { ...res.order, user: order.user } });
      setRefund(null);
      toast('Refund processed');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy('');
  };

  const refreshPayout = async () => {
    setBusy('payout');
    try {
      const res = await aapi<any>(`/orders/${params.id}/payout/refresh`, { body: {} });
      setData({ ...data, order: { ...res.order, user: order.user } });
      toast(res.changed ? `Payout ${res.order.payout.status}` : 'No change yet');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy('');
  };

  const refreshRefunds = async () => {
    setBusy('refunds');
    try {
      const res = await aapi<any>(`/orders/${params.id}/refunds/refresh`, { body: {} });
      setData({ ...data, order: { ...res.order, user: order.user } });
      toast(res.changed ? 'Refund status updated' : 'No change yet');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy('');
  };

  const bookReturnPickup = async () => {
    setBusy('rpickup');
    try {
      const res = await aapi<any>(`/orders/${params.id}/return/pickup`, { body: {} });
      setData({ ...data, order: { ...res.order, user: order.user } });
      toast(`Return pickup booked — AWB ${res.order.returnShipment.awb}. Customer emailed.`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy('');
  };

  const returnStep = async (action: 'refresh' | 'complete') => {
    if (action === 'complete' && !window.confirm('Confirm the courier has picked up the items?\n\nThis puts the items back in stock, refunds the customer now and emails them.')) return;
    setBusy(`r-${action}`);
    try {
      const res = await aapi<any>(`/orders/${params.id}/return/${action}`, { body: {} });
      setData({ ...data, order: { ...res.order, user: order.user } });
      toast(action === 'complete' ? `Return completed — ${money(res.refunded)} refund issued` : res.message || 'Pickup status refreshed');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy('');
  };

  // Shiprocket: book courier (create + AWB + pickup) or pull the latest courier status.
  const shiprocket = async (action: 'ship' | 'refresh') => {
    if (action === 'ship' && !window.confirm('Book this order with Shiprocket? A courier will be assigned and a pickup requested. Shipping charges are deducted from your Shiprocket wallet.')) return;
    setBusy(action);
    try {
      const res = await aapi<any>(`/orders/${params.id}/shiprocket${action === 'refresh' ? '/refresh' : ''}`, { body: {} });
      setData({ ...data, order: { ...res.order, user: order.user } });
      toast(action === 'ship' ? `Booked with ${res.order.shipment?.courier || 'courier'} — AWB ${res.order.shipment?.awb}` : res.message || 'Tracking refreshed');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy('');
  };

  // Same PDF the customer receives by email.
  const openInvoice = async () => {
    setBusy('invoice');
    try {
      await downloadFile(`/admin/orders/${params.id}/invoice`, `JIVE-Invoice-${order.orderNumber}.pdf`, true);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy('');
  };

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorNote message={error} />;

  const a = order.shippingAddress;
  const closed = ['cancelled', 'returned'].includes(order.status);
  const gatewayFee = order.paymentMethod === 'razorpay' ? Number(order.gatewayFee) || 0 : 0; // Razorpay fee, never refunded
  const refundable = ['paid', 'partially_refunded'].includes(order.paymentStatus) ? Math.max(0, Math.round((order.total - gatewayFee - order.refundedAmount - (order.refundFeesKept || 0)) * 100) / 100) : 0;
  const instantFee = order.paymentMethod === 'razorpay' ? Number(data?.instantRefundFee) || 0 : 0; // held back from each refund
  const nextStep = ['return_requested', 'return_approved'].includes(order.status) ? undefined : order.status === 'pending' || FLOW.includes(order.status) ? FLOW[FLOW.indexOf(order.status) + 1] : undefined;
  const row = 'flex justify-between py-1';

  return (
    <>
      <BackLink href="/admin/orders">Orders</BackLink>
      <PageHeader title={`Order ${order.orderNumber}`} subtitle={`Placed ${formatDate(order.createdAt, true)}`}>
        <Pill value={order.status} /><Pill value={order.paymentStatus} />
        <button onClick={openInvoice} disabled={busy === 'invoice'} className={abtnGhost}>{busy === 'invoice' ? <Spinner className="h-4 w-4" /> : 'Invoice'}</button>
      </PageHeader>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title="Items">
            <ul className="divide-y divide-neutral-100">
              {order.items.map((i: any, n: number) => (
                <li key={n} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                  <span className="relative block h-16 w-12 shrink-0 overflow-hidden rounded bg-neutral-100"><Img src={i.image} alt="" sizes="48px" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium">{i.name}{i.wholesale && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-900">Wholesale · no return</span>}</span><span className="text-[12px] text-neutral-500">{i.size} / {i.color} · {money(i.price)} × {i.qty}</span></span>
                  <span className="text-[14px] font-medium tabular-nums">{money(i.price * i.qty)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 border-t border-neutral-200 pt-3 text-[13px]">
              <div className={row}><dt>Subtotal</dt><dd className="tabular-nums">{money(order.subtotal)}</dd></div>
              {!!order.couponDiscount && <div className={row}><dt>Coupon ({order.couponCode})</dt><dd className="tabular-nums">− {money(order.couponDiscount)}</dd></div>}
              {!!order.prepaidDiscount && <div className={row}><dt>Prepaid discount</dt><dd className="tabular-nums">− {money(order.prepaidDiscount)}</dd></div>}
              <div className={row}><dt>Shipping</dt><dd className="tabular-nums">{order.shipping ? money(order.shipping) : 'Free'}</dd></div>
              {!!order.codFee && <div className={row}><dt>COD fee</dt><dd className="tabular-nums">{money(order.codFee)}</dd></div>}
              <div className={row}><dt>GST {order.taxRate}% {order.taxInclusive ? '(included)' : ''}</dt><dd className="tabular-nums">{money(order.tax)}</dd></div>
              <div className={`${row} mt-1 border-t border-neutral-200 pt-2 text-[15px] font-semibold`}><dt>Total</dt><dd className="tabular-nums">{money(order.total)}</dd></div>
              {!!gatewayFee && <div className={`${row} text-neutral-500`}><dt>Razorpay fee (kept, not refunded)</dt><dd className="tabular-nums">{money(gatewayFee)}</dd></div>}
              {!!order.refundFeesKept && <div className={`${row} text-neutral-500`}><dt>Instant refund charges (kept)</dt><dd className="tabular-nums">{money(order.refundFeesKept)}</dd></div>}
              {!!order.refundedAmount && <div className={`${row} text-amber-700`}><dt>Refunded</dt><dd className="tabular-nums">− {money(order.refundedAmount)}</dd></div>}
            </dl>
          </Card>

          <ManualRefund order={order} onDone={(o) => setData({ ...data, order: { ...o, user: order.user } })} />

          <Card title="Update order">
            {closed ? <p className="text-[13px] text-neutral-500">This order is {order.status} and can no longer be changed.</p> : (
              <div className="space-y-4">
                {order.status === 'return_requested' && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-4">
                    <p className="mb-3 text-[13px] text-amber-900"><span className="font-semibold">Return requested.</span> Customer&apos;s reason: {order.cancelReason || '—'}</p>
                    <ReturnActions order={order} onDone={(o) => setData({ ...data, order: { ...o, user: order.user } })} />
                  </div>
                )}
                {nextStep && (
                  <div className="flex flex-wrap items-center gap-3 rounded-md bg-neutral-50 p-3">
                    <span className="text-[13px]">Next step:</span>
                    <button onClick={() => patch({ status: nextStep, note }, 'next', `Marked as ${STATUS_LABEL[nextStep].toLowerCase()}`)} disabled={!!busy} className={abtn}>{busy === 'next' ? <Spinner className="h-4 w-4" /> : `Mark as ${STATUS_LABEL[nextStep].toLowerCase()}`}</button>
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Status"><select className={ainput} value={status} onChange={(e) => setStatus(e.target.value)}>{Object.keys(STATUS_LABEL).slice(0, 10).map((s) => (<option key={s} value={s}>{STATUS_LABEL[s]}</option>))}</select></Field>
                  <Field label="Note (shown to the customer in the order history)"><input className={ainput} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></Field>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => patch({ status, note }, 'status', 'Order updated')} disabled={!!busy || (status === order.status && !note)} className={abtnGhost}>{busy === 'status' ? <Spinner className="h-4 w-4" /> : status === order.status ? 'Add note' : 'Update status'}</button>
                  <button onClick={() => window.confirm('Cancel this order and return its items to stock?') && patch({ status: 'cancelled', note: note || 'Cancelled by store' }, 'cancel', 'Order cancelled')} disabled={!!busy} className={abtnDanger}>Cancel order</button>
                  {order.paymentMethod === 'cod' && order.paymentStatus === 'pending' && <button onClick={() => patch({ codCollected: true }, 'cod', 'Marked as paid')} disabled={!!busy} className={abtnGhost}>Mark COD as collected</button>}
                </div>
              </div>
            )}
          </Card>

          <Card title="Shiprocket">
            {order.shipment?.awb ? (
              <div className="space-y-3 text-[13px]">
                <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                  <div className={row}><dt className="text-neutral-500">Courier</dt><dd>{order.shipment.courier || '—'}</dd></div>
                  <div className={row}><dt className="text-neutral-500">AWB</dt><dd className="font-mono">{order.shipment.awb}</dd></div>
                  <div className={row}><dt className="text-neutral-500">Courier status</dt><dd>{order.shipment.courierStatus || 'Awaiting pickup'}</dd></div>
                  <div className={row}><dt className="text-neutral-500">Pickup</dt><dd>{order.shipment.pickupScheduledAt || 'Requested'}</dd></div>
                  {order.shipment.lastEventAt && <div className={row}><dt className="text-neutral-500">Last update</dt><dd>{formatDate(order.shipment.lastEventAt, true)}</dd></div>}
                </dl>
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => shiprocket('refresh')} disabled={!!busy} className={abtnGhost}>{busy === 'refresh' ? <Spinner className="h-4 w-4" /> : 'Refresh tracking'}</button>
                  {order.tracking?.url && <a href={order.tracking.url} target="_blank" rel="noopener noreferrer" className="text-[12px] underline underline-offset-4">Open tracking page</a>}
                </div>
                <p className="text-[12px] text-neutral-500">Status, customer timeline and emails update automatically when Shiprocket sends courier updates.</p>
              </div>
            ) : closed || order.status === 'delivered' ? (
              <p className="text-[13px] text-neutral-500">Not shipped through Shiprocket.</p>
            ) : (
              <div className="space-y-3">
                <p className="text-[13px] text-neutral-600">Book a courier in one click: creates the shipment, assigns the best courier, requests pickup from your address, and fills in the tracking details below.</p>
                <button onClick={() => shiprocket('ship')} disabled={!!busy || (order.paymentMethod === 'razorpay' && order.paymentStatus !== 'paid')} className={abtn}>{busy === 'ship' ? <Spinner className="h-4 w-4" /> : 'Ship with Shiprocket'}</button>
                {order.paymentMethod === 'razorpay' && order.paymentStatus !== 'paid' && <p className="text-[12px] text-amber-700">Waiting for online payment before this order can ship.</p>}
              </div>
            )}
          </Card>

          {['return_approved', 'returned'].includes(order.status) && (
            <Card title="Return pickup">
              {order.status === 'return_approved' && <p className="mb-3 rounded-md bg-sky-50 px-3 py-2 text-[13px] text-sky-900">Waiting for the courier to pick up the items. The refund of {money(order.returnQuote?.refund || 0)} is issued automatically when Shiprocket reports the pickup.</p>}
              {order.returnShipment?.pickedUpAt && <p className="mb-3 text-[13px]">Picked up {formatDate(order.returnShipment.pickedUpAt, true)}{order.refundDueBy ? ` · refund due by ${formatDate(order.refundDueBy)}` : ''}</p>}
              {order.returnShipment?.awb ? (
                <dl className="grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-2">
                  <div className={row}><dt className="text-neutral-500">Courier</dt><dd>{order.returnShipment.courier || '—'}</dd></div>
                  <div className={row}><dt className="text-neutral-500">AWB</dt><dd><a className="font-mono underline" href={`https://shiprocket.co/tracking/${order.returnShipment.awb}`} target="_blank" rel="noopener noreferrer">{order.returnShipment.awb}</a></dd></div>
                  <div className={row}><dt className="text-neutral-500">Status</dt><dd>{order.returnShipment.courierStatus || 'Pickup requested'}</dd></div>
                  <div className={row}><dt className="text-neutral-500">Pickup</dt><dd>{order.returnShipment.pickupScheduledAt || 'Scheduled by courier'}</dd></div>
                </dl>
              ) : (
                <div className="space-y-3 text-[13px]">
                  <p className="text-amber-800">Courier not booked yet{order.returnShipment?.error ? `: ${order.returnShipment.error}` : '.'}</p>
                  <button onClick={bookReturnPickup} disabled={!!busy} className={abtn}>{busy === 'rpickup' ? <Spinner className="h-4 w-4" /> : 'Book return pickup'}</button>
                  <p className="text-[12px] text-neutral-500">Books a Shiprocket courier to collect the items from the customer and emails them the details. Needs Shiprocket wallet balance.</p>
                </div>
              )}
              {order.status === 'return_approved' && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-neutral-100 pt-4">
                  {order.returnShipment?.awb && <button onClick={() => returnStep('refresh')} disabled={!!busy} className={abtnGhost}>{busy === 'r-refresh' ? <Spinner className="h-4 w-4" /> : 'Refresh pickup status'}</button>}
                  <button onClick={() => returnStep('complete')} disabled={!!busy} className={abtn}>{busy === 'r-complete' ? <Spinner className="h-4 w-4" /> : `Pickup done — refund ${money(order.returnQuote?.refund || 0)} now`}</button>
                </div>
              )}
            </Card>
          )}

          <Card title="Tracking details">
            <form className="grid gap-4 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); patch({ tracking }, 'tracking', 'Tracking saved'); }}>
              <Field label="Courier"><input className={ainput} value={tracking.carrier} onChange={(e) => setTracking({ ...tracking, carrier: e.target.value })} placeholder="Delhivery, Blue Dart…" /></Field>
              <Field label="AWB / tracking number"><input className={ainput} value={tracking.number} onChange={(e) => setTracking({ ...tracking, number: e.target.value })} /></Field>
              <Field label="Tracking link"><input type="url" className={ainput} value={tracking.url} onChange={(e) => setTracking({ ...tracking, url: e.target.value })} placeholder="https://…" /></Field>
              <div className="sm:col-span-3"><button type="submit" disabled={!!busy} className={abtnGhost}>{busy === 'tracking' ? <Spinner className="h-4 w-4" /> : 'Save tracking'}</button><span className="ml-3 text-[12px] text-neutral-500">Save tracking first, then mark the order as shipped — the shipping email includes it.</span></div>
            </form>
          </Card>

          <Card title="History">
            <ol className="space-y-3 border-l border-neutral-200 pl-4">
              {[...order.timeline].reverse().map((t: any, i: number) => (
                <li key={i} className="relative text-[13px]">
                  <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-neutral-400" />
                  <span className="font-medium">{STATUS_LABEL[t.status] || t.status}</span>{t.note && <span className="text-neutral-600"> — {t.note}</span>}
                  <span className="block text-[12px] text-neutral-500">{formatDate(t.at, true)}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Customer">
            <p className="text-[14px] font-medium">{order.user?.name || a.fullName}</p>
            <p className="text-[13px] text-neutral-600">{order.email}</p>
            {order.user?._id && <Link href={`/admin/customers/${order.user._id}`} className="mt-2 inline-block text-[12px] underline underline-offset-4">View customer</Link>}
          </Card>
          <Card title="Ship to">
            <p className="text-[13px] leading-6">{a.fullName}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} {a.pincode}<br />Phone: <a href={`tel:${a.phone}`} className="underline">{a.phone}</a></p>
          </Card>
          <Card title="Payment">
            <dl className="space-y-1.5 text-[13px]">
              <div className={row}><dt className="text-neutral-500">Method</dt><dd>{order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Razorpay'}</dd></div>
              <div className={row}><dt className="text-neutral-500">Status</dt><dd><Pill value={order.paymentStatus} /></dd></div>
              {order.razorpayPaymentId && <div className={row}><dt className="text-neutral-500">Payment ID</dt><dd className="font-mono text-[12px]">{order.razorpayPaymentId}</dd></div>}
              {data.payments?.[0]?.method && <div className={row}><dt className="text-neutral-500">Paid via</dt><dd className="uppercase">{data.payments[0].method}</dd></div>}
            </dl>
            {order.refundTo?.method && <p className="mt-3 rounded-md bg-neutral-50 p-2 text-[12px]"><span className="font-medium">Customer&apos;s refund details:</span><br />{refundToText(order.refundTo, true)}</p>}
            {order.payout?.id && (
              <div className="mt-3 rounded-md border border-neutral-200 p-2 text-[12px]">
                <p><span className="font-medium">RazorpayX payout:</span> <Pill value={order.payout.status} /> {money(order.payout.amount)} → {order.payout.to}</p>
                {order.payout.utr && <p className="mt-1">UTR <span className="font-mono">{order.payout.utr}</span></p>}
                {order.payout.failureReason && <p className="mt-1 text-red-700">{order.payout.failureReason}</p>}
                {!['processed', 'reversed', 'rejected', 'cancelled', 'failed'].includes(order.payout.status) && <button onClick={refreshPayout} disabled={!!busy} className={`${abtnGhost} mt-2 h-8`}>{busy === 'payout' ? <Spinner className="h-4 w-4" /> : 'Refresh payout status'}</button>}
              </div>
            )}
            {refundable > 0 && <button onClick={() => setRefund({ amount: String(refundable), note: '', speed: 'instant' })} className={`${abtnDanger} mt-4 w-full`}>Process refund</button>}
            {(order.refunds || []).map((r: any) => (
              <div key={r.id} className="mt-3 rounded-md border border-neutral-200 p-2 text-[12px]">
                <p><span className="font-medium">Razorpay refund{r.reason ? ` (${r.reason})` : ''}:</span> <Pill value={r.status === 'processed' ? 'refunded' : r.status === 'failed' ? 'failed' : 'pending'} /> {money(r.amount)}{r.speed === 'instant' ? ' · instant' : ''}{r.feeKept ? ` · ${money(r.feeKept)} charge kept` : ''}</p>
                <p className="mt-1 text-neutral-500">{formatDate(r.at, true)} <span className="font-mono">({r.id})</span>{r.arn ? <> · ARN <span className="font-mono">{r.arn}</span></> : null}</p>
                {r.failureReason && <p className="mt-1 text-red-700">{r.failureReason}</p>}
              </div>
            ))}
            {(order.refunds || []).some((r: any) => r.status === 'pending') && <button onClick={refreshRefunds} disabled={!!busy} className={`${abtnGhost} mt-2 h-8`}>{busy === 'refunds' ? <Spinner className="h-4 w-4" /> : 'Refresh refund status'}</button>}
            {order.status === 'cancelled' && order.paymentMethod === 'razorpay' && refundable > 0 && !(order.refunds || []).some((r: any) => r.reason === 'cancel' && r.status !== 'failed') && !order.items.every((i: any) => i.wholesale) && <p className="mt-3 rounded-md bg-amber-50 p-2 text-[12px] text-amber-900">Cancelled but not refunded yet — use “Process refund”{order.items.some((i: any) => i.wholesale) ? ' (wholesale items are non-refundable)' : ''}.</p>}
            {data.payments?.flatMap((p: any) => p.refunds || []).filter((r: any) => !(order.refunds || []).some((x: any) => x.id === r.refundId)).map((r: any, i: number) => (<p key={i} className="mt-2 text-[12px] text-neutral-500">Refunded {money(r.amount)} on {formatDate(r.at)} <span className="font-mono">({r.refundId})</span></p>))}
          </Card>
        </div>
      </div>

      {refund && (
        <Modal title="Process refund" onClose={() => setRefund(null)}>
          <form onSubmit={submitRefund} className="space-y-4">
            <p className="text-[13px] text-neutral-600">{order.paymentMethod === 'razorpay' ? `The amount is sent back to the customer’s original payment method through Razorpay. The Razorpay fee${gatewayFee ? ` (${money(gatewayFee)})` : ''} is not refunded. This cannot be undone.` : 'This is a COD order: the refund is only recorded here. Transfer the money to the customer yourself (UPI / bank).'}</p>
            {order.paymentMethod === 'razorpay' && (
              <fieldset className="space-y-2 text-[13px]">
                <legend className="mb-1 font-medium">Refund speed</legend>
                <label className="flex items-start gap-2"><input type="radio" name="speed" className="mt-0.5" checked={refund.speed === 'instant'} onChange={() => setRefund({ ...refund, speed: 'instant' })} /><span><span className="font-medium">Instant</span> — reaches the customer in minutes{instantFee ? `; ${money(instantFee)} instant refund charge deducted` : ''}. Your Razorpay balance needs the refund plus Razorpay&apos;s instant charge.</span></label>
                <label className="flex items-start gap-2"><input type="radio" name="speed" className="mt-0.5" checked={refund.speed === 'normal'} onChange={() => setRefund({ ...refund, speed: 'normal' })} /><span><span className="font-medium">Normal</span> — 5–7 working days, no extra charge. Your Razorpay balance needs only the refund amount.</span></label>
              </fieldset>
            )}
            <Field label={`Amount (max ${money(refundable)})${refund.speed === 'instant' && instantFee && Number(refund.amount) > 0 ? ` — customer receives ${money(Math.max(0, Number(refund.amount) - instantFee))}` : ''}`}><input type="number" required min={1} max={refundable} step="0.01" className={ainput} value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} /></Field>
            <Field label="Reason / note"><input className={ainput} maxLength={300} value={refund.note} onChange={(e) => setRefund({ ...refund, note: e.target.value })} /></Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRefund(null)} className={abtnGhost}>Cancel</button>
              <button type="submit" disabled={busy === 'refund'} className={abtn}>{busy === 'refund' ? <Spinner className="h-4 w-4" /> : 'Refund'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
