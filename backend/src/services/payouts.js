import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';

/**
 * RazorpayX Payouts: sends money from the store's RazorpayX balance to a customer's UPI ID or bank account.
 * Used to refund Cash-on-Delivery orders (there is no online payment to reverse for those).
 * Needs RAZORPAYX_ACCOUNT_NUMBER (RazorpayX → Account details). Uses the Razorpay API keys unless
 * RAZORPAYX_KEY_ID / RAZORPAYX_KEY_SECRET are set.
 */
export const payoutsConfigured = () => !!(env.razorpayx.accountNumber && env.razorpayx.keyId && env.razorpayx.keySecret);

/** Payout states that mean the money did not (or will not) reach the customer. */
export const PAYOUT_FAILED = ['reversed', 'rejected', 'cancelled', 'failed'];

async function x(path, { method = 'GET', body, idempotencyKey } = {}) {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      authorization: `Basic ${Buffer.from(`${env.razorpayx.keyId}:${env.razorpayx.keySecret}`).toString('base64')}`,
      'content-type': 'application/json',
      ...(idempotencyKey ? { 'X-Payout-Idempotency': idempotencyKey } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(502, `RazorpayX payout failed: ${data?.error?.description || `HTTP ${res.status}`}`);
  return data;
}

/** Human-readable destination, e.g. "UPI name@okicici" or "Bank A/c ••••1234 (HDFC0001234)". */
export function describeRefundTo(t) {
  if (!t?.method) return '';
  if (t.method === 'upi') return `UPI ${t.upiId}`;
  return `Bank A/c ••••${String(t.accountNumber || '').slice(-4)} (${t.ifsc})`;
}

export async function createRefundPayout(order, amount) {
  const t = order.refundTo;
  if (!t?.method) throw new ApiError(400, 'The customer has not given UPI or bank details for this refund');
  const contact = {
    name: String(t.accountName || order.shippingAddress?.fullName || 'Customer').slice(0, 50),
    email: order.email,
    contact: String(order.shippingAddress?.phone || '').replace(/\D/g, '').slice(-10) || undefined,
    type: 'customer',
    reference_id: order.orderNumber,
  };
  const fund_account =
    t.method === 'upi'
      ? { account_type: 'vpa', vpa: { address: t.upiId }, contact }
      : { account_type: 'bank_account', bank_account: { name: t.accountName, ifsc: t.ifsc, account_number: t.accountNumber }, contact };
  return x('/payouts', {
    method: 'POST',
    // Same order + same refund step => same key, so a double click or retry never pays twice.
    idempotencyKey: `refund-${order._id}-${Math.round(order.refundedAmount * 100)}`,
    body: {
      account_number: env.razorpayx.accountNumber,
      amount: Math.round(amount * 100),
      currency: 'INR',
      mode: t.method === 'upi' ? 'UPI' : 'IMPS',
      purpose: 'refund',
      fund_account,
      queue_if_low_balance: true,
      reference_id: order.orderNumber,
      narration: `JIVE refund ${order.orderNumber}`.replace(/[^A-Za-z0-9 ]/g, '').slice(0, 30),
    },
  });
}

export const fetchPayout = (id) => x(`/payouts/${encodeURIComponent(id)}`);
