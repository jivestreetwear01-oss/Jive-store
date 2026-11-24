'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { CloseIcon, Spinner } from '@/components/Icons';
import { OrderItems, PageLoader, useRequireAuth } from '@/components/OrderBits';
import { api, errorMessage } from '@/lib/api';
import { payWithRazorpay } from '@/lib/razorpay';
import type { Order } from '@/lib/types';
import { inr } from '@/lib/utils';

function Failure() {
  const { ready, user } = useRequireAuth();
  const { clearCart } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get('order');
  const [order, setOrder] = useState<Order | null>(null);
  const [message, setMessage] = useState(params.get('reason') || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready || !id) return;
    api(`/orders/mine/${id}`)
      .then((r) => {
        // The webhook may have confirmed the payment after the window closed.
        if (r.order.paymentStatus === 'paid') router.replace(`/order/success?order=${id}`);
        else setOrder(r.order);
      })
      .catch(() => {});
  }, [ready, id, router]);

  const retry = async () => {
    if (!order) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await api(`/orders/mine/${order._id}/retry-payment`, { method: 'POST' });
      const result = await payWithRazorpay(res.razorpay, res.order, user);
      if (result.status === 'paid') {
        clearCart();
        router.push(`/order/success?order=${order._id}`);
        return;
      }
      setMessage(result.message || 'The payment was not completed.');
    } catch (err) {
      setMessage(errorMessage(err));
    }
    setBusy(false);
  };

  if (!ready) return <PageLoader />;

  return (
    <section className="container max-w-3xl py-14 md:py-20">
      <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-red-700 text-red-700"><CloseIcon className="h-8 w-8" /></div>
      <p className="eyebrow mb-3 mt-8">{order ? `Order ${order.orderNumber}` : 'Payment'}</p>
      <h1 className="display text-5xl md:text-7xl">Payment not completed</h1>
      <p className="mt-5 max-w-lg text-[15px] leading-7 text-graphite">
        No order has been confirmed. If money left your account, your bank will reverse it automatically within 5–7 working days — or the order will be confirmed on its own once the payment reaches us.
      </p>
      {message && <p className="mt-5 border border-red-700 bg-red-50 px-4 py-3 text-[14px] text-red-800" role="alert">{message}</p>}

      {order && (
        <>
          <div className="mt-8 border-t border-fog pt-4"><OrderItems items={order.items} /></div>
          <p className="mt-2 flex justify-between border-t border-fog pt-4 text-[16px] font-semibold"><span>Amount due</span><span className="tabular-nums">{inr(order.total)}</span></p>
        </>
      )}

      <div className="mt-10 flex flex-wrap gap-3">
        {order && <button onClick={retry} disabled={busy} className="btn">{busy ? <><Spinner /> Opening…</> : 'Try payment again'}</button>}
        <Link href="/checkout" className="btn-outline">Back to checkout</Link>
        <Link href="/contact" className="btn-outline">Contact support</Link>
      </div>
    </section>
  );
}

export default function OrderFailurePage() {
  return <Suspense fallback={<PageLoader />}><Failure /></Suspense>;
}
