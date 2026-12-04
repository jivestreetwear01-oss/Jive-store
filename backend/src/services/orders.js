import crypto from 'crypto';
import Razorpay from 'razorpay';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Coupon from '../models/Coupon.js';
import Cart from '../models/Cart.js';
import Payment from '../models/Payment.js';
import Setting from '../models/Setting.js';
import { env } from '../config/env.js';
import { ApiError, escapeHtml, round2 } from '../utils/http.js';
import { sendMail, sendOrderMail } from '../utils/mailer.js';
import { createRefundPayout, describeRefundTo, PAYOUT_FAILED, payoutsConfigured } from './payouts.js';
import { invoiceFileName, renderInvoicePdf } from './invoice.js';

let rzp = null;
export function razorpay() {
  if (!env.razorpay.keyId || !env.razorpay.keySecret) throw new ApiError(503, 'Online payments are not configured yet. Add Razorpay keys to the server .env file.', 'PAYMENT_CONFIG');
  if (!rzp) rzp = new Razorpay({ key_id: env.razorpay.keyId, key_secret: env.razorpay.keySecret });
  return rzp;
}

export const newOrderNumber = () => `JV${Date.now().toString(36).toUpperCase()}${crypto.randomInt(10, 99)}`;

// Atomically reserves stock per variant; rolls back if any line fails.
export async function deductStock(order) {
  if (order.stockDeducted) return true;
  const done = [];
  for (const it of order.items) {
    const r = await Product.updateOne(
      { _id: it.product, variants: { $elemMatch: { size: it.size, color: it.color, stock: { $gte: it.qty } } } },
      { $inc: { 'variants.$.stock': -it.qty, sold: it.qty } }
    );
    if (!r.modifiedCount) {
      for (const d of done) await Product.updateOne({ _id: d.product, variants: { $elemMatch: { size: d.size, color: d.color } } }, { $inc: { 'variants.$.stock': d.qty, sold: -d.qty } });
      return false;
    }
    done.push(it);
  }
  order.stockDeducted = true;
  return true;
}

/**
 * COD orders: hold the items when the order is placed. They come off what the website can sell
 * (so the same piece can't be sold twice) but stay counted as in hand until the order ships.
 */
export async function reserveStock(order) {
  if (order.stockDeducted || order.stockReserved) return true;
  const done = [];
  for (const it of order.items) {
    const r = await Product.updateOne(
      { _id: it.product, variants: { $elemMatch: { size: it.size, color: it.color, stock: { $gte: it.qty } } } },
      { $inc: { 'variants.$.stock': -it.qty, 'variants.$.reserved': it.qty } }
    );
    if (!r.modifiedCount) {
      for (const d of done) await Product.updateOne({ _id: d.product, variants: { $elemMatch: { size: d.size, color: d.color } } }, { $inc: { 'variants.$.stock': d.qty, 'variants.$.reserved': -d.qty } });
      return false;
    }
    done.push(it);
  }
  order.stockReserved = true;
  return true;
}

/** COD order shipped: the held items leave the warehouse (reserved → sold). */
export async function commitReservedStock(order) {
  if (!order.stockReserved) return;
  for (const it of order.items) {
    await Product.updateOne({ _id: it.product, variants: { $elemMatch: { size: it.size, color: it.color } } }, { $inc: { 'variants.$.reserved': -it.qty, sold: it.qty } });
  }
  order.stockReserved = false;
  order.stockDeducted = true;
}

/** COD order cancelled before shipping: the held items go back on sale. */
async function releaseReservedStock(order) {
  if (!order.stockReserved) return;
  for (const it of order.items) {
    await Product.updateOne({ _id: it.product, variants: { $elemMatch: { size: it.size, color: it.color } } }, { $inc: { 'variants.$.stock': it.qty, 'variants.$.reserved': -it.qty } });
  }
  order.stockReserved = false;
}

/** Puts an order's items back on sale, whether they were only held (COD) or already sold. */
export async function returnItemsToStock(order) {
  await releaseReservedStock(order);
  await restoreStock(order);
}

const SHIPPED_STATES = ['shipped', 'out_for_delivery', 'delivered'];

export async function restoreStock(order) {
  if (!order.stockDeducted) return;
  for (const it of order.items) {
    await Product.updateOne({ _id: it.product, variants: { $elemMatch: { size: it.size, color: it.color } } }, { $inc: { 'variants.$.stock': it.qty, sold: -it.qty } });
  }
  order.stockDeducted = false;
}

export function pushTimeline(order, status, note = '') {
  order.timeline.push({ status, note, at: new Date() });
}

/** "Order confirmed" email with the PDF invoice attached. Never throws (sends without the PDF if it fails). */
export async function sendOrderConfirmation(order) {
  let attachments = [];
  try {
    attachments = [{ filename: invoiceFileName(order), content: await renderInvoicePdf(order) }];
  } catch (err) {
    console.error('[invoice] could not render', order.orderNumber, err.message);
  }
  return sendOrderMail(order.email, order, 'Order confirmed', attachments.length ? 'Thank you for shopping with JIVE. Your invoice is attached to this email.' : '', attachments);
}

const STATUS_MAIL = { confirmed: 'Order confirmed', processing: 'We are packing your order', shipped: 'Your order has shipped', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Order cancelled', returned: 'Return accepted — refund on its way' };

/**
 * Moves an order to a new status: stock, COD collection, timeline entry and customer email.
 * Shared by the admin panel and courier (Shiprocket) updates. Caller saves the order.
 */
export async function applyOrderStatus(order, status, note = '', { silent = false } = {}) {
  if (!status || status === order.status) {
    if (note) pushTimeline(order, order.status, note);
    return false;
  }
  if (order.status === 'cancelled' || order.status === 'returned') throw new ApiError(400, `A ${order.status} order cannot be reopened`);
  if (status === 'cancelled' || status === 'returned') await returnItemsToStock(order);
  else if (order.stockReserved) {
    // COD: items leave the warehouse when the order ships.
    if (SHIPPED_STATES.includes(status)) await commitReservedStock(order);
  } else if (!order.stockDeducted && !(await deductStock(order))) throw new ApiError(409, 'Not enough stock to fulfil this order');
  order.status = status;
  if (status === 'delivered') {
    order.deliveredAt = new Date();
    if (order.paymentMethod === 'cod' && order.paymentStatus === 'pending') {
      order.paymentStatus = 'paid';
      order.paidAt = new Date();
      await Payment.updateOne({ order: order._id, provider: 'cod' }, { status: 'cod_collected' });
    }
  }
  pushTimeline(order, status, note);
  if (silent) return true;
  if (status === 'confirmed') sendOrderConfirmation(order);
  else if (STATUS_MAIL[status]) sendOrderMail(order.email, order, STATUS_MAIL[status]);
  return true;
}

/** True when a COD order reached the customer, i.e. the cash was collected even if nobody marked it. */
export const codWasDelivered = (order) => order.paymentMethod === 'cod' && (!!order.deliveredAt || (order.timeline || []).some((t) => t.status === 'delivered'));

/** Marks the cash of a delivered COD order as collected (older orders were sometimes left "pending"). */
export async function settleDeliveredCod(order) {
  if (order.paymentStatus !== 'pending' || !codWasDelivered(order)) return;
  order.paymentStatus = 'paid';
  order.paidAt = order.paidAt || order.deliveredAt || new Date();
  await Payment.updateOne({ order: order._id, provider: 'cod' }, { status: 'cod_collected' });
}

/**
 * What a customer gets back for a return: only the price paid for the items (after discounts) —
 * the original shipping charge and COD fee are kept — minus the return pickup fee (Settings → Shipping).
 */
/** Wholesale blanks can never be returned or refunded. */
export const hasWholesale = (order) => (order.items || []).some((i) => i.wholesale);
export const isWholesaleOnly = (order) => !!order.items?.length && order.items.every((i) => i.wholesale);
export const WHOLESALE_NO_RETURN = 'Wholesale blanks are non-returnable and non-refundable.';

/** Razorpay's charge for one instant refund (₹), held back from that refund. Online payments only. */
export const instantRefundFeeOf = (order) => (order.paymentMethod === 'razorpay' ? Math.max(0, Number(env.instantRefundFee) || 0) : 0);

/** Razorpay's fee (incl. GST) on an online payment, in ₹. Store policy: it is deducted from every refund. */
export const gatewayFeeOf = (order) => (order.paymentMethod === 'razorpay' ? Number(order.gatewayFee) || 0 : 0);

/**
 * Makes sure the order knows its Razorpay fee (older orders were saved without it). Throws if Razorpay
 * cannot tell us, so a refund never goes out without the fee taken off. Caller saves the order.
 */
export async function ensureGatewayFee(order) {
  if (order.paymentMethod !== 'razorpay' || order.gatewayFee != null) return gatewayFeeOf(order);
  if (!order.razorpayPaymentId) throw new ApiError(400, 'No Razorpay payment is attached to this order');
  let p;
  try {
    p = await razorpay().payments.fetch(order.razorpayPaymentId);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, `Could not read the Razorpay fee for this payment: ${err?.error?.description || err.message}`, 'REFUND_FAILED');
  }
  if (p.fee == null) throw new ApiError(400, 'Razorpay has not reported the fee for this payment yet. Please try again in a few minutes.', 'REFUND_FAILED');
  order.gatewayFee = round2(Number(p.fee) / 100);
  return order.gatewayFee;
}

export function computeReturnQuote(order, returnFee = 0) {
  const kept = round2((order.shipping || 0) + (order.codFee || 0));
  // Only regular items are refundable: take out the wholesale items' share of what was paid
  // (discounts are spread across the order in proportion to item value).
  const lineTotal = (order.items || []).reduce((n, i) => n + i.price * i.qty, 0);
  const wholesaleTotal = (order.items || []).reduce((n, i) => n + (i.wholesale ? i.price * i.qty : 0), 0);
  const refundableShare = lineTotal ? 1 - wholesaleTotal / lineTotal : 1;
  const itemsPaid = round2(Math.max(0, order.total - kept) * refundableShare);
  const paid = ['paid', 'partially_refunded'].includes(order.paymentStatus) || (order.paymentStatus === 'pending' && codWasDelivered(order));
  const fee = round2(Math.min(Math.max(0, Number(returnFee) || 0), itemsPaid));
  // Razorpay's payment fee is not refunded (see gatewayFeeOf).
  const gatewayFee = round2(Math.min(gatewayFeeOf(order), Math.max(0, itemsPaid - fee)));
  const stillRefundable = paid ? refundableAmount(order) : 0;
  // refundBase: what comes off the order; the customer receives it minus the instant-refund charge.
  const refundBase = round2(Math.max(0, Math.min(itemsPaid - fee - gatewayFee, stillRefundable)));
  const instantFee = round2(Math.min(instantRefundFeeOf(order), refundBase));
  return { itemsPaid, shippingKept: kept, returnFee: fee, gatewayFee, instantFee, refundBase, refund: round2(refundBase - instantFee), paid, wholesaleExcluded: round2(wholesaleTotal) };
}

export async function returnQuote(order) {
  // Older paid orders: read the Razorpay fee first so the quote shows what will really be refunded.
  if (['paid', 'partially_refunded'].includes(order.paymentStatus)) await ensureGatewayFee(order).catch(() => {});
  const site = await Setting.getSite().catch(() => null);
  return computeReturnQuote(order, site?.shipping?.returnFee ?? 0);
}

/** Amount that can still be refunded (0 if the order was never paid). */
export const refundableAmount = (order) => (['paid', 'partially_refunded'].includes(order.paymentStatus) ? round2(Math.max(0, order.total - gatewayFeeOf(order) - (order.refundedAmount || 0) - (order.refundFeesKept || 0))) : 0);

/**
 * Refunds money on an order. Online (Razorpay) orders are refunded to the customer's original
 * payment method automatically; COD refunds are recorded here and settled by the store (UPI / bank).
 * Throws before changing anything if Razorpay rejects the refund. Caller saves the order.
 */
export async function refundOrder(order, amount, note = '', { instant = false, receipt = '', reason = 'manual' } = {}) {
  if (!['paid', 'partially_refunded'].includes(order.paymentStatus)) throw new ApiError(400, 'Only paid orders can be refunded');
  // Idempotency: a refund with this receipt is already on the order → never refund twice.
  const already = receipt && (order.refunds || []).find((r) => r.receipt === receipt && r.status !== 'failed');
  if (already) return { refundId: already.id, amount: already.amount, existing: true };
  await ensureGatewayFee(order);
  amount = round2(amount);
  const remaining = refundableAmount(order);
  if (!(amount > 0)) throw new ApiError(400, 'Refund amount must be more than ₹0');
  if (amount > remaining) throw new ApiError(400, `Maximum refundable amount is ₹${remaining}`);
  // Instant refunds (online payments): Razorpay's per-refund charge is held back from what the customer gets.
  let feeKept = order.paymentMethod === 'razorpay' && instant ? round2(Math.min(instantRefundFeeOf(order), amount)) : 0;
  let send = round2(amount - feeKept);
  if (order.paymentMethod === 'razorpay' && send < 1) throw new ApiError(400, `After the ₹${feeKept} instant refund charge there is nothing left to refund (Razorpay's minimum refund is ₹1)`);

  let refundId = `manual_${Date.now()}`;
  let how = order.paymentMethod === 'razorpay' ? 'sent to the original payment method (Razorpay)' : 'recorded (COD — pay the customer by UPI / bank)';
  if (order.paymentMethod === 'cod' && payoutsConfigured() && order.refundTo?.method) {
    // COD: send the money from the RazorpayX balance straight to the customer's UPI / bank.
    const p = await createRefundPayout(order, amount);
    refundId = p.id;
    const to = describeRefundTo(order.refundTo);
    order.payout = { id: p.id, status: p.status, amount, utr: p.utr || '', to, failureReason: '', at: new Date() };
    how = `sent to the customer's ${to} via RazorpayX`;
  } else if (order.paymentMethod === 'razorpay') {
    if (!order.razorpayPaymentId) throw new ApiError(400, 'No Razorpay payment is attached to this order');
    let r;
    try {
      // If an earlier attempt reached Razorpay but the order was never saved (crash, timeout), reuse that refund.
      if (receipt) {
        const list = await razorpay().payments.fetchMultipleRefund(order.razorpayPaymentId, { count: 100 });
        r = (list?.items || []).find((x) => x.receipt === receipt && x.status !== 'failed');
      }
      // speed 'optimum' = Razorpay instant refund when the customer's bank/card supports it (credited in minutes,
      // small Razorpay fee), otherwise a normal refund.
      r ||= await razorpay().payments.refund(order.razorpayPaymentId, { amount: Math.round(send * 100), ...(instant ? { speed: 'optimum' } : {}), ...(receipt ? { receipt } : {}), notes: { orderNumber: order.orderNumber, reason: note.slice(0, 250) } });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      // 4xx so the admin sees Razorpay's reason (5xx messages are hidden in production).
      const reason = err?.error?.description || err?.message || 'unknown error';
      console.error('[refund] Razorpay refused', order.orderNumber, order.razorpayPaymentId, JSON.stringify(err?.error || err?.message || err));
      throw new ApiError(400, `Razorpay refused the refund: ${reason}`, 'REFUND_FAILED');
    }
    refundId = r.id;
    send = round2(Number(r.amount) / 100);
    feeKept = round2(Math.max(0, amount - send));
    if (r.speed_processed === 'instant') how = 'sent instantly to the original payment method (Razorpay instant refund)';
    order.refunds.push({ id: r.id, amount: send, feeKept, status: r.status || 'pending', reason, receipt, speed: r.speed_processed || r.speed_requested || '', arn: r.acquirer_data?.arn || '', at: new Date(), processedAt: r.status === 'processed' ? new Date() : undefined });
  }

  order.refundedAmount = round2(order.refundedAmount + send);
  order.refundFeesKept = round2((order.refundFeesKept || 0) + feeKept);
  const left = round2(order.total - gatewayFeeOf(order) - order.refundedAmount - order.refundFeesKept);
  order.paymentStatus = left <= 0 ? 'refunded' : 'partially_refunded';
  pushTimeline(order, order.status, `Refund of ₹${send} ${how}${feeKept ? ` (₹${feeKept} instant refund charge deducted)` : ''}${note ? ` — ${note}` : ''}`);
  await Payment.updateOne(
    order.paymentMethod === 'razorpay' ? { razorpayPaymentId: order.razorpayPaymentId } : { order: order._id, provider: 'cod' },
    { status: order.paymentStatus === 'refunded' ? 'refunded' : 'partially_refunded', $push: { refunds: { refundId, amount: send, note } } }
  );
  return { refundId, amount: send, feeKept };
}

/**
 * Applies a RazorpayX payout status (webhook or manual refresh). If the payout failed, the refund is
 * undone on the order so it shows as refundable again and the store can retry. Caller saves the order.
 */
export async function applyPayoutUpdate(order, p) {
  if (!order.payout?.id || order.payout.id !== p.id || order.payout.status === p.status) return false;
  const prev = order.payout.status;
  order.payout.status = p.status;
  if (p.utr) order.payout.utr = p.utr;
  const reason = p.status_details?.description || p.failure_reason || '';
  order.payout.failureReason = reason;
  if (PAYOUT_FAILED.includes(p.status) && !PAYOUT_FAILED.includes(prev)) {
    order.refundedAmount = round2(Math.max(0, order.refundedAmount - order.payout.amount));
    order.paymentStatus = order.refundedAmount > 0 ? 'partially_refunded' : 'paid';
    pushTimeline(order, order.status, `Refund payout ${p.status}${reason ? ` — ${reason}` : ''}. The store will retry the refund.`);
    await Payment.updateOne({ order: order._id, provider: 'cod' }, { status: order.paymentStatus === 'paid' ? 'cod_collected' : 'partially_refunded' });
    notifyStore(`Refund payout ${p.status} — ${order.orderNumber}`, `<p>The RazorpayX refund of ₹${order.payout.amount} to ${escapeHtml(order.payout.to)} was <strong>${escapeHtml(p.status)}</strong>${reason ? `: ${escapeHtml(reason)}` : ''}.</p><p>The order is refundable again — open it in the admin and use “Process refund”.</p>`);
  } else if (p.status === 'processed') {
    pushTimeline(order, order.status, `Refund of ₹${order.payout.amount} credited to ${order.payout.to}${p.utr ? ` (UTR ${p.utr})` : ''}`);
  }
  return true;
}

/**
 * What a cancelled, paid online order gets back: everything paid, except the wholesale items' share
 * (wholesale blanks are non-refundable), minus anything already refunded.
 */
export function cancelRefundAmount(order) {
  const lineTotal = (order.items || []).reduce((n, i) => n + i.price * i.qty, 0);
  const wholesaleTotal = (order.items || []).reduce((n, i) => n + (i.wholesale ? i.price * i.qty : 0), 0);
  const share = lineTotal ? 1 - wholesaleTotal / lineTotal : 1;
  return round2(Math.max(0, Math.min(order.total * share - gatewayFeeOf(order), refundableAmount(order))));
}

const cancelReceipt = (order) => `cancel-${order.orderNumber}`;

/**
 * Cancelled order → refund the online payment to the original payment method through Razorpay.
 * COD and unpaid orders have nothing to refund. Safe to call twice: the receipt makes it idempotent.
 * Never throws: if Razorpay refuses, the store is told to refund by hand. Caller saves the order.
 * Returns { refunded, amount, error }.
 */
export async function refundOnCancel(order) {
  if (order.paymentMethod !== 'razorpay' || !['paid', 'partially_refunded'].includes(order.paymentStatus)) return { refunded: false, amount: 0 };
  const done = (order.refunds || []).find((r) => r.receipt === cancelReceipt(order) && r.status !== 'failed');
  if (done) return { refunded: true, amount: done.amount, existing: true };
  let amount = cancelRefundAmount(order);
  if (amount - instantRefundFeeOf(order) < 1) return { refunded: false, amount: 0 }; // nothing left after the charge
  try {
    await ensureGatewayFee(order); // the Razorpay fee is not refunded
    amount = cancelRefundAmount(order);
    if (amount - instantRefundFeeOf(order) < 1) return { refunded: false, amount: 0 };
  } catch (err) {
    amount = 0;
    console.error('[refund] fee lookup failed', order.orderNumber, err.message);
    pushTimeline(order, order.status, 'Your refund is being processed by our team');
    notifyStore(`Refund needed — cancelled order ${order.orderNumber}`, `<p>Order <strong>${escapeHtml(order.orderNumber)}</strong> was cancelled, but the refund could not start:</p><p>${escapeHtml(err.message)}</p><p>Open the order in the admin and use “Process refund”.</p>`);
    return { refunded: false, amount: round2(order.total), error: err.message };
  }
  if (!(amount > 0)) return { refunded: false, amount: 0 };
  try {
    const r = await refundOrder(order, amount, 'Order cancelled', { instant: true, reason: 'cancel', receipt: cancelReceipt(order) });
    return { refunded: true, amount: r.amount };
  } catch (err) {
    console.error('[refund] cancel refund failed', order.orderNumber, err.message);
    pushTimeline(order, order.status, 'Your refund is being processed by our team');
    notifyStore(
      `Refund needed — cancelled order ${order.orderNumber}`,
      `<p>Order <strong>${escapeHtml(order.orderNumber)}</strong> was cancelled, but the automatic Razorpay refund of ₹${amount} failed:</p><p>${escapeHtml(err.message)}</p><p>Open the order in the admin and use “Process refund”.</p>`
    );
    return { refunded: false, amount, error: err.message };
  }
}

const feeNote = (order) => {
  const parts = [gatewayFeeOf(order) > 0 && `the ₹${gatewayFeeOf(order).toFixed(2)} payment gateway fee`, instantRefundFeeOf(order) > 0 && `the ₹${instantRefundFeeOf(order).toFixed(2)} instant refund charge`].filter(Boolean);
  return parts.length ? ` (₹${order.total.toFixed(2)} paid, less ${parts.join(' and ')}, which are non-refundable)` : '';
};
const refundMailText = (order, amount) =>
  `Your refund of ₹${Number(amount).toFixed(2)}${feeNote(order)} has been sent to your original payment method (card / UPI / net banking / wallet) as an instant refund. It usually reaches your account within minutes; if your bank does not support instant refunds, it takes 5–7 working days.`;

/** "Order cancelled" email, with the refund (if any) explained. */
export function sendCancelMail(order, { refunded, amount }) {
  const paidOnline = order.paymentMethod === 'razorpay' && ['paid', 'partially_refunded', 'refunded'].includes(order.paymentStatus);
  const msg = refunded ? refundMailText(order, amount) : paidOnline && amount > 0 ? `Your refund of ₹${Number(amount).toFixed(2)} is being processed by our team and will go back to your original payment method. We will email you once it is sent.` : '';
  return sendOrderMail(order.email, order, 'Order cancelled', msg);
}

/**
 * Applies a Razorpay refund entity (webhook or status check) to the order's refund record.
 * processed → customer emailed; failed → the amount becomes refundable again and the store is told.
 * Returns true when something changed. Caller saves the order.
 */
export async function applyRefundUpdate(order, entity) {
  const rec = (order.refunds || []).find((r) => r.id === entity.id);
  if (!rec) return false;
  rec.checkedAt = new Date();
  const arn = entity.acquirer_data?.arn || '';
  if (arn && rec.arn !== arn) rec.arn = arn;
  if (entity.speed_processed) rec.speed = entity.speed_processed;
  if (!entity.status || rec.status === entity.status || rec.status === 'failed') return order.isModified('refunds');
  const prev = rec.status;
  rec.status = entity.status;
  if (entity.status === 'processed') {
    rec.processedAt = new Date();
    pushTimeline(order, order.status, `Refund of ₹${rec.amount} processed to your original payment method${rec.arn ? ` (bank reference ${rec.arn})` : ''}`);
    sendOrderMail(order.email, order, 'Your refund has been processed', `Your refund of ₹${Number(rec.amount).toFixed(2)} has been processed to your original payment method.${rec.arn ? ` Bank reference (ARN): ${rec.arn}.` : ''} Depending on your bank it can take a few working days to show in your account.`);
  } else if (entity.status === 'failed' && prev !== 'failed') {
    rec.failureReason = entity.error_description || entity.status_details?.description || '';
    order.refundedAmount = round2(Math.max(0, order.refundedAmount - rec.amount));
    order.refundFeesKept = round2(Math.max(0, (order.refundFeesKept || 0) - (rec.feeKept || 0)));
    order.paymentStatus = order.refundedAmount > 0 ? 'partially_refunded' : 'paid';
    pushTimeline(order, order.status, 'Refund could not be completed by the bank — our team will retry it');
    await Payment.updateOne({ razorpayPaymentId: order.razorpayPaymentId }, { status: order.paymentStatus === 'paid' ? 'captured' : 'partially_refunded' });
    notifyStore(`Refund failed — ${order.orderNumber}`, `<p>The Razorpay refund <strong>${escapeHtml(rec.id)}</strong> of ₹${rec.amount} on order <strong>${escapeHtml(order.orderNumber)}</strong> failed${rec.failureReason ? `: ${escapeHtml(rec.failureReason)}` : ''}.</p><p>The order is refundable again — open it in the admin and use “Process refund”.</p>`);
  }
  return true;
}

/** Asks Razorpay for the latest status of the order's pending refunds (fallback when no webhook arrives). */
export async function syncRefunds(order, { minAgeMs = 0 } = {}) {
  let changed = false;
  for (const rec of order.refunds || []) {
    if (rec.status !== 'pending' || !rec.id) continue;
    if (minAgeMs && rec.checkedAt && Date.now() - rec.checkedAt.getTime() < minAgeMs) continue;
    try {
      changed = (await applyRefundUpdate(order, await razorpay().refunds.fetch(rec.id))) || changed;
    } catch (err) {
      console.error('[refund] status check failed', rec.id, err?.error?.description || err.message);
    }
  }
  return changed;
}

const inrMail = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const quoteRows = (q, refundLabel = 'Refund') =>
  `<table style="width:100%;border-collapse:collapse;font-size:14px">${[
    ['Items (price paid)', inrMail(q.itemsPaid)],
    ...(q.returnFee ? [['Return pickup fee', `− ${inrMail(q.returnFee)}`]] : []),
    ...(q.gatewayFee ? [['Payment gateway fee (non-refundable)', `− ${inrMail(q.gatewayFee)}`]] : []),
    ...(q.instantFee ? [['Instant refund charge', `− ${inrMail(q.instantFee)}`]] : []),
    [refundLabel, `<strong>${inrMail(q.refund)}</strong>`],
  ]
    .map(([k, v]) => `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${k}</td><td style="text-align:right;border-bottom:1px solid #eee">${v}</td></tr>`)
    .join('')}</table>${q.shippingKept ? `<p style="font-size:12px;color:#777">Shipping and COD charges (${inrMail(q.shippingKept)}) are not refundable.</p>` : ''}`;

/** Adds n working days (Mon–Fri) to a date. */
export function addWorkingDays(from, n) {
  const d = new Date(from);
  let left = n;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) left -= 1;
  }
  return d;
}
const dueText = (d) => new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });

/** Email 1 — return approved: pickup details + the refund that follows the pickup. */
export function sendReturnApprovedMail(order, q) {
  const rs = order.returnShipment || {};
  const pickup = rs.awb
    ? `<p><strong>Return pickup booked</strong><br>Courier: ${escapeHtml(rs.courier || 'Shiprocket')}<br>Tracking number (AWB): ${escapeHtml(rs.awb)}${rs.pickupScheduledAt ? `<br>Pickup date: ${escapeHtml(rs.pickupScheduledAt)}` : ''}<br><a href="https://shiprocket.co/tracking/${encodeURIComponent(rs.awb)}">Track the pickup</a></p>`
    : '<p><strong>Return pickup:</strong> we are arranging a courier to collect the items and will email you the pickup details soon.</p>';
  return sendMail({
    to: order.email,
    subject: `JIVE order ${order.orderNumber} — Return approved, pickup scheduled`,
    title: 'Return approved',
    html: `<p>Your return for order <strong>${escapeHtml(order.orderNumber)}</strong> has been approved.</p>${pickup}
      <p><strong>When the courier arrives:</strong></p>
      <ol style="padding-left:18px;margin:0 0 12px">
        <li>Keep the items packed (original packaging if you have it) with all tags attached.</li>
        <li>Hand the parcel to the ${escapeHtml(rs.courier || 'courier')} pickup partner${rs.awb ? ` — check that their pickup slip shows AWB <strong>${escapeHtml(rs.awb)}</strong>` : ''}.</li>
        <li>Keep the phone number ${escapeHtml(order.shippingAddress?.phone || 'on your order')} reachable — the courier calls before arriving.</li>
      </ol>
      ${quoteRows(q, 'Your refund')}
      <p><strong>Your refund is credited within 2 working days after the courier picks up the items.</strong> ${order.paymentMethod === 'razorpay' ? 'It goes back to your original payment method.' : `It will be sent to your ${escapeHtml(describeRefundTo(order.refundTo) || 'UPI / bank account')}.`}</p>`,
  });
}

/** Email 2 — items picked up: refund issued (online) or on its way (COD, paid by the store). */
function sendRefundMail(order, q, refunded) {
  const due = order.refundDueBy ? dueText(order.refundDueBy) : '';
  const how =
    refunded <= 0
      ? 'There is no amount to refund on this order.'
      : order.paymentMethod === 'razorpay'
        ? `Your refund of <strong>${inrMail(refunded)}</strong> has been sent to your original payment method${due ? ` and will be credited by <strong>${due}</strong>` : ''}.`
        : order.payout?.id
          ? `Your refund of <strong>${inrMail(refunded)}</strong> has been sent to your ${escapeHtml(order.payout.to)}.`
          : `Your refund of <strong>${inrMail(refunded)}</strong> will be sent to your ${escapeHtml(describeRefundTo(order.refundTo) || 'UPI / bank account')}${due ? ` by <strong>${due}</strong>` : ''}. We will email you as soon as it is sent.`;
  return sendMail({
    to: order.email,
    subject: `JIVE order ${order.orderNumber} — Return picked up, refund ${refunded > 0 ? 'started' : 'update'}`,
    title: 'Return picked up',
    html: `<p>The courier has collected your return for order <strong>${escapeHtml(order.orderNumber)}</strong>.</p>${quoteRows({ ...q, refund: refunded })}<p>${how}</p>`,
  });
}

/**
 * Step 2 of a return, once the courier has picked the items up from the customer:
 * items back in stock, refund (item price − return pickup fee; instant where possible),
 * refund due date = 2 working days, customer + store emails. Caller saves the order.
 */
export async function completeReturn(order, { note = '', pickedUpAt = new Date() } = {}) {
  if (order.status !== 'return_approved') throw new ApiError(400, 'This return is not waiting for pickup');
  await settleDeliveredCod(order);
  const q = await returnQuote(order);
  order.set('returnShipment.pickedUpAt', order.returnShipment?.pickedUpAt || pickedUpAt);
  order.refundDueBy = addWorkingDays(order.returnShipment.pickedUpAt, 2);
  const breakdown = `items ₹${q.itemsPaid}${q.returnFee ? ` − return pickup ₹${q.returnFee}` : ''}${q.gatewayFee ? ` − payment gateway fee ₹${q.gatewayFee}` : ''}${q.instantFee ? ` − instant refund charge ₹${q.instantFee}` : ''}${q.shippingKept ? `; shipping ₹${q.shippingKept} not refunded` : ''}`;
  // Refund first: if Razorpay rejects it, nothing else changes and the return stays "awaiting pickup".
  if (q.refund >= (order.paymentMethod === 'razorpay' ? 1 : 0.01)) await refundOrder(order, q.refundBase, `Return picked up (${breakdown})`, { instant: true, reason: 'return', receipt: `return-${order.orderNumber}` });
  else q.refund = 0;
  await applyOrderStatus(order, 'returned', note || 'Items picked up by the courier — back in stock', { silent: true });
  sendRefundMail(order, q, q.refund);
  if (q.refund > 0 && order.paymentMethod === 'cod' && !order.payout?.id) {
    notifyStore(
      `Pay refund ₹${q.refund} by ${dueText(order.refundDueBy)} — ${order.orderNumber}`,
      `<p>The return for <strong>${escapeHtml(order.orderNumber)}</strong> was picked up. Please pay the customer <strong>${inrMail(q.refund)}</strong> by <strong>${dueText(order.refundDueBy)}</strong> to ${escapeHtml(describeRefundTo(order.refundTo) || 'their UPI / bank account')}.</p><p>Admin → Returns → Completed → “Pay with UPI app”, then “Mark refund as sent”.</p>`
    );
  }
  return { refunded: q.refund, quote: q };
}

/** Emails the store (Settings → store email, else ADMIN_EMAIL). Never throws. */
export async function notifyStore(subject, html) {
  try {
    const site = await Setting.getSite();
    const email = site?.store?.email || '';
    const to = email && !email.endsWith('@jive.in') ? email : env.adminEmail;
    if (to) await sendMail({ to, subject, title: subject, html });
  } catch (err) {
    console.error('[notifyStore]', err.message);
  }
}

export const returnRequestHtml = (order, reason) =>
  `<p>Order <strong>${escapeHtml(order.orderNumber)}</strong> — ${escapeHtml(order.shippingAddress?.fullName || order.email)}</p>
  <p><strong>Reason:</strong> ${escapeHtml(reason)}</p>
  <p>${order.items.map((i) => `${escapeHtml(i.name)} — ${escapeHtml(i.size)} / ${escapeHtml(i.color)} × ${i.qty}`).join('<br>')}</p>
  <p>Total ₹${order.total.toFixed(2)} (${order.paymentMethod === 'cod' ? 'COD' : 'paid online'})</p>
  <p>Open <strong>Admin → Returns</strong> to approve and refund in one click.</p>`;

// Called after a verified Razorpay payment (checkout callback or webhook). Idempotent.
export async function markOrderPaid(order, { paymentId, method = '', fee = null }) {
  if (fee != null && order.gatewayFee == null) order.gatewayFee = round2(Number(fee) / 100);
  if (order.paymentStatus === 'paid') return order;
  if (order.status === 'cancelled') {
    // The customer cancelled before the payment went through: take nothing out of stock, refund it right away.
    if (['refunded', 'partially_refunded'].includes(order.paymentStatus)) return order;
    // Checkout callback and webhook can arrive together: only the first one refunds.
    const claim = await Order.updateOne({ _id: order._id, status: 'cancelled', paymentStatus: { $in: ['pending', 'failed'] } }, { $set: { paymentStatus: 'paid' } });
    if (!claim.modifiedCount) return order;
    order.paymentStatus = 'paid';
    order.razorpayPaymentId = paymentId;
    order.paidAt = new Date();
    pushTimeline(order, 'cancelled', 'Payment received after the order was cancelled — refunding it');
    await Payment.updateOne({ razorpayOrderId: order.razorpayOrderId }, { status: 'captured', razorpayPaymentId: paymentId, method });
    const r = await refundOnCancel(order);
    await order.save();
    sendCancelMail(order, r);
    return order;
  }
  order.paymentStatus = 'paid';
  order.razorpayPaymentId = paymentId;
  order.paidAt = new Date();
  const ok = await deductStock(order);
  if (order.status === 'pending') order.status = 'confirmed';
  pushTimeline(order, 'confirmed', ok ? 'Payment received' : 'Payment received — STOCK CONFLICT: an item sold out during payment, review this order');
  await order.save();
  await Payment.updateOne({ razorpayOrderId: order.razorpayOrderId }, { status: 'captured', razorpayPaymentId: paymentId, method });
  if (order.couponCode) await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } });
  await Cart.updateOne({ user: order.user }, { items: [] });
  sendOrderConfirmation(order);
  return order;
}

export function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  const expected = crypto.createHmac('sha256', env.razorpay.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Accepts the payment-gateway webhook secret, or the RazorpayX one (payout events) if set separately.
export function verifyWebhookSignature(rawBody, signature) {
  const b = Buffer.from(String(signature || ''));
  return [env.razorpay.webhookSecret, env.razorpayx.webhookSecret].filter(Boolean).some((secret) => {
    const a = Buffer.from(crypto.createHmac('sha256', secret).update(rawBody).digest('hex'));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}
