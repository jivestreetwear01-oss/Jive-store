'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import Img from '@/components/Img';
import AddressFields, { EMPTY_ADDRESS, validateAddress } from '@/components/AddressForm';
import { Spinner } from '@/components/Icons';
import { api, errorMessage } from '@/lib/api';
import { payWithRazorpay } from '@/lib/razorpay';
import type { Address, Quote } from '@/lib/types';
import { inr, itemKey } from '@/lib/utils';
import { unitPrice } from '@/lib/wholesale';

const COUPON_KEY = 'jive_coupon';
type Method = 'razorpay' | 'cod';

export default function CheckoutPage() {
  const { user, authReady, cart, clearCart, toast, wholesaleQty } = useStore();
  const router = useRouter();
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [selected, setSelected] = useState<string>('new');
  const [draft, setDraft] = useState<Address>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<Partial<Record<keyof Address, string>>>({});
  const [save, setSave] = useState(true);
  const [method, setMethod] = useState<Method>('razorpay');
  const [code, setCode] = useState('');
  const [applied, setApplied] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(false); // stops the "empty cart" redirect after a successful order

  useEffect(() => {
    if (authReady && !user) router.replace('/login?next=/checkout');
  }, [authReady, user, router]);

  useEffect(() => {
    const saved = window.sessionStorage.getItem(COUPON_KEY) || '';
    setCode(saved);
    setApplied(saved);
  }, []);

  useEffect(() => {
    if (!user) return;
    setDraft((d) => ({ ...d, fullName: d.fullName || user.name, phone: d.phone || user.phone || '' }));
    api('/users/me/addresses')
      .then(({ addresses: list }) => {
        setAddresses(list);
        const def = list.find((a: Address) => a.isDefault) || list[0];
        if (def?._id) setSelected(def._id);
      })
      .catch(() => setAddresses([]));
  }, [user]);

  const raw = cart.map((i) => ({ productId: i.productId, size: i.size, color: i.color, qty: i.qty }));
  const sig = cart.map((i) => `${itemKey(i)}:${i.qty}`).join(',');

  useEffect(() => {
    if (!cart.length) return;
    let cancelled = false;
    api('/orders/quote', { body: { items: raw, couponCode: applied, paymentMethod: method } })
      .then(({ quote: q }) => {
        if (cancelled) return;
        setQuote(q);
        setQuoteError('');
        // If the chosen method is switched off (or COD limit exceeded), fall back to the other one.
        const other: Method = method === 'cod' ? 'razorpay' : 'cod';
        if (!q.methods[method] && q.methods[other]) setMethod(other);
      })
      .catch((err) => !cancelled && setQuoteError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, applied, method]);

  const applyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    setApplied(c);
    window.sessionStorage.setItem(COUPON_KEY, c);
  };

  const place = async () => {
    setError('');
    const body: any = { items: raw, couponCode: quote?.couponCode || '', paymentMethod: method };
    if (selected === 'new') {
      const errs = validateAddress(draft);
      setErrors(errs);
      if (Object.keys(errs).length) {
        setError('Please complete your delivery address.');
        document.getElementById('delivery')?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      body.address = { fullName: draft.fullName.trim(), phone: draft.phone.trim(), line1: draft.line1.trim(), line2: (draft.line2 || '').trim(), city: draft.city.trim(), state: draft.state, pincode: draft.pincode.trim(), isDefault: false };
      body.saveAddress = save;
    } else body.addressId = selected;

    setPlacing(true);
    try {
      const res = await api('/orders', { body });
      if (method === 'cod') {
        setFinished(true);
        clearCart();
        window.sessionStorage.removeItem(COUPON_KEY);
        router.push(`/order/success?order=${res.order._id}`);
        return;
      }
      const result = await payWithRazorpay(res.razorpay, res.order, user);
      if (result.status === 'paid') {
        setFinished(true);
        clearCart();
        window.sessionStorage.removeItem(COUPON_KEY);
        router.push(`/order/success?order=${res.order._id}`);
      } else {
        router.push(`/order/failure?order=${res.order._id}${result.message ? `&reason=${encodeURIComponent(result.message)}` : ''}`);
      }
    } catch (err) {
      setError(errorMessage(err));
      setPlacing(false);
    }
  };

  if (!authReady || !user) return <div className="flex min-h-[60vh] items-center justify-center"><Spinner className="h-7 w-7" /></div>;

  if (!cart.length && !finished) {
    return (
      <section className="container flex min-h-[55vh] flex-col items-center justify-center text-center">
        <h1 className="display text-5xl">Nothing to check out</h1>
        <p className="mt-4 text-graphite">Your cart is empty.</p>
        <Link href="/collections/all" className="btn mt-7">Shop all</Link>
      </section>
    );
  }

  const step = 'flex h-7 w-7 items-center justify-center rounded-full bg-ink text-[12px] font-semibold text-white';
  const blocked = placing || !quote || !!quoteError || cart.some((i) => i.stock === 0);

  return (
    <section className="container py-10 md:py-16">
      <h1 className="display text-5xl md:text-7xl">Checkout</h1>
      <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="space-y-12 lg:col-span-7">
          {/* 1. Contact */}
          <div>
            <h2 className="mb-5 flex items-center gap-3 text-[13px] font-semibold uppercase tracking-label"><span className={step}>1</span> Contact</h2>
            <p className="border border-fog px-4 py-3.5 text-[14px]">{user.name} · <span className="text-graphite">{user.email}</span></p>
          </div>

          {/* 2. Delivery */}
          <div id="delivery" className="scroll-mt-28">
            <h2 className="mb-5 flex items-center gap-3 text-[13px] font-semibold uppercase tracking-label"><span className={step}>2</span> Delivery address</h2>
            {addresses === null ? (
              <div className="skeleton h-24" />
            ) : (
              <div className="space-y-3" role="radiogroup" aria-label="Delivery address">
                {addresses.map((a) => (
                  <label key={a._id} className={`flex cursor-pointer gap-4 border p-4 transition-colors ${selected === a._id ? 'border-ink' : 'border-fog hover:border-ash'}`}>
                    <input type="radio" name="address" checked={selected === a._id} onChange={() => setSelected(a._id!)} className="mt-1 h-4 w-4 accent-black" />
                    <span className="text-[14px] leading-6">
                      <strong>{a.fullName}</strong> · {a.phone}{a.isDefault && <span className="ml-2 bg-mist px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">Default</span>}<br />
                      <span className="text-graphite">{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.pincode}</span>
                    </span>
                  </label>
                ))}
                <label className={`flex cursor-pointer items-center gap-4 border p-4 transition-colors ${selected === 'new' ? 'border-ink' : 'border-fog hover:border-ash'}`}>
                  <input type="radio" name="address" checked={selected === 'new'} onChange={() => setSelected('new')} className="h-4 w-4 accent-black" />
                  <span className="text-[14px] font-medium">{addresses.length ? 'Use a new address' : 'Add your delivery address'}</span>
                </label>
                {selected === 'new' && (
                  <div className="border border-fog p-5">
                    <AddressFields value={draft} onChange={setDraft} errors={errors} />
                    <label className="mt-5 flex cursor-pointer items-center gap-3 text-[14px]"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} className="h-4 w-4 accent-black" /> Save this address for next time</label>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Payment */}
          <div>
            <h2 className="mb-5 flex items-center gap-3 text-[13px] font-semibold uppercase tracking-label"><span className={step}>3</span> Payment</h2>
            <div className="space-y-3" role="radiogroup" aria-label="Payment method">
              <label className={`flex cursor-pointer gap-4 border p-4 transition-colors ${method === 'razorpay' ? 'border-ink' : 'border-fog'} ${quote && !quote.methods.razorpay ? 'cursor-not-allowed opacity-50' : ''}`}>
                <input type="radio" name="pay" checked={method === 'razorpay'} disabled={!!quote && !quote.methods.razorpay} onChange={() => setMethod('razorpay')} className="mt-1 h-4 w-4 accent-black" />
                <span className="flex-1 text-[14px]">
                  <strong>Pay online</strong>{!!quote?.prepaidDiscountPercent && <span className="ml-2 bg-ink px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">Extra {quote.prepaidDiscountPercent}% off</span>}
                  <span className="mt-1 block text-[13px] text-graphite">UPI, credit card, debit card, net banking — secured by Razorpay</span>
                </span>
              </label>
              <label className={`flex gap-4 border p-4 transition-colors ${method === 'cod' ? 'border-ink' : 'border-fog'} ${quote && !quote.methods.cod ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
                <input type="radio" name="pay" checked={method === 'cod'} disabled={!!quote && !quote.methods.cod} onChange={() => setMethod('cod')} className="mt-1 h-4 w-4 accent-black" />
                <span className="flex-1 text-[14px]">
                  <strong>Cash on Delivery</strong>
                  <span className="mt-1 block text-[13px] text-graphite">{quote && !quote.methods.cod ? (quote.wholesaleQty ? 'Not available for wholesale items: online payment only' : 'Not available for this order') : 'Pay in cash or UPI when your order arrives. A small handling fee applies.'}</span>
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-5" aria-label="Order summary">
          <div className="sticky top-24 bg-bone p-6 md:p-8">
            <h2 className="text-[12px] font-semibold uppercase tracking-label">Your order</h2>
            <ul className="mt-5 max-h-72 divide-y divide-fog overflow-y-auto">
              {cart.map((i) => (
                <li key={itemKey(i)} className="flex gap-4 py-3">
                  <span className="relative block aspect-[3/4] w-14 shrink-0 overflow-hidden bg-mist">
                    <Img src={i.image} alt="" sizes="56px" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{i.name}</span>
                    <span className="text-[12px] text-ash">{i.size} / {i.color} × {i.qty}</span>
                    {i.stock === 0 && <span className="block text-[12px] font-medium text-red-700">Sold out</span>}
                  </span>
                  <span className="text-[13px] font-medium tabular-nums">{inr(unitPrice(i, wholesaleQty) * i.qty)}</span>
                </li>
              ))}
            </ul>

            <form onSubmit={applyCoupon} className="mt-5 flex gap-2">
              <label htmlFor="co-coupon" className="sr-only">Coupon code</label>
              <input id="co-coupon" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Coupon code" maxLength={30} className="input h-11 uppercase" />
              <button type="submit" disabled={!code.trim()} className="btn-outline h-11 shrink-0 px-5">Apply</button>
            </form>
            {applied && quote?.couponCode && <p className="mt-2 text-[13px] text-emerald-800">Code <strong>{quote.couponCode}</strong> applied</p>}
            {applied && quote?.couponError && <p className="field-error" role="alert">{quote.couponError}</p>}

            {quote ? (
              <>
                <dl className="mt-6 space-y-3 text-[14px]">
                  {!!quote.wholesaleQty && <div className="flex justify-between text-[12px] text-ash"><dt>Wholesale qty</dt><dd className="tabular-nums">{quote.wholesaleQty} pcs · {quote.wholesaleTier} price</dd></div>}
                  {!!quote.wholesaleQty && <div className="border border-ink px-3 py-2 text-[12px] font-semibold"><dt>Wholesale items are online payment only (no COD), non-returnable and non-refundable, and orders with them can't be cancelled online.</dt></div>}
                  <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{inr(quote.subtotal)}</dd></div>
                  {!!quote.couponDiscount && <div className="flex justify-between text-emerald-800"><dt>Coupon ({quote.couponCode})</dt><dd className="tabular-nums">− {inr(quote.couponDiscount)}</dd></div>}
                  {!!quote.prepaidDiscount && <div className="flex justify-between text-emerald-800"><dt>Prepaid discount ({quote.prepaidDiscountPercent}%)</dt><dd className="tabular-nums">− {inr(quote.prepaidDiscount)}</dd></div>}
                  <div className="flex justify-between"><dt>Shipping</dt><dd className="tabular-nums">{quote.shipping ? inr(quote.shipping) : 'Free'}</dd></div>
                  {!!quote.codFee && <div className="flex justify-between"><dt>COD handling fee</dt><dd className="tabular-nums">{inr(quote.codFee)}</dd></div>}
                  {!quote.taxInclusive && <div className="flex justify-between"><dt>GST ({quote.taxRate}%)</dt><dd className="tabular-nums">{inr(quote.tax)}</dd></div>}
                </dl>
                <div className="mt-5 flex items-baseline justify-between border-t border-fog pt-5">
                  <span className="text-[15px] font-semibold">Total</span>
                  <span className="text-2xl font-semibold tabular-nums">{inr(quote.total)}</span>
                </div>
                {quote.taxInclusive && <p className="mt-1 text-right text-[12px] text-ash">Includes {inr(quote.tax)} GST ({quote.taxRate}%)</p>}
                <p className="mt-3 text-[12px] text-ash">Estimated delivery: {quote.estimatedDelivery}</p>
              </>
            ) : (
              !quoteError && <div className="skeleton mt-6 h-32" />
            )}

            {(quoteError || error) && <p className="mt-4 border border-red-700 bg-red-50 px-3 py-2.5 text-[13px] text-red-800" role="alert">{quoteError || error}{quoteError && <> <Link href="/cart" className="underline">Review cart</Link></>}</p>}

            <button onClick={place} disabled={blocked} className="btn mt-6 w-full">
              {placing ? <><Spinner /> Processing…</> : method === 'cod' ? `Place order · ${quote ? inr(quote.total) : ''}` : `Pay ${quote ? inr(quote.total) : ''}`}
            </button>
            <p className="mt-4 text-center text-[11px] leading-5 text-ash">By placing this order you agree to our <Link href="/policies/terms" className="underline">Terms</Link> and <Link href="/policies/returns" className="underline">Return policy</Link>.</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
