import crypto from 'crypto';
import Razorpay from 'razorpay';
import Product from '../models/Product.js';
import Coupon from '../models/Coupon.js';
import Cart from '../models/Cart.js';
import Payment from '../models/Payment.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { sendOrderMail } from '../utils/mailer.js';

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
  sendOrderMail(order.email, order, 'Order confirmed');
  return order;
}

export function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  const expected = crypto.createHmac('sha256', env.razorpay.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyWebhookSignature(rawBody, signature) {
  if (!env.razorpay.webhookSecret) return false;
  const expected = crypto.createHmac('sha256', env.razorpay.webhookSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
