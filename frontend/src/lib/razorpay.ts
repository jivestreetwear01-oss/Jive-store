import { api, errorMessage } from './api';
import type { Order, User } from './types';

declare global {
  interface Window { Razorpay?: any }
}

let loading: Promise<boolean> | null = null;

export function loadRazorpay(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (!loading) {
    loading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = () => resolve(true);
      s.onerror = () => {
        loading = null;
        resolve(false);
      };
      document.body.appendChild(s);
    });
  }
  return loading;
}

export type PayResult = { status: 'paid' | 'dismissed' | 'failed'; message?: string };

/**
 * Opens Razorpay Checkout (UPI, cards, net banking, wallets) and resolves once the payment is
 * verified by OUR server. The browser callback alone is never treated as proof of payment.
 */
export async function payWithRazorpay(rzp: { keyId: string; orderId: string; amount: number; currency: string }, order: Order, user: User | null): Promise<PayResult> {
  if (!(await loadRazorpay())) return { status: 'failed', message: 'Could not load the payment window. Check your connection or disable ad-blockers and try again.' };

  return new Promise<PayResult>((resolve) => {
    let settled = false;
    const done = (r: PayResult) => {
      if (!settled) {
        settled = true;
        resolve(r);
      }
    };

    const checkout = new window.Razorpay({
      key: rzp.keyId,
      amount: rzp.amount,
      currency: rzp.currency,
      order_id: rzp.orderId,
      name: 'JIVE',
      description: `Order ${order.orderNumber}`,
      prefill: { name: order.shippingAddress.fullName, email: user?.email || order.email, contact: order.shippingAddress.phone },
      notes: { orderNumber: order.orderNumber },
      theme: { color: '#0a0a0a' },
      retry: { enabled: true, max_count: 3 },
      handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        try {
          await api('/payments/verify', { body: resp });
          done({ status: 'paid' });
        } catch (err) {
          done({ status: 'failed', message: errorMessage(err) });
        }
      },
      modal: {
        confirm_close: true,
        ondismiss: () => {
          api('/payments/failed', { body: { razorpay_order_id: rzp.orderId, reason: 'Payment window closed' } }).catch(() => {});
          done({ status: 'dismissed' });
        },
      },
    });
    checkout.open();
  });
}
