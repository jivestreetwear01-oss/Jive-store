import { Router } from 'express';
import Order, { ORDER_STATUSES } from '../models/Order.js';
import Payment from '../models/Payment.js';
import Setting from '../models/Setting.js';
import { checkId, validate, z } from '../middleware/validate.js';
import { ApiError, escapeHtml, escapeRegex, h, round2 } from '../utils/http.js';
import { deductStock, pushTimeline, razorpay, restoreStock } from '../services/orders.js';
import { sendOrderMail } from '../utils/mailer.js';

const router = Router();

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

    if (status && status !== order.status) {
      if (order.status === 'cancelled' || order.status === 'returned') throw new ApiError(400, `A ${order.status} order cannot be reopened`);
      if (status === 'cancelled' || status === 'returned') await restoreStock(order);
      else if (!order.stockDeducted && !(await deductStock(order))) throw new ApiError(409, 'Not enough stock to fulfil this order');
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
      const headings = { confirmed: 'Order confirmed', processing: 'We are packing your order', shipped: 'Your order has shipped', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Order cancelled', returned: 'Return received' };
      if (headings[status]) sendOrderMail(order.email, order, headings[status]);
    } else if (note) pushTimeline(order, order.status, note);

    if (codCollected && order.paymentMethod === 'cod' && order.paymentStatus === 'pending') {
      order.paymentStatus = 'paid';
      order.paidAt = new Date();
      await Payment.updateOne({ order: order._id, provider: 'cod' }, { status: 'cod_collected' });
    }

    await order.save();
    res.json({ order });
  })
);

router.post(
  '/:id/refund',
  checkId(),
  validate(z.object({ amount: z.coerce.number().positive(), note: z.string().trim().max(300).optional().default('') })),
  h(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new ApiError(404, 'Order not found');
    if (!['paid', 'partially_refunded'].includes(order.paymentStatus)) throw new ApiError(400, 'Only paid orders can be refunded');
    const amount = round2(req.body.amount);
    const remaining = round2(order.total - order.refundedAmount);
    if (amount > remaining) throw new ApiError(400, `Maximum refundable amount is ₹${remaining}`);

    let refundId = `manual_${Date.now()}`;
    if (order.paymentMethod === 'razorpay') {
      if (!order.razorpayPaymentId) throw new ApiError(400, 'No Razorpay payment is attached to this order');
      try {
        const r = await razorpay().payments.refund(order.razorpayPaymentId, { amount: Math.round(amount * 100), notes: { orderNumber: order.orderNumber, reason: req.body.note } });
        refundId = r.id;
      } catch (err) {
        if (err instanceof ApiError) throw err;
        throw new ApiError(502, `Razorpay refund failed: ${err?.error?.description || err.message || 'unknown error'}`);
      }
    }

    order.refundedAmount = round2(order.refundedAmount + amount);
    order.paymentStatus = order.refundedAmount >= order.total ? 'refunded' : 'partially_refunded';
    pushTimeline(order, order.status, `Refund of ₹${amount} ${order.paymentMethod === 'razorpay' ? 'initiated via Razorpay' : 'recorded (COD — settle manually)'}${req.body.note ? ` — ${req.body.note}` : ''}`);
    await order.save();
    await Payment.updateOne(
      order.paymentMethod === 'razorpay' ? { razorpayPaymentId: order.razorpayPaymentId } : { order: order._id, provider: 'cod' },
      { status: order.paymentStatus === 'refunded' ? 'refunded' : 'partially_refunded', $push: { refunds: { refundId, amount, note: req.body.note } } }
    );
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
