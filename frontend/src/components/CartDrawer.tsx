'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from './StoreProvider';
import Img from './Img';
import { CloseIcon, MinusIcon, PlusIcon } from './Icons';
import { inr, itemKey } from '@/lib/utils';

export function QtyStepper({ qty, max, onChange, small = false }: { qty: number; max: number; onChange: (n: number) => void; small?: boolean }) {
  const size = small ? 'h-8 w-8' : 'h-12 w-12';
  return (
    <div className="inline-flex items-center border border-fog">
      <button type="button" onClick={() => onChange(qty - 1)} disabled={qty <= 1} aria-label="Decrease quantity" className={`${size} flex items-center justify-center disabled:opacity-30`}><MinusIcon className="h-3.5 w-3.5" /></button>
      <span className={`${small ? 'w-7 text-[13px]' : 'w-10 text-[15px]'} text-center font-medium tabular-nums`} aria-live="polite">{qty}</span>
      <button type="button" onClick={() => onChange(qty + 1)} disabled={qty >= max} aria-label="Increase quantity" className={`${size} flex items-center justify-center disabled:opacity-30`}><PlusIcon className="h-3.5 w-3.5" /></button>
    </div>
  );
}

export default function CartDrawer({ freeShippingAbove = 0 }: { freeShippingAbove?: number }) {
  const { cart, cartOpen, setCartOpen, cartSubtotal, cartCount, updateQty, removeItem } = useStore();
  const pathname = usePathname();

  useEffect(() => setCartOpen(false), [pathname, setCartOpen]);
  useEffect(() => {
    if (!cartOpen) return;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setCartOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [cartOpen, setCartOpen]);

  const remaining = freeShippingAbove ? Math.max(0, freeShippingAbove - cartSubtotal) : 0;
  const progress = freeShippingAbove ? Math.min(100, (cartSubtotal / freeShippingAbove) * 100) : 0;

  return (
    <AnimatePresence>
      {cartOpen && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] bg-black/50" onClick={() => setCartOpen(false)}>
          <motion.aside initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'tween', duration: 0.4, ease: [0.22, 1, 0.36, 1] }} className="ml-auto flex h-full w-full max-w-md flex-col bg-white" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Shopping cart">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-fog px-5">
              <h2 className="text-[12px] font-semibold uppercase tracking-label">Your cart ({cartCount})</h2>
              <button onClick={() => setCartOpen(false)} aria-label="Close cart" className="-mr-2 p-2"><CloseIcon /></button>
            </div>

            {freeShippingAbove > 0 && cart.length > 0 && (
              <div className="border-b border-fog px-5 py-4">
                <p className="mb-2 text-[12px]">{remaining > 0 ? <>Add <strong>{inr(remaining)}</strong> more for free shipping</> : <strong>You have unlocked free shipping</strong>}</p>
                <div className="h-1 bg-mist"><div className="h-full bg-ink transition-all duration-500" style={{ width: `${progress}%` }} /></div>
              </div>
            )}

            {cart.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 px-8 text-center">
                <p className="font-display text-3xl uppercase">Your cart is empty</p>
                <p className="text-[14px] text-ash">Start with the pieces everyone is wearing.</p>
                <Link href="/collections/best-sellers" className="btn">Shop best sellers</Link>
              </div>
            ) : (
              <>
                <ul className="flex-1 divide-y divide-mist overflow-y-auto px-5">
                  {cart.map((item) => {
                    const key = itemKey(item);
                    return (
                      <li key={key} className="flex gap-4 py-5">
                        <Link href={`/products/${item.slug}`} className="relative aspect-[3/4] w-24 shrink-0 overflow-hidden bg-mist"><Img src={item.image} alt={item.name} sizes="96px" /></Link>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <Link href={`/products/${item.slug}`} className="truncate text-[14px] font-medium">{item.name}</Link>
                          <p className="mt-1 text-[12px] uppercase tracking-wider text-ash">{item.size} / {item.color}</p>
                          {item.stock === 0 && <p className="mt-1 text-[12px] font-medium text-red-700">Sold out — remove to continue</p>}
                          <div className="mt-auto flex items-end justify-between pt-3">
                            <QtyStepper small qty={item.qty} max={Math.min(10, item.stock || 10)} onChange={(n) => updateQty(key, n)} />
                            <div className="text-right">
                              <p className="text-[14px] font-semibold tabular-nums">{inr(item.price * item.qty)}</p>
                              <button onClick={() => removeItem(key)} className="mt-1 text-[11px] uppercase tracking-wider text-ash underline underline-offset-4 hover:text-ink">Remove</button>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="shrink-0 border-t border-fog p-5">
                  <div className="mb-1 flex justify-between text-[15px] font-semibold"><span>Subtotal</span><span className="tabular-nums">{inr(cartSubtotal)}</span></div>
                  <p className="mb-4 text-[12px] text-ash">Shipping, discounts and taxes are calculated at checkout.</p>
                  <Link href="/checkout" className="btn w-full">Checkout</Link>
                  <Link href="/cart" className="mt-3 block text-center text-[12px] font-semibold uppercase tracking-label underline underline-offset-4">View cart</Link>
                </div>
              </>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
