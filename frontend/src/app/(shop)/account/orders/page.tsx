'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import Img from '@/components/Img';
import { StatusBadge } from '@/components/OrderBits';
import { api, errorMessage } from '@/lib/api';
import type { Order } from '@/lib/types';
import { formatDate, inr } from '@/lib/utils';

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/orders/mine').then((r) => setOrders(r.orders)).catch((e) => setError(errorMessage(e)));
  }, []);

  if (error) return <p className="border border-red-700 bg-red-50 px-4 py-3 text-[14px] text-red-800" role="alert">{error}</p>;
  if (!orders) return <div className="space-y-4">{[0, 1, 2].map((i) => (<div key={i} className="skeleton h-32" />))}</div>;

  if (!orders.length) {
    return (
      <div className="border border-fog px-6 py-16 text-center">
        <p className="font-display text-3xl uppercase">No orders yet</p>
        <p className="mt-3 text-[14px] text-graphite">When you place an order it will show up here.</p>
        <Link href="/collections/new-arrivals" className="btn mt-7">Start shopping</Link>
      </div>
    );
  }

  return (
    <ul className="space-y-5">
      {orders.map((o) => (
        <li key={o._id} className="border border-fog">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-fog bg-bone px-5 py-4">
            <div className="text-[13px]">
              <p className="font-semibold">Order {o.orderNumber}</p>
              <p className="text-ash">{formatDate(o.createdAt)} · {o.items.reduce((n, i) => n + i.qty, 0)} item(s) · {inr(o.total)}</p>
            </div>
            <div className="flex items-center gap-2">
              {o.paymentMethod === 'razorpay' && o.paymentStatus !== 'paid' && <StatusBadge status={o.paymentStatus === 'pending' ? 'failed' : o.paymentStatus} />}
              <StatusBadge status={o.status} />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex gap-2">
              {o.items.slice(0, 4).map((i, n) => (<span key={n} className="relative block aspect-[3/4] w-14 overflow-hidden bg-mist"><Img src={i.image} alt={i.name} sizes="56px" /></span>))}
              {o.items.length > 4 && <span className="flex aspect-[3/4] w-14 items-center justify-center bg-mist text-[12px] font-semibold">+{o.items.length - 4}</span>}
            </div>
            <Link href={`/account/orders/${o._id}`} className="btn-outline h-11">View details</Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
