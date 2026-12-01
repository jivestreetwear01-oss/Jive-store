import { Router } from 'express';
import Order, { ORDER_STATUSES } from '../models/Order.js';
import Payment from '../models/Payment.js';
import Setting from '../models/Setting.js';
import { checkId, validate, z } from '../middleware/validate.js';
import { ApiError, escapeHtml, escapeRegex, h } from '../utils/http.js';
import { applyOrderStatus, applyPayoutUpdate, pushTimeline, refundableAmount, refundOrder, settleDeliveredCod } from '../services/orders.js';
import { sendOrderMail } from '../utils/mailer.js';
import { refreshShipment, shipWithShiprocket, shiprocketConfigured } from '../services/shiprocket.js';
import { describeRefundTo, fetchPayout, payoutsConfigured } from '../services/payouts.js';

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
    res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  })
);

router.get(
  '/:id',
  checkId(),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id).populate('user', 'name email phone');
    if (!order) throw new ApiError(404, 'Order not found');
    const payments = await Payment.find({ order: order._id }).sort({ createdAt: -1 });
    res.json({ order, payments });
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
  validate(z.object({ amount: z.coerce.number().positive(), note: z.string().trim().max(300).optional().default('') })),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    await refundOrder(order, req.body.amount, req.body.note);
    await order.save();
    res.json({ order });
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

// Returns: one click = accept the return, put the items back in stock, refund the full remaining amount, email the customer.
router.post(
  '/:id/return/approve',
  checkId(),
  validate(z.object({ note: z.string().trim().max(300).optional().default('') })),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    if (order.status !== 'return_requested') throw new ApiError(400, 'This order has no open return request');
    await settleDeliveredCod(order); // COD cash was collected on delivery even if it was never marked
    const amount = refundableAmount(order);
    // Refund first: if Razorpay rejects it, nothing else changes and the request stays open.
    if (amount > 0) await refundOrder(order, amount, req.body.note || 'Return approved');
    await applyOrderStatus(order, 'returned', req.body.note || 'Return approved — items added back to stock');
    await order.save();
    res.json({ order, refunded: amount });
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

// Printable GST invoice (HTML). The admin UI opens it in a new tab and uses the browser's "Save as PDF".
router.get(
  '/:id/invoice',
  checkId(),
  h(async (req, res) => {
    const o = await Order.findById(req.params.id);
    if (!o) throw new ApiError(404, 'Order not found');
    const s = await Setting.getSite();
    const inr = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const a = o.shippingAddress;
    const discount = o.couponDiscount + o.prepaidDiscount;
    const rows = o.items
      .map((i, n) => `<tr><td>${n + 1}</td><td>${escapeHtml(i.name)}<br><small>${escapeHtml(i.size)} / ${escapeHtml(i.color)}</small></td><td class="r">${i.qty}</td><td class="r">${inr(i.price)}</td><td class="r">${inr(i.price * i.qty)}</td></tr>`)
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${escapeHtml(o.orderNumber)}</title>
<style>*{box-sizing:border-box}body{font-family:Helvetica,Arial,sans-serif;color:#111;margin:0;padding:40px;font-size:13px}
.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:20px}
.logo{font-size:34px;font-weight:900;letter-spacing:8px}h1{font-size:14px;letter-spacing:3px;text-transform:uppercase;margin:0 0 6px}
.grid{display:flex;justify-content:space-between;margin:24px 0}table{width:100%;border-collapse:collapse}
th{text-align:left;font-size:11px;letter-spacing:1px;text-transform:uppercase;border-bottom:1px solid #111;padding:8px 4px}
td{padding:10px 4px;border-bottom:1px solid #e5e5e5;vertical-align:top}.r{text-align:right}small{color:#666}
.totals{margin-left:auto;width:300px;margin-top:16px}.totals td{border:0;padding:4px}.totals tr:last-child td{border-top:2px solid #111;font-weight:700;font-size:15px;padding-top:10px}
footer{margin-top:40px;color:#666;font-size:11px}@media print{body{padding:16px}.noprint{display:none}}</style></head><body>
<div class="top"><div><div class="logo">${escapeHtml(s.store.name)}</div><div>${escapeHtml(s.store.address)}</div>${s.store.gstin ? `<div>GSTIN: ${escapeHtml(s.store.gstin)}</div>` : ''}<div>${escapeHtml(s.store.email)} ${escapeHtml(s.store.phone)}</div></div>
<div class="r"><h1>Tax Invoice</h1><div>Invoice / Order: <strong>${escapeHtml(o.orderNumber)}</strong></div><div>Date: ${new Date(o.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })}</div><div>Payment: ${o.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Prepaid (Razorpay)'} — ${escapeHtml(o.paymentStatus)}</div></div></div>
<div class="grid"><div><h1>Bill to / Ship to</h1>${escapeHtml(a.fullName)}<br>${escapeHtml(a.line1)}${a.line2 ? `, ${escapeHtml(a.line2)}` : ''}<br>${escapeHtml(a.city)}, ${escapeHtml(a.state)} ${escapeHtml(a.pincode)}<br>Phone: ${escapeHtml(a.phone)}<br>${escapeHtml(o.email)}</div></div>
<table><thead><tr><th>#</th><th>Item</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<table class="totals"><tr><td>Subtotal</td><td class="r">${inr(o.subtotal)}</td></tr>
${discount ? `<tr><td>Discounts${o.couponCode ? ` (${escapeHtml(o.couponCode)})` : ''}</td><td class="r">− ${inr(discount)}</td></tr>` : ''}
<tr><td>Shipping</td><td class="r">${o.shipping ? inr(o.shipping) : 'Free'}</td></tr>
${o.codFee ? `<tr><td>COD fee</td><td class="r">${inr(o.codFee)}</td></tr>` : ''}
<tr><td>GST @ ${o.taxRate}% ${o.taxInclusive ? '(included)' : ''}</td><td class="r">${inr(o.tax)}</td></tr>
<tr><td>Total</td><td class="r">${inr(o.total)}</td></tr></table>
<footer>This is a computer-generated invoice. ${o.taxInclusive ? 'All prices are inclusive of GST.' : ''}</footer>
<p class="noprint"><button onclick="window.print()">Print / Save as PDF</button></p></body></html>`;
    res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'").type('html').send(html);
  })
);

export default router;
