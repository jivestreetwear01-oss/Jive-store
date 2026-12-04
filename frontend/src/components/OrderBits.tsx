'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useStore } from './StoreProvider';
import Img from './Img';
import { CheckIcon, Spinner } from './Icons';
import type { Order } from '@/lib/types';
import { formatDate, inr, STATUS_LABEL } from '@/lib/utils';

/** Redirects signed-out visitors to /login and returns the user once the session is known. */
export function useRequireAuth() {
  const { user, authReady } = useStore();
  const router = useRouter();
  useEffect(() => {
    if (authReady && !user) router.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [authReady, user, router]);
  return { user, ready: authReady && !!user };
}

export const PageLoader = () => (<div className="flex min-h-[55vh] items-center justify-center"><Spinner className="h-7 w-7" /></div>);

const TONES: Record<string, string> = {
  delivered: 'bg-emerald-100 text-emerald-900',
  paid: 'bg-emerald-100 text-emerald-900',
  cancelled: 'bg-red-100 text-red-900',
  failed: 'bg-red-100 text-red-900',
  returned: 'bg-red-100 text-red-900',
  refunded: 'bg-amber-100 text-amber-900',
  partially_refunded: 'bg-amber-100 text-amber-900',
  return_requested: 'bg-amber-100 text-amber-900',
  return_approved: 'bg-amber-100 text-amber-900',
  shipped: 'bg-sky-100 text-sky-900',
  out_for_delivery: 'bg-sky-100 text-sky-900',
};

export const StatusBadge = ({ status }: { status: string }) => (
  <span className={`inline-block whitespace-nowrap px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${TONES[status] || 'bg-mist text-ink'}`}>{STATUS_LABEL[status] || status}</span>
);

const FLOW = ['confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered'];

/** Horizontal progress tracker used on order detail and order tracking. */
export function OrderProgress({ status }: { status: string }) {
  if (['cancelled', 'returned', 'return_requested', 'return_approved'].includes(status)) {
    return <p className="border border-fog px-4 py-3 text-[14px]">This order is <strong>{(STATUS_LABEL[status] || status).toLowerCase()}</strong>.</p>;
  }
  const at = FLOW.indexOf(status);
  return (
    <ol className="grid grid-cols-5 gap-1" aria-label="Order progress">
      {FLOW.map((s, i) => {
        const done = i <= at;
        return (
          <li key={s} aria-current={i === at ? 'step' : undefined}>
            <span className={`block h-1 ${done ? 'bg-ink' : 'bg-fog'}`} />
            <span className={`mt-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wider md:text-[11px] ${done ? 'text-ink' : 'text-ash'}`}>
              {done && <CheckIcon className="hidden h-3.5 w-3.5 shrink-0 sm:block" />}
              {STATUS_LABEL[s]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function Timeline({ timeline }: { timeline: { status: string; note: string; at: string }[] }) {
  return (
    <ol className="space-y-4 border-l border-fog pl-5">
      {[...timeline].reverse().map((t, i) => (
        <li key={i} className="relative">
          <span className={`absolute -left-[25px] top-1.5 h-2 w-2 rounded-full ${i === 0 ? 'bg-ink' : 'bg-fog'}`} />
          <p className="text-[14px] font-medium">{STATUS_LABEL[t.status] || t.status}</p>
          {t.note && <p className="text-[13px] text-graphite">{t.note}</p>}
          <time className="text-[12px] text-ash" dateTime={t.at}>{formatDate(t.at, true)}</time>
        </li>
      ))}
    </ol>
  );
}

export function OrderItems({ items }: { items: Order['items'] }) {
  return (
    <ul className="divide-y divide-mist">
      {items.map((i, n) => (
        <li key={n} className="flex gap-4 py-4">
          <span className="relative block aspect-[3/4] w-16 shrink-0 overflow-hidden bg-mist"><Img src={i.image} alt="" sizes="64px" /></span>
          <span className="min-w-0 flex-1">
            {i.slug ? <Link href={`/products/${i.slug}`} className="block truncate text-[14px] font-medium hover:underline">{i.name}</Link> : <span className="block truncate text-[14px] font-medium">{i.name}</span>}
            <span className="text-[12px] uppercase tracking-wider text-ash">{i.size} / {i.color} × {i.qty}</span>
          </span>
          {i.price != null && <span className="text-[14px] font-medium tabular-nums">{inr(i.price * i.qty)}</span>}
        </li>
      ))}
    </ul>
  );
}

export function OrderTotals({ order }: { order: Order }) {
  const row = 'flex justify-between';
  return (
    <dl className="space-y-2.5 text-[14px]">
      <div className={row}><dt>Subtotal</dt><dd className="tabular-nums">{inr(order.subtotal)}</dd></div>
      {!!order.couponDiscount && <div className={row}><dt>Coupon {order.couponCode && `(${order.couponCode})`}</dt><dd className="tabular-nums">− {inr(order.couponDiscount)}</dd></div>}
      {!!order.prepaidDiscount && <div className={row}><dt>Prepaid discount</dt><dd className="tabular-nums">− {inr(order.prepaidDiscount)}</dd></div>}
      <div className={row}><dt>Shipping</dt><dd className="tabular-nums">{order.shipping ? inr(order.shipping) : 'Free'}</dd></div>
      {!!order.codFee && <div className={row}><dt>COD fee</dt><dd className="tabular-nums">{inr(order.codFee)}</dd></div>}
      {!order.taxInclusive && <div className={row}><dt>GST ({order.taxRate}%)</dt><dd className="tabular-nums">{inr(order.tax)}</dd></div>}
      <div className={`${row} border-t border-fog pt-3 text-[16px] font-semibold`}><dt>Total</dt><dd className="tabular-nums">{inr(order.total)}</dd></div>
      {order.taxInclusive && <p className="text-right text-[12px] text-ash">Includes {inr(order.tax)} GST</p>}
      {!!order.refundedAmount && <div className={`${row} text-amber-800`}><dt>Refunded</dt><dd className="tabular-nums">{inr(order.refundedAmount)}</dd></div>}
      {!!order.refundedAmount && order.paymentMethod === 'razorpay' && (!!order.gatewayFee || !!order.refundFeesKept) && <p className="text-right text-[12px] text-ash">Non-refundable: {[order.gatewayFee ? `payment gateway fee ${inr(order.gatewayFee)}` : '', order.refundFeesKept ? `instant refund charge ${inr(order.refundFeesKept)}` : ''].filter(Boolean).join(' · ')}</p>}
    </dl>
  );
}

const REFUND_STATE: Record<string, { label: string; tone: string; note: string }> = {
  pending: { label: 'Refund started', tone: 'border-amber-700 bg-amber-50 text-amber-900', note: 'Sent to your original payment method as an instant refund. It usually reaches your account within minutes; if your bank does not support instant refunds, it takes 5–7 working days.' },
  processed: { label: 'Refunded', tone: 'border-green-700 bg-green-50 text-green-900', note: 'Processed to your original payment method. If you cannot see it yet, quote the bank reference to your bank.' },
  failed: { label: 'Refund retrying', tone: 'border-red-700 bg-red-50 text-red-900', note: 'Your bank could not accept the refund. Our team is retrying it and will email you.' },
};

/** Customer view of the online refunds on an order (cancellations, returns). */
export function RefundStatus({ order }: { order: Order }) {
  const refunds = order.refunds || [];
  const owed = order.status === 'cancelled' && order.paymentMethod === 'razorpay' && ['paid', 'partially_refunded'].includes(order.paymentStatus) && !refunds.some((r) => r.status !== 'failed') && !order.items.every((i) => i.wholesale);
  if (!refunds.length && !owed) return null;
  return (
    <div className="space-y-3">
      <h3 className="eyebrow">Refund</h3>
      {refunds.map((r) => {
        const s = REFUND_STATE[r.status] || REFUND_STATE.pending;
        return (
          <div key={r.id} className={`border p-4 text-[14px] ${s.tone}`}>
            <p className="flex flex-wrap justify-between gap-2 font-semibold"><span>{s.label}{r.speed === 'instant' && r.status !== 'failed' ? ' (instant)' : ''}</span><span className="tabular-nums">{inr(r.amount)}</span></p>
            <p className="mt-1 text-[13px]">{s.note}</p>
            {!!r.feeKept && <p className="mt-1 text-[12px]">{inr(r.feeKept)} instant refund charge deducted</p>}
            <p className="mt-2 text-[12px] opacity-80">Started {formatDate(r.at, true)}{r.processedAt ? ` · processed ${formatDate(r.processedAt, true)}` : ''}{r.arn ? ` · bank reference (ARN) ${r.arn}` : ''}</p>
          </div>
        );
      })}
      {owed && <p className="border border-amber-700 bg-amber-50 p-4 text-[14px] text-amber-900">Your refund is being processed by our team and will go back to your original payment method. We will email you once it is sent.</p>}
    </div>
  );
}
