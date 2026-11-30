'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { OrderItems, OrderProgress, OrderTotals, StatusBadge, Timeline } from '@/components/OrderBits';
import { Spinner } from '@/components/Icons';
import { api, errorMessage } from '@/lib/api';
import type { Order } from '@/lib/types';
import { formatDate } from '@/lib/utils';

export default function OrderDetailPage({ params }: { params: { id: string } }) {
  const { toast } = useStore();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [action, setAction] = useState<'cancel' | 'return' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/orders/mine/${params.id}`).then((r) => setOrder(r.order)).catch((e) => setError(errorMessage(e)));
  }, [params.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !action) return;
    setBusy(true);
    try {
      const res = await api(`/orders/mine/${order._id}/${action}`, { body: { reason } });
      setOrder(res.order);
      setAction(null);
      setReason('');
      toast(action === 'cancel' ? 'Order cancelled' : 'Return requested — we will be in touch');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy(false);
  };

  if (error) return <div><p className="border border-red-700 bg-red-50 px-4 py-3 text-[14px] text-red-800" role="alert">{error}</p><Link href="/account/orders" className="link-underline mt-6">Back to orders</Link></div>;
  if (!order) return <div className="skeleton h-96" />;

  const a = order.shippingAddress;
  const canCancel = ['pending', 'confirmed', 'processing'].includes(order.status);
  const canReturn = order.status === 'delivered' && (!order.deliveredAt || Date.now() - new Date(order.deliveredAt).getTime() < 7 * 24 * 3600 * 1000);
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
          <div className="bg-bone p-6"><OrderTotals order={order} /><p className="mt-4 text-[12px] text-ash">{order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Paid online (Razorpay)'}</p></div>
          <div>
            <h3 className="eyebrow mb-3">Delivery address</h3>
            <p className="text-[14px] leading-6">{a.fullName}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</p>
          </div>
        </div>
      </div>

      <div>
        <h3 className="eyebrow mb-4">Order history</h3>
        <Timeline timeline={order.timeline} />
      </div>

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
          {action === 'cancel' && order.paymentStatus === 'paid' && <p className="text-[13px] text-graphite">Your payment will be refunded to the original payment method within 5–7 working days.</p>}
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className="btn">{busy ? <Spinner /> : action === 'cancel' ? 'Confirm cancellation' : 'Submit request'}</button>
            <button type="button" onClick={() => setAction(null)} className="btn-outline">Go back</button>
          </div>
        </form>
      )}
    </div>
  );
}
