import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import Order from '../models/Order.js';
import Address from '../models/Address.js';
import Payment from '../models/Payment.js';
import Coupon from '../models/Coupon.js';
import Cart from '../models/Cart.js';
import { env } from '../config/env.js';
import { optionalAuth, protect } from '../middleware/auth.js';
import { checkId, objectId, validate, z } from '../middleware/validate.js';
import { ApiError, h } from '../utils/http.js';
import { buildQuote } from '../services/pricing.js';
import { WHOLESALE_MAX_QTY } from '../utils/wholesale.js';
import { hasWholesale, isWholesaleOnly, WHOLESALE_NO_RETURN, newOrderNumber, notifyStore, pushTimeline, razorpay, instantRefundFeeOf, refundOnCancel, reserveStock, returnItemsToStock, returnQuote, returnRequestHtml, sendCancelMail, sendOrderConfirmation, syncRefunds } from '../services/orders.js';
import { invoiceFileName, renderInvoicePdf } from '../services/invoice.js';
import { sendOrderMail } from '../utils/mailer.js';
import { addressSchema } from './users.js';

const router = Router();
const CANCELLABLE = ['pending', 'confirmed', 'processing'];

const lineItems = z.array(z.object({ productId: objectId, size: z.string().max(12), color: z.string().max(40), qty: z.coerce.number().int().min(1).max(WHOLESALE_MAX_QTY) })).min(1, 'Your cart is empty').max(50);
const method = z.enum(['razorpay', 'cod']);

// Turn Razorpay API errors into a readable message instead of a generic 500.
async function createRazorpayOrder(order) {
  try {
    return await razorpay().orders.create({ amount: Math.round(order.total * 100), currency: 'INR', receipt: order.orderNumber, notes: { orderNumber: order.orderNumber } });
  } catch (err) {
    console.error('[razorpay] order create failed:', err?.error?.description || err?.message || err);
    // 4xx so the message reaches the customer (5xx messages are hidden in production).
    throw new ApiError(400, 'We could not start online payment right now. Please try again or choose Cash on Delivery.', 'PAYMENT');
  }
}

const rzpPayload = (order) =>({ keyId: env.razorpay.keyId, orderId: order.razorpayOrderId, amount: Math.round(order.total * 100), currency: 'INR' });

router.post(
  '/quote',
  optionalAuth,
  validate(z.object({ items: lineItems, couponCode: z.string().trim().max(30).optional().default(''), paymentMethod: method.optional().default('razorpay') })),
  h(async (req, res) => {
    const quote = await buildQuote({ ...req.body, userId: req.user?._id });
    res.json({ quote });
  })
);

router.post(
  '/',
  protect,
  validate(
    z.object({
      items: lineItems,
      couponCode: z.string().trim().max(30).optional().default(''),
      paymentMethod: method,
      addressId: objectId.optional(),
      address: addressSchema.optional(),
      saveAddress: z.boolean().optional().default(false),
    })
  ),
  h(async (req, res) => {
    const { items, couponCode, paymentMethod, addressId, address, saveAddress } = req.body;

    let ship;
    if (addressId) {
      const saved = await Address.findOne({ _id: addressId, user: req.user._id });
      if (!saved) throw new ApiError(400, 'Selected address was not found');
      ship = saved.toObject();
    } else if (address) {
      ship = address;
      if (saveAddress) {
        const count = await Address.countDocuments({ user: req.user._id });
        if (count < 10) await Address.create({ ...address, user: req.user._id, isDefault: count === 0 });
      }
    } else throw new ApiError(400, 'Please provide a delivery address');

    const quote = await buildQuote({ items, couponCode, paymentMethod, userId: req.user._id });
    if (couponCode && quote.couponError) throw new ApiError(400, quote.couponError, 'COUPON');
    if (!quote.methods[paymentMethod]) throw new ApiError(400, paymentMethod === 'cod' ? (quote.wholesaleQty ? 'Cash on Delivery is not available for wholesale items. Please pay online.' : 'Cash on Delivery is not available for this order') : 'Online payment is currently unavailable');
    // Razorpay rejects orders under ₹1 (100 paise).
    if (paymentMethod === 'razorpay' && quote.total < 1) throw new ApiError(400, 'Online payment needs an order total of at least ₹1. Please remove the coupon or choose Cash on Delivery.');

    const order = new Order({
      orderNumber: newOrderNumber(),
      user: req.user._id,
      email: req.user.mailTo,
      items: quote.lines,
      shippingAddress: { fullName: ship.fullName, phone: ship.phone, line1: ship.line1, line2: ship.line2 || '', city: ship.city, state: ship.state, pincode: ship.pincode, country: 'India' },
      subtotal: quote.subtotal,
      couponCode: quote.couponCode,
      couponDiscount: quote.couponDiscount,
      prepaidDiscount: quote.prepaidDiscount,
      shipping: quote.shipping,
      codFee: quote.codFee,
      tax: quote.tax,
      taxRate: quote.taxRate,
      taxInclusive: quote.taxInclusive,
      total: quote.total,
      paymentMethod,
      timeline: [{ status: 'pending', note: 'Order created' }],
    });

    if (paymentMethod === 'cod') {
      // Hold the items now (so they can't be sold twice); they leave stock when the order ships.
      if (!(await reserveStock(order))) throw new ApiError(409, 'An item just sold out. Please review your cart.', 'STOCK');
      order.status = 'confirmed';
      pushTimeline(order, 'confirmed', 'Cash on Delivery order confirmed');
      await order.save();
      await Payment.create({ order: order._id, user: req.user._id, provider: 'cod', amount: order.total, status: 'cod_pending', method: 'cod' });
      if (order.couponCode) await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } });
      await Cart.updateOne({ user: req.user._id }, { items: [] });
      sendOrderConfirmation(order);
      return res.status(201).json({ order });
    }

    const rz = await createRazorpayOrder(order);
    order.razorpayOrderId = rz.id;
    await order.save();
    await Payment.create({ order: order._id, user: req.user._id, provider: 'razorpay', razorpayOrderId: rz.id, amount: order.total, status: 'created' });
    res.status(201).json({ order, razorpay: rzpPayload(order) });
  })
);

router.get(
  '/mine',
  protect,
  h(async (req, res) => {
    // Unpaid online orders that were abandoned at the payment step are hidden from history.
    const orders = await Order.find({ user: req.user._id, $or: [{ paymentMethod: 'cod' }, { paymentStatus: { $ne: 'pending' } }, { createdAt: { $gte: new Date(Date.now() - 24 * 3600 * 1000) } }] })
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ orders });
  })
);

router.get(
  '/mine/:id',
  protect,
  checkId(),
  h(async (req, res) => {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) throw new ApiError(404, 'Order not found');
    // Refund still pending? Ask Razorpay (at most once a minute) in case its webhook has not arrived.
    const synced = await syncRefunds(order, { minAgeMs: 60_000 });
    const quote = await returnQuote(order); // also fills in the Razorpay fee on older orders
    if (synced || order.isModified('gatewayFee')) await order.save();
    res.json({ order, returnQuote: quote, instantRefundFee: instantRefundFeeOf(order) });
  })
);

router.post(
  '/mine/:id/retry-payment',
  protect,
  checkId(),
  h(async (req, res) => {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) throw new ApiError(404, 'Order not found');
    if (order.paymentMethod !== 'razorpay' || order.paymentStatus === 'paid' || order.status === 'cancelled') throw new ApiError(400, 'This order cannot be paid again');
    // Re-validate stock and price before taking money for an old order.
    const quote = await buildQuote({ items: order.items.map((i) => ({ productId: i.product, size: i.size, color: i.color, qty: i.qty })), couponCode: order.couponCode, paymentMethod: 'razorpay', userId: req.user._id });
    if (quote.total !== order.total) throw new ApiError(409, 'Prices have changed since this order was created. Please place a new order from your cart.');
    const rz = await createRazorpayOrder(order);
    order.razorpayOrderId = rz.id;
    order.paymentStatus = 'pending';
    await order.save();
    await Payment.create({ order: order._id, user: req.user._id, provider: 'razorpay', razorpayOrderId: rz.id, amount: order.total, status: 'created' });
    res.json({ order, razorpay: rzpPayload(order) });
  })
);

router.post(
  '/mine/:id/cancel',
  protect,
  checkId(),
  validate(z.object({ reason: z.string().trim().max(300).optional().default('') })),
  h(async (req, res) => {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) throw new ApiError(404, 'Order not found');
    if (order.status === 'cancelled') throw new ApiError(400, 'This order is already cancelled');
    if (!CANCELLABLE.includes(order.status)) throw new ApiError(400, 'This order has already shipped and can no longer be cancelled');
    if (hasWholesale(order)) throw new ApiError(400, `${WHOLESALE_NO_RETURN} Orders with wholesale items can't be cancelled online — please contact us.`);
    // Claim the cancellation atomically so a double click / two tabs can never cancel (and refund) twice.
    const claim = await Order.updateOne({ _id: order._id, status: { $in: CANCELLABLE } }, { $set: { status: 'cancelled', cancelReason: req.body.reason } });
    if (!claim.modifiedCount) throw new ApiError(409, 'This order has already been cancelled or updated. Please refresh the page.');
    await returnItemsToStock(order);
    order.status = 'cancelled';
    order.cancelReason = req.body.reason;
    pushTimeline(order, 'cancelled', 'Cancelled by customer');
    // Online payment → refund it to the original payment method now (COD / unpaid orders have nothing to refund).
    const refund = await refundOnCancel(order);
    await order.save();
    sendCancelMail(order, refund);
    res.json({ order, refund: { started: refund.refunded, amount: refund.amount } });
  })
);

// Customer: download the PDF invoice for one of their own confirmed orders.
router.get(
  '/mine/:id/invoice',
  protect,
  checkId(),
  h(async (req, res) => {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) throw new ApiError(404, 'Order not found');
    if (order.status === 'pending') throw new ApiError(400, 'The invoice is available once the order is confirmed');
    const pdf = await renderInvoicePdf(order);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${invoiceFileName(order)}"`, 'Cache-Control': 'private, no-store' }).send(pdf);
  })
);

router.post(
  '/mine/:id/return',
  protect,
  checkId(),
  validate(
    z.object({
      reason: z.string().trim().min(5, 'Please tell us the reason').max(300),
      refundTo: z.discriminatedUnion('method', [
        z.object({ method: z.literal('upi'), upiId: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{2,256}@[a-z][a-z0-9.-]{1,64}$/, 'Enter a valid UPI ID, e.g. name@okicici') }),
        z.object({
          method: z.literal('bank'),
          accountName: z.string().trim().min(2, 'Enter the account holder name').max(100),
          accountNumber: z.string().trim().regex(/^\d{9,18}$/, 'Enter a valid account number (9–18 digits)'),
          ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code, e.g. HDFC0001234'),
        }),
      ], { errorMap: () => ({ message: 'Tell us where to send your refund (UPI or bank account)' }) }),
    })
  ),
  h(async (req, res) => {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) throw new ApiError(404, 'Order not found');
    if (order.status !== 'delivered') throw new ApiError(400, 'Only delivered orders can be returned');
    if (isWholesaleOnly(order)) throw new ApiError(400, `${WHOLESALE_NO_RETURN} This order can't be returned.`);
    if (order.deliveredAt && Date.now() - order.deliveredAt.getTime() > 7 * 24 * 3600 * 1000) throw new ApiError(400, 'The 7-day return window for this order has closed');
    order.status = 'return_requested';
    order.cancelReason = req.body.reason;
    order.refundTo = { upiId: '', accountName: '', accountNumber: '', ifsc: '', ...req.body.refundTo };
    pushTimeline(order, 'return_requested', req.body.reason);
    await order.save();
    sendOrderMail(order.email, order, 'Return request received', 'We have received your return request and will review it within 1–2 business days. Once it is approved, your refund starts automatically.');
    notifyStore(`Return requested — ${order.orderNumber}`, returnRequestHtml(order, req.body.reason));
    res.json({ order });
  })
);

const trackLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: { message: 'Too many requests. Please try again later.' } });

router.get(
  '/track',
  trackLimiter,
  validate(z.object({ orderNumber: z.string().trim().toUpperCase().min(4).max(30), email: z.string().trim().toLowerCase().email('Enter the email used for the order') }), 'query'),
  h(async (req, res) => {
    const o = await Order.findOne({ orderNumber: req.validated.orderNumber, email: req.validated.email });
    if (!o) throw new ApiError(404, 'We could not find an order with those details');
    res.json({
      order: {
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        createdAt: o.createdAt,
        total: o.total,
        tracking: o.tracking,
        timeline: o.timeline,
        items: o.items.map((i) => ({ name: i.name, image: i.image, size: i.size, color: i.color, qty: i.qty })),
        city: o.shippingAddress.city,
        pincode: o.shippingAddress.pincode,
      },
    });
  })
);

export default router;
