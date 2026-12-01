import crypto from 'crypto';
import Razorpay from 'razorpay';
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
export function computeReturnQuote(order, returnFee = 0) {
  const kept = round2((order.shipping || 0) + (order.codFee || 0));
  const itemsPaid = round2(Math.max(0, order.total - kept));
  const paid = ['paid', 'partially_refunded'].includes(order.paymentStatus) || (order.paymentStatus === 'pending' && codWasDelivered(order));
  const fee = round2(Math.min(Math.max(0, Number(returnFee) || 0), itemsPaid));
  const stillRefundable = paid ? round2(order.total - (order.refundedAmount || 0)) : 0;
  return { itemsPaid, shippingKept: kept, returnFee: fee, refund: round2(Math.max(0, Math.min(itemsPaid - fee, stillRefundable))), paid };
}

export async function returnQuote(order) {
  const site = await Setting.getSite().catch(() => null);
  return computeReturnQuote(order, site?.shipping?.returnFee ?? 0);
}

/** Amount that can still be refunded (0 if the order was never paid). */
export const refundableAmount = (order) => (['paid', 'partially_refunded'].includes(order.paymentStatus) ? round2(order.total - order.refundedAmount) : 0);

/**
 * Refunds money on an order. Online (Razorpay) orders are refunded to the customer's original
 * payment method automatically; COD refunds are recorded here and settled by the store (UPI / bank).
 * Throws before changing anything if Razorpay rejects the refund. Caller saves the order.
 */
export async function refundOrder(order, amount, note = '') {
  if (!['paid', 'partially_refunded'].includes(order.paymentStatus)) throw new ApiError(400, 'Only paid orders can be refunded');
  amount = round2(amount);
  const remaining = refundableAmount(order);
  if (!(amount > 0)) throw new ApiError(400, 'Refund amount must be more than ₹0');
  if (amount > remaining) throw new ApiError(400, `Maximum refundable amount is ₹${remaining}`);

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
    try {
      const r = await razorpay().payments.refund(order.razorpayPaymentId, { amount: Math.round(amount * 100), notes: { orderNumber: order.orderNumber, reason: note.slice(0, 250) } });
      refundId = r.id;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(502, `Razorpay refund failed: ${err?.error?.description || err.message || 'unknown error'}`);
    }
  }

  order.refundedAmount = round2(order.refundedAmount + amount);
  order.paymentStatus = order.refundedAmount >= order.total ? 'refunded' : 'partially_refunded';
  pushTimeline(order, order.status, `Refund of ₹${amount} ${how}${note ? ` — ${note}` : ''}`);
  await Payment.updateOne(
    order.paymentMethod === 'razorpay' ? { razorpayPaymentId: order.razorpayPaymentId } : { order: order._id, provider: 'cod' },
    { status: order.paymentStatus === 'refunded' ? 'refunded' : 'partially_refunded', $push: { refunds: { refundId, amount, note } } }
  );
  return { refundId, amount };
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

/** One email after a return is approved: refund breakdown + return pickup details. */
export function sendReturnApprovedMail(order, q, refunded) {
  const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const rs = order.returnShipment || {};
  const how =
    refunded <= 0
      ? 'There is no amount to refund on this order.'
      : order.paymentMethod === 'razorpay'
        ? 'The refund has been sent to your original payment method (card / UPI / net banking). It usually shows in 5–7 working days.'
        : order.payout?.id
          ? `The refund has been sent to your ${escapeHtml(order.payout.to)}.`
          : `We will send the refund to your ${escapeHtml(describeRefundTo(order.refundTo) || 'UPI / bank account')} shortly and email you once it is done.`;
  const pickup = rs.awb
    ? `<p><strong>Return pickup booked</strong><br>Courier: ${escapeHtml(rs.courier || 'Shiprocket')}<br>Tracking number (AWB): ${escapeHtml(rs.awb)}${rs.pickupScheduledAt ? `<br>Pickup date: ${escapeHtml(rs.pickupScheduledAt)}` : ''}<br><a href="https://shiprocket.co/tracking/${encodeURIComponent(rs.awb)}">Track the pickup</a></p><p>Please keep the items packed with their tags so the courier can collect them.</p>`
    : '<p><strong>Return pickup:</strong> we are arranging a courier to collect the items and will email you the pickup details soon. Please keep them packed with their tags.</p>';
  const rows = [
    ['Items (price paid)', inr(q.itemsPaid)],
    ...(q.returnFee ? [['Return pickup fee', `− ${inr(q.returnFee)}`]] : []),
    ['Refund', `<strong>${inr(refunded)}</strong>`],
  ];
  return sendMail({
    to: order.email,
    subject: `JIVE order ${order.orderNumber} — Return approved`,
    title: 'Return approved',
    html: `<p>Your return for order <strong>${escapeHtml(order.orderNumber)}</strong> has been approved.</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${k}</td><td style="text-align:right;border-bottom:1px solid #eee">${v}</td></tr>`).join('')}</table>
      ${q.shippingKept ? `<p style="font-size:12px;color:#777">Shipping and COD charges (${inr(q.shippingKept)}) are not refundable.</p>` : ''}
      <p>${how}</p>${pickup}`,
  });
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
export async function markOrderPaid(order, { paymentId, method = '' }) {
  if (order.paymentStatus === 'paid') return order;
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
