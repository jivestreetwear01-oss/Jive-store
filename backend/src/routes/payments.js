import { Router } from 'express';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import { protect } from '../middleware/auth.js';
import { validate, z } from '../middleware/validate.js';
import { ApiError, h } from '../utils/http.js';
import { applyPayoutUpdate, applyRefundUpdate, markOrderPaid, razorpay, verifyCheckoutSignature, verifyWebhookSignature } from '../services/orders.js';

const router = Router();

// Called by the browser after Razorpay Checkout succeeds. Nothing is trusted until the HMAC matches.
router.post(
  '/verify',
  protect,
  validate(z.object({ razorpay_order_id: z.string().max(60), razorpay_payment_id: z.string().max(60), razorpay_signature: z.string().max(200) })),
  h(async (req, res) => {
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
    const order = await Order.findOne({ razorpayOrderId: orderId, user: req.user._id });
    if (!order) throw new ApiError(404, 'Order not found');
    if (!verifyCheckoutSignature({ orderId, paymentId, signature })) {
      await Payment.updateOne({ razorpayOrderId: orderId }, { status: 'failed', failureReason: 'Signature mismatch' });
      throw new ApiError(400, 'Payment verification failed', 'PAYMENT_INVALID');
    }
    let payMethod = '';
    let payFee = null;
    try {
      // Confirm amount and state with Razorpay rather than assuming.
      const p = await razorpay().payments.fetch(paymentId);
      payMethod = p.method || '';
      payFee = p.fee ?? null;
      if (p.order_id !== orderId || Number(p.amount) !== Math.round(order.total * 100)) throw new ApiError(400, 'Payment amount mismatch', 'PAYMENT_INVALID');
      if (p.status === 'authorized') await razorpay().payments.capture(paymentId, p.amount, 'INR');
      else if (p.status !== 'captured') throw new ApiError(400, 'Payment was not completed', 'PAYMENT_INVALID');
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(502, 'Could not confirm the payment with Razorpay. If money was debited, it will be confirmed automatically shortly.');
    }
    await markOrderPaid(order, { paymentId, method: payMethod, fee: payFee });
    res.json({ order });
  })
);

// Called when the customer closes the payment window or the payment fails.
router.post(
  '/failed',
  protect,
  validate(z.object({ razorpay_order_id: z.string().max(60), reason: z.string().max(300).optional().default('') })),
  h(async (req, res) => {
    const order = await Order.findOne({ razorpayOrderId: req.body.razorpay_order_id, user: req.user._id });
    if (order && order.paymentStatus === 'pending') {
      order.paymentStatus = 'failed';
      order.timeline.push({ status: 'pending', note: `Payment not completed${req.body.reason ? `: ${req.body.reason}` : ''}` });
      await order.save();
      await Payment.updateOne({ razorpayOrderId: req.body.razorpay_order_id }, { status: 'failed', failureReason: req.body.reason });
    }
    res.json({ ok: true });
  })
);

// Razorpay → server. Mounted with express.raw in app.js so the signature is checked against the exact bytes.
export const webhookHandler = h(async (req, res) => {
  const raw = req.body;
  if (!Buffer.isBuffer(raw) || !verifyWebhookSignature(raw, req.headers['x-razorpay-signature'])) return res.status(400).json({ message: 'Invalid signature' });
  const event = JSON.parse(raw.toString('utf8'));
  const payout = event?.payload?.payout?.entity;
  if (payout?.id) {
    const order = await Order.findOne({ 'payout.id': payout.id });
    if (order && (await applyPayoutUpdate(order, payout))) await order.save();
  }
  // refund.created / refund.processed / refund.failed: keep the order's refund status in step.
  const refund = event?.payload?.refund?.entity;
  if (refund?.id && String(event.event || '').startsWith('refund.')) {
    const order = await Order.findOne({ 'refunds.id': refund.id });
    if (order && (await applyRefundUpdate(order, refund))) await order.save();
  }
  const entity = event?.payload?.payment?.entity;
  if (entity?.order_id && !String(event.event || '').startsWith('refund.')) {
    const order = await Order.findOne({ razorpayOrderId: entity.order_id });
    if (order) {
      if (event.event === 'payment.captured' && Number(entity.amount) === Math.round(order.total * 100)) {
        await markOrderPaid(order, { paymentId: entity.id, method: entity.method, fee: entity.fee ?? null });
      } else if (event.event === 'payment.failed' && order.paymentStatus === 'pending') {
        order.paymentStatus = 'failed';
        await order.save();
        await Payment.updateOne({ razorpayOrderId: entity.order_id }, { status: 'failed', failureReason: entity.error_description || '' });
      }
    }
  }
  res.json({ received: true });
});

export default router;
