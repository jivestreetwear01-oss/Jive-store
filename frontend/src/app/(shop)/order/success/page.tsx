'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckIcon } from '@/components/Icons';
import { OrderItems, OrderTotals, PageLoader, useRequireAuth } from '@/components/OrderBits';
import { api, errorMessage } from '@/lib/api';
import type { Order } from '@/lib/types';

function Success() {
  const { ready } = useRequireAuth();
  const id = useSearchParams().get('order');
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready) return;
    if (!id) return setError('No order was specified.');
    api(`/orders/mine/${id}`).then((r) => setOrder(r.order)).catch((e) => setError(errorMessage(e)));
  }, [ready, id]);

  if (error) {
    return (
      <section className="container flex min-h-[55vh] flex-col items-center justify-center text-center">
        <h1 className="display text-5xl">We could not load this order</h1>
        <p className="mt-4 text-graphite">{error}</p>
        <Link href="/account/orders" className="btn mt-7">View my orders</Link>
      </section>
    );
  }
  if (!order) return <PageLoader />;

  const a = order.shippingAddress;
  return (
    <section className="container max-w-3xl py-14 md:py-20">
      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 16 }} className="flex h-16 w-16 items-center justify-center rounded-full bg-ink text-white"><CheckIcon className="h-8 w-8" /></motion.div>
      <p className="eyebrow mb-3 mt-8">Order {order.orderNumber}</p>
      <h1 className="display text-5xl md:text-7xl">Thank you, {a.fullName.split(' ')[0]}.</h1>
      <p className="mt-5 max-w-lg text-[15px] leading-7 text-graphite">
        {order.paymentMethod === 'cod' ? 'Your Cash on Delivery order is confirmed.' : 'Your payment was received and your order is confirmed.'} We have emailed the details to <strong>{order.email}</strong> and will send tracking as soon as it ships.
      </p>

      <div className="mt-10 grid gap-8 border-t border-fog pt-8 md:grid-cols-2">
        <div>
          <h2 className="eyebrow mb-3">Delivering to</h2>
          <p className="text-[14px] leading-6">{a.fullName}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</p>
        </div>
        <div>
          <h2 className="eyebrow mb-3">Payment</h2>
          <p className="text-[14px] leading-6">{order.paymentMethod === 'cod' ? 'Cash on Delivery — pay when it arrives' : 'Paid online via Razorpay'}</p>
        </div>
      </div>

      <div className="mt-8 border-t border-fog pt-4"><OrderItems items={order.items} /></div>
      <div className="mt-4 bg-bone p-6"><OrderTotals order={order} /></div>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link href={`/account/orders/${order._id}`} className="btn">Track this order</Link>
        <Link href="/collections/all" className="btn-outline">Continue shopping</Link>
      </div>
    </section>
  );
}

export default function OrderSuccessPage() {
  return <Suspense fallback={<PageLoader />}><Success /></Suspense>;
}
