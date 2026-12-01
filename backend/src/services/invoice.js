import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import Setting from '../models/Setting.js';

const require = createRequire(import.meta.url);
const PDFDocument = require('pdfkit');
const LOGO = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/invoice-logo.png');

const INK = '#2b2b2b';
const SOFT = '#555555';
const RULE = '#3a3a3a';

// Built-in PDF fonts have no ₹ glyph, so amounts use "Rs." (standard on Indian invoices).
const rs = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dmy = (d) => new Date(d || Date.now()).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.');

/**
 * Renders the customer invoice as a PDF Buffer — clean black-and-white layout:
 * big spaced "INVOICE" title, JIVE logo in an open circle, Issued-to / invoice details,
 * line items, totals and payment info.
 */
export async function renderInvoicePdf(order) {
  const site = await Setting.getSite().catch(() => null);
  const store = site?.store || {};
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `Invoice ${order.orderNumber}`, Author: 'JIVE Streetwear' } });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const W = doc.page.width; // 595
  const L = 60;
  const R = W - 60;
  const text = (s, x, y, o = {}) => doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(o.size || 10).fillColor(o.color || INK).text(String(s ?? ''), x, y, { characterSpacing: o.spacing ?? 0.8, lineBreak: false, ...o.opts });
  const right = (s, xRight, y, o = {}) => {
    doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(o.size || 10);
    const w = doc.widthOfString(String(s), { characterSpacing: o.spacing ?? 0.8 });
    text(s, xRight - w, y, o);
  };
  const center = (s, xMid, y, o = {}) => {
    doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(o.size || 10);
    const w = doc.widthOfString(String(s), { characterSpacing: o.spacing ?? 0.8 });
    text(s, xMid - w / 2, y, o);
  };
  const rule = (y, w = 1) => doc.moveTo(L - 6, y).lineTo(R + 6, y).lineWidth(w).strokeColor(RULE).stroke();

  // ---- Header: INVOICE + logo in an open circle
  text('INVOICE', L, 92, { bold: true, size: 40, spacing: 7 });
  const cx = R - 52;
  const cy = 118;
  const r = 56;
  // Open circle (gap at the lower-left), like a signature mark.
  doc.save().lineWidth(2.2).strokeColor(INK);
  const a0 = (160 * Math.PI) / 180;
  const a1 = (480 * Math.PI) / 180;
  doc.moveTo(cx + r * Math.cos(a0), cy + r * Math.sin(a0));
  for (let a = a0; a <= a1; a += 0.04) doc.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
  doc.stroke().restore();
  try {
    doc.image(LOGO, cx - 46, cy - 27, { width: 90 });
  } catch {
    center('JIVE', cx, cy - 10, { bold: true, size: 22, spacing: 4 });
  }

  // ---- Issued to / invoice details
  const a = order.shippingAddress || {};
  let y = 255;
  text('ISSUED TO:', L, y, { bold: true, size: 9.5, spacing: 1.6 });
  const issued = [a.fullName, a.line1, a.line2, [a.city, a.state].filter(Boolean).join(', ') + (a.pincode ? ` - ${a.pincode}` : ''), a.phone ? `Phone: ${a.phone}` : '', order.email].filter(Boolean);
  issued.forEach((line, i) => text(line, L, y + 18 + i * 15, { size: 9.5, color: SOFT }));

  const labelX = R - 105;
  right('INVOICE NO:', labelX, y, { bold: true, size: 9.5, spacing: 1.6 });
  right(order.orderNumber, R - 6, y, { bold: true, size: 9.5, spacing: 1 });
  right('DATE:', labelX, y + 18, { size: 9.5, color: SOFT, spacing: 1.2 });
  right(dmy(order.paidAt || order.createdAt), R - 6, y + 18, { size: 9.5, color: SOFT });
  right('PAYMENT:', labelX, y + 33, { size: 9.5, color: SOFT, spacing: 1.2 });
  right(order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Paid online', R - 6, y + 33, { size: 9.5, color: SOFT });

  // ---- Items table
  y = Math.max(y + 18 + issued.length * 15, y + 60) + 34;
  const cRate = 368;
  const cQty = 446;
  text('DESCRIPTION', L, y, { bold: true, size: 9.5, spacing: 1.8 });
  center('RATE', cRate, y, { bold: true, size: 9.5, spacing: 1.8 });
  center('QTY', cQty, y, { bold: true, size: 9.5, spacing: 1.8 });
  right('TOTAL', R - 6, y, { bold: true, size: 9.5, spacing: 1.8 });
  y += 20;
  rule(y);
  y += 16;
  for (const it of order.items || []) {
    if (y > 700) {
      doc.addPage();
      y = 70;
    }
    const name = String(it.name).length > 42 ? `${String(it.name).slice(0, 41)}…` : it.name;
    text(name, L, y, { size: 9.5 });
    text(`${it.size} / ${it.color}`, L, y + 13, { size: 8, color: SOFT });
    center(rs(it.price), cRate, y, { size: 9.5, spacing: 0.4 });
    center(it.qty, cQty, y, { size: 9.5 });
    right(rs(it.price * it.qty), R - 6, y, { size: 9.5, spacing: 0.4 });
    y += 32;
  }
  y += 2;
  rule(y);

  // ---- Totals
  y += 16;
  text('SUBTOTAL', L, y, { bold: true, size: 9.5, spacing: 1.8 });
  right(rs(order.subtotal), R - 6, y, { bold: true, size: 9.5, spacing: 0.4 });
  y += 22;
  const row = (label, value) => {
    right(label, R - 112, y, { size: 9, color: SOFT, spacing: 1 });
    right(value, R - 6, y, { size: 9, color: SOFT, spacing: 0.4 });
    y += 17;
  };
  if (order.couponDiscount) row(`Coupon${order.couponCode ? ` (${order.couponCode})` : ''}`, `- ${rs(order.couponDiscount)}`);
  if (order.prepaidDiscount) row('Prepaid discount', `- ${rs(order.prepaidDiscount)}`);
  row('Shipping', order.shipping ? rs(order.shipping) : 'Free');
  if (order.codFee) row('COD fee', rs(order.codFee));
  row(`GST ${order.taxRate || 0}%${order.taxInclusive ? ' (incl.)' : ''}`, rs(order.tax));
  y += 4;
  right('TOTAL', R - 112, y, { bold: true, size: 11, spacing: 1.8 });
  right(rs(order.total), R - 6, y, { bold: true, size: 11, spacing: 0.4 });
  if (order.refundedAmount) {
    y += 20;
    right('Refunded', R - 112, y, { size: 9, color: SOFT, spacing: 1 });
    right(`- ${rs(order.refundedAmount)}`, R - 6, y, { size: 9, color: SOFT, spacing: 0.4 });
  }

  // ---- Payment info + sign-off
  y = Math.max(y + 60, 640);
  if (y > 720) {
    doc.addPage();
    y = 80;
  }
  text('PAYMENT INFO:', L, y, { bold: true, size: 9.5, spacing: 1.6 });
  const pay = [
    order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Paid online via Razorpay',
    `Status: ${String(order.paymentStatus || '').replace(/_/g, ' ')}`,
    order.razorpayPaymentId ? `Payment ID: ${order.razorpayPaymentId}` : '',
    store.gstin ? `GSTIN: ${store.gstin}` : '',
  ].filter(Boolean);
  pay.forEach((line, i) => text(line, L, y + 18 + i * 15, { size: 9.5, color: SOFT }));

  doc.font('Helvetica-Oblique').fontSize(20).fillColor(INK).text('Thank you.', R - 150, y + 10, { width: 150, align: 'right', characterSpacing: 0.5, lineBreak: false });
  right('JIVE STREETWEAR', R, y + 42, { bold: true, size: 8.5, spacing: 2 });
  right('Built heavy. Worn loose.', R, y + 56, { size: 8, color: SOFT, spacing: 0.6 });

  // ---- Footer
  const contact = ['jivestreetwear.in', store.email && !String(store.email).endsWith('@jive.in') ? store.email : 'jivestreetwear01@gmail.com', 'Bengaluru, Karnataka, India'].join('   ·   ');
  center(contact, W / 2, 800, { size: 7.5, color: '#888888', spacing: 0.6 });
  center('This is a computer-generated invoice and needs no signature.', W / 2, 812, { size: 7, color: '#999999', spacing: 0.4 });

  doc.end();
  return done;
}

export const invoiceFileName = (order) => `JIVE-Invoice-${order.orderNumber}.pdf`;
