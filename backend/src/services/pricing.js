import Product from '../models/Product.js';
import Coupon from '../models/Coupon.js';
import Order from '../models/Order.js';
import Setting from '../models/Setting.js';
import { ApiError, round2 } from '../utils/http.js';
import { bandPrices, maxQtyFor, tierIndex, wholesaleUnitPrice, BULK_LABELS } from '../utils/wholesale.js';

export async function evaluateCoupon(code, subtotal, userId) {
  const coupon = await Coupon.findOne({ code: String(code).toUpperCase().trim() });
  const now = new Date();
  if (!coupon || !coupon.isActive) throw new ApiError(400, 'This coupon code is not valid', 'COUPON');
  if (coupon.startsAt && coupon.startsAt > now) throw new ApiError(400, 'This coupon is not active yet', 'COUPON');
  if (coupon.expiresAt && coupon.expiresAt < now) throw new ApiError(400, 'This coupon has expired', 'COUPON');
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) throw new ApiError(400, 'This coupon has reached its usage limit', 'COUPON');
  if (subtotal < coupon.minOrder) throw new ApiError(400, `Add items worth ₹${round2(coupon.minOrder - subtotal)} more to use this coupon`, 'COUPON');
  if (coupon.perUserLimit && userId) {
    const used = await Order.countDocuments({ user: userId, couponCode: coupon.code, status: { $ne: 'cancelled' }, $or: [{ paymentMethod: 'cod' }, { paymentStatus: 'paid' }] });
    if (used >= coupon.perUserLimit) throw new ApiError(400, 'You have already used this coupon', 'COUPON');
  }
  let discount = coupon.type === 'percent' ? (subtotal * coupon.value) / 100 : coupon.value;
  if (coupon.type === 'percent' && coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  return { code: coupon.code, discount: round2(Math.min(discount, subtotal)) };
}

/**
 * The single source of truth for money. The client never sends prices —
 * only product ids, variants and quantities. Everything is recomputed from MongoDB.
 */
export async function buildQuote({ items, couponCode, paymentMethod = 'razorpay', userId }) {
  if (!Array.isArray(items) || !items.length) throw new ApiError(400, 'Your cart is empty');
  const settings = await Setting.getSite();
  const products = await Product.find({ _id: { $in: items.map((i) => i.productId) }, isActive: true });
  const byId = new Map(products.map((p) => [String(p._id), p]));

  // Wholesale blanks are priced on the combined quantity of every wholesale line.
  const wholesaleQty = items.reduce((n, it) => n + (byId.get(String(it.productId))?.isWholesale ? Number(it.qty) || 0 : 0), 0);

  const lines = [];
  for (const it of items) {
    const p = byId.get(String(it.productId));
    if (!p) throw new ApiError(409, 'An item in your cart is no longer available. Please remove it and try again.', 'UNAVAILABLE');
    const v = p.variants.find((x) => x.size === it.size && x.color === it.color);
    if (!v) throw new ApiError(409, `${p.name} is not available in ${it.size} / ${it.color}`, 'UNAVAILABLE');
    if (it.qty > maxQtyFor(p)) throw new ApiError(400, `You can order up to ${maxQtyFor(p)} of ${p.name} (${it.size} / ${it.color}) at a time`, 'QTY');
    if (v.stock < it.qty) throw new ApiError(409, v.stock ? `Only ${v.stock} left of ${p.name} (${it.size} / ${it.color})` : `${p.name} (${it.size} / ${it.color}) is sold out`, 'STOCK');
    const price = p.isWholesale ? wholesaleUnitPrice(p, it.size, wholesaleQty) : p.finalPrice;
    const mrp = p.isWholesale ? bandPrices(p, it.size)?.[0] ?? p.price : p.price; // bulk saving shows as "savings"
    lines.push({ product: p._id, name: p.name, slug: p.slug, image: p.images[0]?.url || '', size: it.size, color: it.color, qty: it.qty, price, mrp, wholesale: !!p.isWholesale });
  }

  const subtotal = round2(lines.reduce((n, l) => n + l.price * l.qty, 0));
  const mrpTotal = round2(lines.reduce((n, l) => n + l.mrp * l.qty, 0));

  let couponDiscount = 0;
  let appliedCoupon = '';
  let couponError = '';
  if (couponCode) {
    try {
      const c = await evaluateCoupon(couponCode, subtotal, userId);
      couponDiscount = c.discount;
      appliedCoupon = c.code;
    } catch (err) {
      if (err.code !== 'COUPON') throw err;
      couponError = err.message;
    }
  }

  const pay = settings.payment;
  // Wholesale blanks are prepaid only: no Cash on Delivery if the cart has any wholesale item.
  const methods = { razorpay: pay.razorpayEnabled, cod: !wholesaleQty && pay.codEnabled && (!pay.codMaxOrder || subtotal - couponDiscount <= pay.codMaxOrder) };

  const afterCoupon = subtotal - couponDiscount;
  const prepaidDiscount = paymentMethod === 'razorpay' && pay.prepaidDiscountPercent ? round2((afterCoupon * pay.prepaidDiscountPercent) / 100) : 0;
  const taxable = round2(afterCoupon - prepaidDiscount);

  const ship = settings.shipping;
  const shipping = ship.freeAbove && taxable >= ship.freeAbove ? 0 : ship.flatRate;
  const codFee = paymentMethod === 'cod' ? pay.codFee : 0;

  const rate = settings.tax.rate / 100;
  const inclusive = settings.tax.inclusive;
  const tax = round2(inclusive ? taxable - taxable / (1 + rate) : taxable * rate);
  const total = round2(taxable + shipping + codFee + (inclusive ? 0 : tax));

  return {
    lines,
    subtotal,
    mrpTotal,
    savings: round2(mrpTotal - subtotal),
    wholesaleQty,
    wholesaleTier: wholesaleQty ? BULK_LABELS[tierIndex(wholesaleQty)] : '',
    couponCode: appliedCoupon,
    couponDiscount,
    couponError,
    prepaidDiscount,
    prepaidDiscountPercent: pay.prepaidDiscountPercent,
    shipping,
    freeShippingAbove: ship.freeAbove,
    codFee,
    tax,
    taxRate: settings.tax.rate,
    taxInclusive: inclusive,
    total,
    methods,
    estimatedDelivery: ship.estimatedDays,
  };
}
