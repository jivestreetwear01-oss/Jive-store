'use client';

import { useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { OrderItems, OrderProgress, StatusBadge, Timeline } from '@/components/OrderBits';
import { FormError } from '@/components/auth';
import { Spinner } from '@/components/Icons';
import { api, errorMessage } from '@/lib/api';
import { formatDate, inr } from '@/lib/utils';

export default function TrackOrderPage() {
  const { user } = useStore();
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [order, setOrder] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setOrder(null);
    try {
      const res = await api(`/orders/track?orderNumber=${encodeURIComponent(orderNumber.trim())}&email=${encodeURIComponent((email || user?.email || '').trim())}`);
      setOrder(res.order);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <section className="container max-w-3xl py-12 md:py-20">
      <p className="eyebrow mb-3">Order status</p>
      <h1 className="display text-5xl md:text-7xl">Track your order</h1>
      <p className="mt-5 max-w-lg text-[15px] leading-7 text-graphite">Enter the order number from your confirmation email and the email address you ordered with.</p>

      <form onSubmit={submit} className="mt-9 grid gap-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div><label htmlFor="tr-num" className="label">Order number</label><input id="tr-num" required className="input uppercase" placeholder="JV…" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value.toUpperCase())} /></div>
        <div><label htmlFor="tr-email" className="label">Email</label><input id="tr-email" type="email" required className="input" autoComplete="email" value={email || user?.email || ''} onChange={(e) => setEmail(e.target.value)} /></div>
        <button type="submit" disabled={busy} className="btn">{busy ? <Spinner /> : 'Track'}</button>
      </form>
      <div className="mt-5"><FormError message={error} /></div>

      {order && (
        <div className="mt-12 space-y-8 border-t border-fog pt-10">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="display text-4xl">Order {order.orderNumber}</h2>
              <p className="mt-2 text-[13px] text-ash">Placed {formatDate(order.createdAt)} · {inr(order.total)} · Shipping to {order.city} {order.pincode}</p>
            </div>
            <StatusBadge status={order.status} />
          </div>
          <OrderProgress status={order.status} />
          {order.tracking?.number && (
            <div className="border border-fog p-5 text-[14px]">
              <p className="eyebrow mb-2">Courier</p>
              <p>{order.tracking.carrier} · <strong>{order.tracking.number}</strong></p>
              {order.tracking.url && <a href={order.tracking.url} target="_blank" rel="noopener noreferrer" className="link-underline mt-3">Track with courier</a>}
            </div>
          )}
          <div className="grid gap-8 md:grid-cols-2">
            <div><h3 className="eyebrow mb-3">Items</h3><OrderItems items={order.items} /></div>
            <div><h3 className="eyebrow mb-4">History</h3><Timeline timeline={order.timeline} /></div>
          </div>
        </div>
      )}
    </section>
  );
}
