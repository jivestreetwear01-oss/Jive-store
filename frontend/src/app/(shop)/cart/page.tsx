'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import Img from '@/components/Img';
import { QtyStepper, WholesaleNote } from '@/components/CartDrawer';
import { RecentlyViewed } from '@/components/ProductView';
import { Spinner, TrashIcon } from '@/components/Icons';
import { api, errorMessage } from '@/lib/api';
import type { Quote } from '@/lib/types';
import { inr, itemKey } from '@/lib/utils';
import { lineMax, unitPrice } from '@/lib/wholesale';

const COUPON_KEY = 'jive_coupon';

export default function CartPage() {
  const { cart, updateQty, removeItem, setCart, cartSubtotal, authReady, wholesaleQty } = useStore();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [code, setCode] = useState('');
  const [applied, setApplied] = useState('');
  const [refreshed, setRefreshed] = useState(false);

  useEffect(() => {
    const saved = window.sessionStorage.getItem(COUPON_KEY) || '';
    setCode(saved);
    setApplied(saved);
  }, []);

  // Once per visit, refresh prices and stock from the server.
  useEffect(() => {
    if (!authReady || refreshed || !cart.length) return;
    setRefreshed(true);
    api('/cart/refresh', { body: { items: cart.map((i) => ({ productId: i.productId, size: i.size, color: i.color, qty: i.qty })) } })
      .then((r) => setCart(r.items))
      .catch(() => {});
  }, [authReady, refreshed, cart, setCart]);

  const sig = cart.map((i) => `${itemKey(i)}:${i.qty}`).join(',');
  useEffect(() => {
    if (!cart.length) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const { quote: q } = await api('/orders/quote', { body: { items: cart.map((i) => ({ productId: i.productId, size: i.size, color: i.color, qty: i.qty })), couponCode: applied, paymentMethod: 'cod' } });
        if (cancelled) return;
        setQuote(q);
        setError('');
      } catch (err) {
        if (!cancelled) setError(errorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, applied]);

  const applyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    setApplied(c);
    window.sessionStorage.setItem(COUPON_KEY, c);
  };
  const clearCoupon = () => {
    setApplied('');
    setCode('');
    window.sessionStorage.removeItem(COUPON_KEY);
  };

  if (!cart.length) {
    return (
      <>
        <section className="container flex min-h-[55vh] flex-col items-center justify-center py-20 text-center">
          <p className="eyebrow mb-3">Cart</p>
          <h1 className="display text-5xl md:text-7xl">Your cart is empty</h1>
          <p className="mt-5 max-w-sm text-[15px] text-graphite">Nothing here yet. The good stuff is one click away.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/collections/new-arrivals" className="btn">Shop new arrivals</Link>
            <Link href="/collections/best-sellers" className="btn-outline">Best sellers</Link>
          </div>
        </section>
        <RecentlyViewed />
      </>
    );
  }

  return (
    <section className="container py-10 md:py-16">
      <h1 className="display text-5xl md:text-7xl">Cart</h1>
      <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="hidden border-b border-ink pb-3 text-[11px] font-semibold uppercase tracking-label md:grid md:grid-cols-12">
            <span className="col-span-6">Product</span><span className="col-span-3 text-center">Quantity</span><span className="col-span-3 text-right">Total</span>
          </div>
          <ul className="divide-y divide-mist">
            {cart.map((item) => {
              const key = itemKey(item);
              return (
                <li key={key} className="grid grid-cols-12 items-center gap-4 py-6">
                  <div className="col-span-12 flex gap-4 md:col-span-6">
                    <Link href={`/products/${item.slug}`} className="relative aspect-[3/4] w-24 shrink-0 overflow-hidden bg-mist md:w-28"><Img src={item.image} alt={item.name} sizes="112px" /></Link>
                    <div className="min-w-0">
                      <Link href={`/products/${item.slug}`} className="text-[15px] font-medium hover:underline hover:underline-offset-4">{item.name}</Link>
                      <p className="mt-1 text-[12px] uppercase tracking-wider text-ash">{item.size} / {item.color}</p>
                      <p className="mt-2 text-[14px] tabular-nums">{inr(unitPrice(item, wholesaleQty))}{item.tiers && ' / pc'} {item.mrp > unitPrice(item, wholesaleQty) && <s className="ml-1 text-[12px] text-ash">{inr(item.mrp)}</s>}</p>
                      {item.stock === 0 && <p className="mt-2 text-[12px] font-medium text-red-700">Sold out — please remove</p>}
                    </div>
                  </div>
                  <div className="col-span-7 flex items-center gap-3 md:col-span-3 md:justify-center">
                    <QtyStepper small qty={item.qty} max={lineMax(item)} onChange={(n) => updateQty(key, n)} />
                    <button onClick={() => removeItem(key)} aria-label={`Remove ${item.name}`} className="p-2 text-ash hover:text-ink"><TrashIcon /></button>
                  </div>
                  <p className="col-span-5 text-right text-[15px] font-semibold tabular-nums md:col-span-3">{inr(unitPrice(item, wholesaleQty) * item.qty)}</p>
                </li>
              );
            })}
          </ul>
          <Link href="/collections/all" className="link-underline mt-6">Continue shopping</Link>
        </div>

        <aside className="lg:col-span-4" aria-label="Order summary">
          <div className="sticky top-24 bg-bone p-6 md:p-8">
            <h2 className="text-[12px] font-semibold uppercase tracking-label">Order summary</h2>
            {wholesaleQty > 0 && <div className="mt-4"><WholesaleNote qty={wholesaleQty} /></div>}

            <form onSubmit={applyCoupon} className="mt-6 flex gap-2">
              <label htmlFor="coupon" className="sr-only">Coupon code</label>
              <input id="coupon" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Coupon code" className="input h-11 uppercase" maxLength={30} />
              <button type="submit" disabled={!code.trim()} className="btn-outline h-11 shrink-0 px-5">Apply</button>
            </form>
            {applied && quote?.couponCode && (
              <p className="mt-2 flex items-center justify-between text-[13px] text-emerald-800"><span>Code <strong>{quote.couponCode}</strong> applied</span><button onClick={clearCoupon} className="underline underline-offset-4">Remove</button></p>
            )}
            {applied && quote?.couponError && <p className="field-error" role="alert">{quote.couponError} <button onClick={clearCoupon} className="ml-1 underline">Clear</button></p>}

            <dl className="mt-6 space-y-3 text-[14px]">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{inr(quote?.subtotal ?? cartSubtotal)}</dd></div>
              {!!quote?.couponDiscount && <div className="flex justify-between text-emerald-800"><dt>Coupon discount</dt><dd className="tabular-nums">− {inr(quote.couponDiscount)}</dd></div>}
              <div className="flex justify-between"><dt>Shipping</dt><dd className="tabular-nums">{quote ? (quote.shipping ? inr(quote.shipping) : 'Free') : '—'}</dd></div>
              {quote && !quote.taxInclusive && <div className="flex justify-between"><dt>GST ({quote.taxRate}%)</dt><dd className="tabular-nums">{inr(quote.tax)}</dd></div>}
            </dl>
            <div className="mt-5 flex items-baseline justify-between border-t border-fog pt-5">
              <span className="text-[15px] font-semibold">Estimated total</span>
              <span className="text-xl font-semibold tabular-nums">{loading && !quote ? <Spinner /> : inr(quote ? quote.total - quote.codFee : cartSubtotal)}</span>
            </div>
            {quote?.taxInclusive && <p className="mt-1 text-right text-[12px] text-ash">Includes {inr(quote.tax)} GST</p>}
            {!!quote?.prepaidDiscountPercent && <p className="mt-4 border border-ink px-3 py-2.5 text-[12px]">Pay online and get an extra <strong>{quote.prepaidDiscountPercent}% off</strong> at checkout.</p>}
            {!!quote?.savings && <p className="mt-3 text-[13px] text-emerald-800">You are saving {inr(quote.savings + quote.couponDiscount)} on this order</p>}
            {error && <p className="field-error" role="alert">{error}</p>}

            <Link href="/checkout" aria-disabled={!!error} className={`btn mt-6 w-full ${error ? 'pointer-events-none opacity-50' : ''}`}>Proceed to checkout</Link>
            <p className="mt-4 text-center text-[11px] uppercase tracking-wider text-ash">Secure payments by Razorpay</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
