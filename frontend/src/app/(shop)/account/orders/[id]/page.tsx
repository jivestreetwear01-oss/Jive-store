'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { OrderItems, OrderProgress, OrderTotals, RefundStatus, StatusBadge, Timeline } from '@/components/OrderBits';
import { Spinner } from '@/components/Icons';
import { api, downloadFile, errorMessage } from '@/lib/api';
import type { Order } from '@/lib/types';
import { formatDate, inr } from '@/lib/utils';

export default function OrderDetailPage({ params }: { params: { id: string } }) {
  const { toast } = useStore();
  const [order, setOrder] = useState<Order | null>(null);
  const [quote, setQuote] = useState<{ itemsPaid: number; shippingKept: number; returnFee: number; gatewayFee?: number; instantFee?: number; refund: number } | null>(null);
  const [instantFee, setInstantFee] = useState(0);
  const [error, setError] = useState('');
  const [action, setAction] = useState<'cancel' | 'return' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [refund, setRefund] = useState({ method: 'upi' as 'upi' | 'bank', upiId: '', accountName: '', accountNumber: '', ifsc: '' });
  const setR = (k: keyof typeof refund) => (e: React.ChangeEvent<HTMLInputElement>) => setRefund({ ...refund, [k]: e.target.value });

  useEffect(() => {
    api(`/orders/mine/${params.id}`).then((r) => { setOrder(r.order); setQuote(r.returnQuote || null); setInstantFee(Number(r.instantRefundFee) || 0); }).catch((e) => setError(errorMessage(e)));
  }, [params.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !action) return;
    setBusy(true);
    try {
      const refundTo = refund.method === 'upi' ? { method: 'upi', upiId: refund.upiId.trim() } : { method: 'bank', accountName: refund.accountName.trim(), accountNumber: refund.accountNumber.replace(/\s/g, ''), ifsc: refund.ifsc.trim().toUpperCase() };
      const res = await api(`/orders/mine/${order._id}/${action}`, { body: action === 'return' ? { reason, refundTo } : { reason } });
      setOrder(res.order);
      setAction(null);
      setReason('');
      toast(action === 'cancel' ? (res.refund?.started ? `Order cancelled — refund of ${inr(res.refund.amount)} started` : 'Order cancelled') : 'Return requested — we will email you the pickup details once it is approved');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy(false);
  };

  if (error) return <div><p className="border border-red-700 bg-red-50 px-4 py-3 text-[14px] text-red-800" role="alert">{error}</p><Link href="/account/orders" className="link-underline mt-6">Back to orders</Link></div>;
  if (!order) return <div className="skeleton h-96" />;

  const a = order.shippingAddress;
  // Wholesale blanks are non-returnable and non-refundable (the server enforces this too).
  const wholesaleItems = order.items.filter((i) => i.wholesale).length;
  const allWholesale = wholesaleItems > 0 && wholesaleItems === order.items.length;
  const canCancel = ['pending', 'confirmed', 'processing'].includes(order.status) && !wholesaleItems;
  const canReturn = order.status === 'delivered' && !allWholesale && (!order.deliveredAt || Date.now() - new Date(order.deliveredAt).getTime() < 7 * 24 * 3600 * 1000);
  const unpaid = order.paymentMethod === 'razorpay' && order.paymentStatus !== 'paid' && !['refunded', 'partially_refunded'].includes(order.paymentStatus) && order.status === 'pending';

  return (
    <div className="space-y-8">
      <Link href="/account/orders" className="text-[12px] font-semibold uppercase tracking-label underline underline-offset-4">← All orders</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="display text-4xl">Order {order.orderNumber}</h2>
          <p className="mt-2 text-[13px] text-ash">Placed on {formatDate(order.createdAt, true)}</p>
        </div>
        <div className="flex gap-2"><StatusBadge status={order.status} /><StatusBadge status={order.paymentStatus} /></div>
      </div>

      {unpaid ? (
        <div className="border border-red-700 bg-red-50 p-5 text-[14px] text-red-900">
          Payment for this order was not completed. <Link href={`/order/failure?order=${order._id}`} className="font-semibold underline">Complete payment</Link>
        </div>
      ) : (
        <OrderProgress status={order.status} />
      )}

      {order.tracking?.number && (
        <div className="border border-fog p-5 text-[14px]">
          <p className="eyebrow mb-2">Shipment tracking</p>
          <p>{order.tracking.carrier} · <strong>{order.tracking.number}</strong></p>
          {order.tracking.url && <a href={order.tracking.url} target="_blank" rel="noopener noreferrer" className="link-underline mt-3">Track with courier</a>}
        </div>
      )}

      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <h3 className="eyebrow mb-3">Items</h3>
          <OrderItems items={order.items} />
        </div>
        <div className="space-y-8">
          <div className="bg-bone p-6">
            <OrderTotals order={order} />
            <p className="mt-4 text-[12px] text-ash">{order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Paid online (Razorpay)'}</p>
            {order.status !== 'pending' && (
              <button type="button" onClick={() => downloadFile(`/orders/mine/${order._id}/invoice`, `JIVE-Invoice-${order.orderNumber}.pdf`).catch((e) => toast(errorMessage(e), 'error'))} className="link-underline mt-3 text-[12px] font-semibold uppercase tracking-label">Download invoice (PDF)</button>
            )}
          </div>
          <div>
            <h3 className="eyebrow mb-3">Delivery address</h3>
            <p className="text-[14px] leading-6">{a.fullName}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</p>
          </div>
        </div>
      </div>

      <RefundStatus order={order} />

      <div>
        <h3 className="eyebrow mb-4">Order history</h3>
        <Timeline timeline={order.timeline} />
      </div>

      {wholesaleItems > 0 && (
        <p className="border border-fog bg-bone px-4 py-3 text-[13px]">
          {allWholesale ? 'This order has wholesale blanks, which are non-returnable and non-refundable.' : 'Wholesale blanks in this order are non-returnable and non-refundable; other items follow our 7-day return policy.'} Need help? <Link href="/contact" className="underline underline-offset-4">Contact us</Link>.
        </p>
      )}

      {(canCancel || canReturn) && !action && (
        <div className="flex flex-wrap gap-3 border-t border-fog pt-8">
          {canCancel && <button onClick={() => setAction('cancel')} className="btn-outline">Cancel order</button>}
          {canReturn && <button onClick={() => setAction('return')} className="btn-outline">Request return / exchange</button>}
          <Link href="/contact" className="btn-outline">Need help?</Link>
        </div>
      )}

      {action && (
        <form onSubmit={submit} className="space-y-4 border border-fog p-5">
          <label htmlFor="reason" className="label">{action === 'cancel' ? 'Reason for cancelling (optional)' : 'Reason for return or exchange'}</label>
          <textarea id="reason" rows={3} maxLength={300} required={action === 'return'} minLength={action === 'return' ? 5 : undefined} className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={action === 'return' ? 'e.g. Size too large — exchange for M' : ''} />
          {action === 'return' && quote && (
            <div className="bg-bone p-4 text-[13px]">
              <p className="eyebrow mb-2">Your refund</p>
              <div className="flex justify-between"><span>Items (price paid){wholesaleItems > 0 && ', excluding wholesale blanks'}</span><span>{inr(quote.itemsPaid)}</span></div>
              {quote.returnFee > 0 && <div className="flex justify-between"><span>Return pickup fee</span><span>− {inr(quote.returnFee)}</span></div>}
              {!!quote.gatewayFee && <div className="flex justify-between"><span>Payment gateway fee (non-refundable)</span><span>− {inr(quote.gatewayFee)}</span></div>}
              {!!quote.instantFee && <div className="flex justify-between"><span>Instant refund charge</span><span>− {inr(quote.instantFee)}</span></div>}
              <div className="mt-1 flex justify-between border-t border-fog pt-1 font-semibold"><span>You get back</span><span>{inr(quote.refund)}</span></div>
              {quote.shippingKept > 0 && <p className="mt-2 text-[12px] text-ash">Shipping{order.codFee ? ' and COD' : ''} charges ({inr(quote.shippingKept)}) are not refundable. A courier collects the items from your address once the return is approved; your refund is credited within 2 working days after the pickup.</p>}
            </div>
          )}
          {action === 'return' && (
            <fieldset className="space-y-4 border-t border-fog pt-4">
              <legend className="label">Where should we send your refund?</legend>
              <p className="text-[13px] text-graphite">{order.paymentMethod === 'cod' ? 'You paid cash on delivery, so we send the refund to your UPI ID or bank account once the return is approved.' : 'Paid online: the refund goes back to your original payment method automatically. We use these details only if that is not possible.'}</p>
              <div className="flex gap-6 text-[14px]">
                <label className="flex items-center gap-2"><input type="radio" name="refundMethod" checked={refund.method === 'upi'} onChange={() => setRefund({ ...refund, method: 'upi' })} /> UPI</label>
                <label className="flex items-center gap-2"><input type="radio" name="refundMethod" checked={refund.method === 'bank'} onChange={() => setRefund({ ...refund, method: 'bank' })} /> Bank account</label>
              </div>
              {refund.method === 'upi' ? (
                <div>
                  <label htmlFor="upiId" className="label">UPI ID</label>
                  <input id="upiId" className="input" required autoComplete="off" pattern="[A-Za-z0-9._\-]{2,256}@[A-Za-z][A-Za-z0-9.\-]{1,64}" title="e.g. name@okicici" placeholder="name@okicici" value={refund.upiId} onChange={setR('upiId')} />
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="accName" className="label">Account holder name</label>
                    <input id="accName" className="input" required minLength={2} maxLength={100} autoComplete="off" value={refund.accountName} onChange={setR('accountName')} />
                  </div>
                  <div>
                    <label htmlFor="accNo" className="label">Account number</label>
                    <input id="accNo" className="input" required inputMode="numeric" autoComplete="off" pattern="[0-9 ]{9,22}" title="9–18 digits" value={refund.accountNumber} onChange={setR('accountNumber')} />
                  </div>
                  <div>
                    <label htmlFor="ifsc" className="label">IFSC code</label>
                    <input id="ifsc" className="input uppercase" required autoComplete="off" pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}" title="e.g. HDFC0001234" placeholder="HDFC0001234" value={refund.ifsc} onChange={setR('ifsc')} />
                  </div>
                </div>
              )}
            </fieldset>
          )}
          {action === 'cancel' && order.paymentMethod === 'razorpay' && order.paymentStatus === 'paid' && <p className="text-[13px] text-graphite">Your payment {order.gatewayFee ? <>of {inr(Math.max(0, order.total - order.gatewayFee - (order.refundedAmount || 0) - (order.refundFeesKept || 0) - instantFee))} ({inr(order.total)} paid, less the {inr(order.gatewayFee)} payment gateway fee{instantFee ? <> and the {inr(instantFee)} instant refund charge</> : null}, which are non-refundable)</> : <>(less the non-refundable payment gateway fee{instantFee ? <> and {inr(instantFee)} instant refund charge</> : null})</>} is refunded automatically to your original payment method as soon as you cancel, as an instant refund. It usually reaches your account within minutes (5–7 working days if your bank does not support instant refunds).</p>}
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className="btn">{busy ? <Spinner /> : action === 'cancel' ? 'Confirm cancellation' : 'Submit request'}</button>
            <button type="button" onClick={() => setAction(null)} className="btn-outline">Go back</button>
          </div>
        </form>
      )}
    </div>
  );
}
