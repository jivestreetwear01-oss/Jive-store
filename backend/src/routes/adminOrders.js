import { Router } from 'express';
import Order, { ORDER_STATUSES } from '../models/Order.js';
import Payment from '../models/Payment.js';
import { checkId, validate, z } from '../middleware/validate.js';
import { ApiError, escapeRegex, h } from '../utils/http.js';
import Setting from '../models/Setting.js';
import { applyOrderStatus, applyPayoutUpdate, instantRefundFeeOf, syncRefunds, completeReturn, computeReturnQuote, notifyStore, pushTimeline, refundOrder, returnQuote, sendReturnApprovedMail } from '../services/orders.js';
import { sendMail, sendOrderMail } from '../utils/mailer.js';
import { bookReturnPickup, refreshReturnPickup, refreshShipment, shipWithShiprocket, shiprocketConfigured } from '../services/shiprocket.js';
import { describeRefundTo, fetchPayout, payoutsConfigured } from '../services/payouts.js';
import { invoiceFileName, renderInvoicePdf } from '../services/invoice.js';

const router = Router();

// Registered before '/:id' so "shiprocket" is not read as an order id.
router.get('/shiprocket/status', h(async (_req, res) => res.json({ configured: shiprocketConfigured() })));
router.get('/payouts/status', h(async (_req, res) => res.json({ configured: payoutsConfigured() })));

router.get(
  '/',
  validate(
    z.object({
      q: z.string().trim().max(80).optional(),
      status: z.enum(ORDER_STATUSES).optional(),
      payment: z.enum(['pending', 'paid', 'failed', 'refunded', 'partially_refunded']).optional(),
      page: z.coerce.number().int().min(1).optional().default(1),
    }),
    'query'
  ),
  h(async (req, res) => {
    const { q, status, payment, page } = req.validated;
    const limit = 20;
    const and = [];
    if (status) and.push({ status });
    if (payment) and.push({ paymentStatus: payment });
    // By default hide online orders that never reached payment (abandoned checkouts).
    else and.push({ $or: [{ paymentMethod: 'cod' }, { paymentStatus: { $ne: 'pending' } }] });
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      and.push({ $or: [{ orderNumber: rx }, { email: rx }, { 'shippingAddress.fullName': rx }, { 'shippingAddress.phone': rx }] });
    }
    const filter = and.length ? { $and: and } : {};
    const [items, total] = await Promise.all([Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), Order.countDocuments(filter)]);
    const fee = (await Setting.getSite())?.shipping?.returnFee ?? 0;
    const withQuote = items.map((o) => ({ ...o.toJSON(), returnQuote: computeReturnQuote(o, fee) }));
    res.json({ items: withQuote, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  })
);

router.get(
  '/:id',
  checkId(),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id).populate('user', 'name email phone');
    if (!order) throw new ApiError(404, 'Order not found');
    const synced = await syncRefunds(order, { minAgeMs: 60_000 });
    const quote = await returnQuote(order); // also fills in the Razorpay fee on older orders
    if (synced || order.isModified('gatewayFee')) await order.save();
    const payments = await Payment.find({ order: order._id }).sort({ createdAt: -1 });
    res.json({ order: { ...order.toJSON(), returnQuote: quote }, payments, instantRefundFee: instantRefundFeeOf(order) });
  })
);

router.patch(
  '/:id',
  checkId(),
  validate(
    z.object({
      status: z.enum(ORDER_STATUSES).optional(),
      note: z.string().trim().max(300).optional().default(''),
      tracking: z.object({ carrier: z.string().trim().max(60), number: z.string().trim().max(60), url: z.string().trim().max(300) }).partial().optional(),
      codCollected: z.boolean().optional(),
    })
  ),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    const { status, note, tracking, codCollected } = req.body;

    if (tracking) Object.assign(order.tracking, tracking);

    await applyOrderStatus(order, status, note);

    if (codCollected && order.paymentMethod === 'cod' && order.paymentStatus === 'pending') {
      order.paymentStatus = 'paid';
      order.paidAt = new Date();
      await Payment.updateOne({ order: order._id, provider: 'cod' }, { status: 'cod_collected' });
    }

    await order.save();
    res.json({ order });
  })
);

// Shiprocket: create shipment + assign courier (AWB) + request pickup.
router.post(
  '/:id/shiprocket',
  checkId(),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    await shipWithShiprocket(order);
    res.json({ order });
  })
);

// Shiprocket: pull the latest courier status now.
router.post(
  '/:id/shiprocket/refresh',
  checkId(),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    const { changed, message } = await refreshShipment(order);
    res.json({ order, changed, message });
  })
);

router.post(
  '/:id/refund',
  checkId(),
  validate(z.object({ amount: z.coerce.number().positive(), note: z.string().trim().max(300).optional().default(''), speed: z.enum(['instant', 'normal']).optional().default('instant') })),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    // instant: minutes, the instant refund charge is deducted; normal: 5–7 working days, no charge.
    await refundOrder(order, req.body.amount, req.body.note, { instant: req.body.speed === 'instant' });
    await order.save();
    res.json({ order });
  })
);

// Razorpay: pull the latest status of this order's pending refunds now (normally the webhook does this).
router.post(
  '/:id/refunds/refresh',
  checkId(),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    const changed = await syncRefunds(order);
    await order.save();
    res.json({ order, changed });
  })
);

// RazorpayX: pull the latest status of this order's COD refund payout.
router.post(
  '/:id/payout/refresh',
  checkId(),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    if (!order.payout?.id) throw new ApiError(400, 'This order has no RazorpayX refund payout');
    const changed = await applyPayoutUpdate(order, await fetchPayout(order.payout.id));
    if (changed) await order.save();
    res.json({ order, changed });
  })
);

// COD refund paid by the store itself (UPI app / bank transfer): record it and tell the customer.
router.post(
  '/:id/refund/sent',
  checkId(),
  validate(z.object({ reference: z.string().trim().max(40).optional().default('') })),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    if (order.paymentMethod !== 'cod' || !(order.refundedAmount > 0) || order.payout?.id) throw new ApiError(400, 'There is no COD refund to mark as sent on this order');
    if (order.manualRefund?.sentAt) throw new ApiError(400, 'This refund is already marked as sent');
    const ref = req.body.reference;
    const to = describeRefundTo(order.refundTo);
    order.manualRefund = { sentAt: new Date(), reference: ref };
    pushTimeline(order, order.status, `Refund of ₹${order.refundedAmount} sent${to ? ` to your ${to}` : ''}${ref ? ` (Ref ${ref})` : ''}`);
    await order.save();
    sendOrderMail(order.email, order, 'Your refund has been sent', `We have sent your refund of ₹${order.refundedAmount}${to ? ` to your ${to}` : ''}${ref ? ` — transaction reference ${ref}` : ''}. It usually shows in your account within a few minutes; bank transfers can take up to 24 hours.`);
    res.json({ order });
  })
);

// Returns, step 1 (one click): approve → book the Shiprocket return pickup → email the customer.
// No money moves yet: the refund is issued when the courier picks the items up (see completeReturn).
router.post(
  '/:id/return/approve',
  checkId(),
  validate(z.object({ note: z.string().trim().max(300).optional().default('') })),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    if (order.status !== 'return_requested') throw new ApiError(400, 'This order has no open return request');
    const q = await returnQuote(order);
    await applyOrderStatus(order, 'return_approved', req.body.note || `Return approved — refund of ₹${q.refund} after pickup`, { silent: true });
    await order.save();

    let pickup = { booked: false, error: '' };
    if (shiprocketConfigured()) {
      try {
        await bookReturnPickup(order, q.itemsPaid);
        const r = order.returnShipment;
        pushTimeline(order, order.status, `Return pickup booked with ${r.courier || 'courier'} (AWB ${r.awb})${r.pickupScheduledAt ? `, pickup ${r.pickupScheduledAt}` : ''}`);
        pickup = { booked: true, error: '' };
      } catch (err) {
        order.set('returnShipment.error', err.message);
        pushTimeline(order, order.status, 'Return pickup will be arranged by the store');
        pickup = { booked: false, error: err.message };
        notifyStore(`Book return pickup — ${order.orderNumber}`, `<p>The return for <strong>${order.orderNumber}</strong> was approved, but the Shiprocket return pickup could not be booked automatically:</p><p>${String(err.message).replace(/</g, '&lt;')}</p><p>Open the order in the admin and click “Book return pickup”.</p>`);
      }
    } else pickup.error = 'Shiprocket is not set up';
    await order.save();
    sendReturnApprovedMail(order, q);
    res.json({ order: { ...order.toJSON(), returnQuote: q }, refunded: 0, pickup });
  })
);

// Book (or retry) the Shiprocket return pickup for an approved return (e.g. after topping up the wallet).
router.post(
  '/:id/return/pickup',
  checkId(),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    if (!['return_approved', 'returned'].includes(order.status)) throw new ApiError(400, 'Approve the return first');
    if (order.returnShipment?.awb) throw new ApiError(400, `Return pickup already booked (AWB ${order.returnShipment.awb})`);
    const q = await returnQuote(order);
    try {
      await bookReturnPickup(order, q.itemsPaid);
    } catch (err) {
      order.set('returnShipment.error', err.message);
      await order.save();
      throw err;
    }
    const r = order.returnShipment;
    pushTimeline(order, order.status, `Return pickup booked with ${r.courier || 'courier'} (AWB ${r.awb})${r.pickupScheduledAt ? `, pickup ${r.pickupScheduledAt}` : ''}`);
    await order.save();
    sendMail({
      to: order.email,
      subject: `JIVE order ${order.orderNumber} — Return pickup booked`,
      title: 'Return pickup booked',
      html: `<p>A courier will collect your return for order <strong>${order.orderNumber}</strong>.</p><p>Courier: ${r.courier || 'Shiprocket'}<br>Tracking number (AWB): ${r.awb}${r.pickupScheduledAt ? `<br>Pickup date: ${r.pickupScheduledAt}` : ''}<br><a href="https://shiprocket.co/tracking/${encodeURIComponent(r.awb)}">Track the pickup</a></p><p>Please keep the items packed with their tags. Your refund is credited within 2 working days after the pickup.</p>`,
    });
    res.json({ order: { ...order.toJSON(), returnQuote: q } });
  })
);

// Pull the return pickup status from Shiprocket now (completes the return + refunds if it was picked up).
router.post(
  '/:id/return/refresh',
  checkId(),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    const { changed, message } = await refreshReturnPickup(order);
    res.json({ order: { ...order.toJSON(), returnQuote: await returnQuote(order) }, changed, message });
  })
);

// Manual fallback: the store confirms the courier picked the items up → restock + refund now.
router.post(
  '/:id/return/complete',
  checkId(),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    const { refunded, quote } = await completeReturn(order, { note: 'Pickup confirmed by the store — items back in stock' });
    await order.save();
    res.json({ order: { ...order.toJSON(), returnQuote: quote }, refunded });
  })
);

router.post(
  '/:id/return/reject',
  checkId(),
  validate(z.object({ note: z.string().trim().min(3, 'Tell the customer why').max(300) })),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    if (order.status !== 'return_requested') throw new ApiError(400, 'This order has no open return request');
    order.status = 'delivered';
    pushTimeline(order, 'delivered', `Return request declined — ${req.body.note}`);
    await order.save();
    sendOrderMail(order.email, order, 'Return request declined', req.body.note);
    res.json({ order });
  })
);

// Invoice PDF (same file the customer gets by email).
router.get(
  '/:id/invoice',
  checkId(),
  h(async (req, res) => {
    const o = await Order.findById(req.params.id);
    if (!o) throw new ApiError(404, 'Order not found');
    const pdf = await renderInvoicePdf(o);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${invoiceFileName(o)}"`, 'Cache-Control': 'private, no-store' }).send(pdf);
  })
);

export default router;
