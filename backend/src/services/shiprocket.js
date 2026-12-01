/**
 * Shiprocket integration (https://apidocs.shiprocket.in).
 * - shipWithShiprocket(order): create order → assign AWB (default courier) → request pickup, then fill order.tracking.
 * - refreshShipment(order):    pull latest tracking by AWB.
 * - handleCourierUpdate(body): apply a webhook tracking event (Settings → API → Webhooks in Shiprocket).
 * Status changes go through applyOrderStatus so stock, COD and customer emails stay consistent.
 */
import Order from '../models/Order.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { applyOrderStatus, completeReturn, pushTimeline } from './orders.js';

const BASE = 'https://apiv2.shiprocket.in/v1/external';
const TRACK_URL = (awb) => `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;

export const shiprocketConfigured = () => Boolean(env.shiprocket.email && env.shiprocket.password);

/* ---------- auth (token lasts 240h; refresh after ~9 days or on 401) ---------- */
let token = null;
let tokenAt = 0;
async function getToken(force = false) {
  if (!shiprocketConfigured()) throw new ApiError(503, 'Shiprocket is not set up yet. Add SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD on the server.', 'SHIPROCKET_CONFIG');
  if (!force && token && Date.now() - tokenAt < 9 * 24 * 3600 * 1000) return token;
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env.shiprocket.email, password: env.shiprocket.password }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) throw new ApiError(502, `Shiprocket login failed: ${data.message || res.status}. Check the API user email/password.`, 'SHIPROCKET_AUTH');
  token = data.token;
  tokenAt = Date.now();
  return token;
}

async function call(method, path, body, retry = true) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await getToken()}` },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 401 && retry) { await getToken(true); return call(method, path, body, false); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.message || (data.errors ? Object.values(data.errors).flat().join(' ') : '') || `HTTP ${res.status}`;
    throw new ApiError(502, `Shiprocket: ${detail}`, 'SHIPROCKET');
  }
  return data;
}

/* ---------- status mapping (by text: numeric ids differ between Shiprocket APIs) ---------- */
const FLOW = ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered'];
export function mapCourierStatus(text = '') {
  const s = String(text).toUpperCase().replace(/[_-]+/g, ' ').trim();
  if (!s) return { status: null, problem: false };
  if (/RTO|RETURN|UNDELIVERED|LOST|DAMAGED|DESTROYED|DISPOSED|MISROUTED|EXCEPTION|CANCEL/.test(s)) return { status: null, problem: true };
  if (/^DELIVERED$|PARTIAL DELIVERED/.test(s)) return { status: 'delivered', problem: false };
  if (/OUT FOR DELIVERY/.test(s)) return { status: 'out_for_delivery', problem: false };
  if (/PICKED UP|SHIPPED|IN TRANSIT|REACHED (AT )?DESTINATION|REACHED DESTINATION HUB/.test(s)) return { status: 'shipped', problem: false };
  return { status: null, problem: false }; // e.g. NEW, AWB ASSIGNED, PICKUP SCHEDULED, OUT FOR PICKUP, MANIFEST GENERATED
}

// Apply a courier status text to an order: only ever moves forward; problems become a timeline note.
async function applyCourierStatus(order, text, { at, location } = {}) {
  const label = String(text || '').trim();
  if (!label) return false;
  order.shipment.courierStatus = label;
  order.shipment.lastEventAt = at || new Date();
  const { status, problem } = mapCourierStatus(label);
  const where = location ? ` — ${location}` : '';
  if (problem) { pushTimeline(order, order.status, `Courier update: ${label}${where}. Please review this shipment.`); return true; }
  if (!status || ['cancelled', 'returned', 'return_requested', 'return_approved'].includes(order.status)) return false;
  if (FLOW.indexOf(status) <= FLOW.indexOf(order.status)) return false;
  return applyOrderStatus(order, status, `${order.shipment.courier || 'Courier'}: ${label}${where}`);
}

/* ---------- create shipment ---------- */
const nameParts = (full = '') => { const p = full.trim().split(/\s+/); return { first: p[0] || 'Customer', last: p.slice(1).join(' ') }; };
const ymdhm = (d) => new Date(d).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).slice(0, 16); // "YYYY-MM-DD HH:mm"

// Simple parcel estimate: tees ~0.3 kg, hoodies/sweats ~0.7 kg, in a 30x25 cm mailer.
function parcel(order) {
  const units = order.items.reduce((n, i) => n + i.qty, 0);
  const heavy = order.items.reduce((n, i) => n + (/hoodie|sweat/i.test(i.name) ? i.qty : 0), 0);
  const weight = Math.max(0.3, Math.round((heavy * 0.7 + (units - heavy) * 0.3) * 100) / 100);
  return { length: 30, breadth: 25, height: Math.min(40, 3 + units * 3), weight };
}

export function buildShiprocketOrder(order, pickupLocation = env.shiprocket.pickupLocation) {
  const a = order.shippingAddress;
  const { first, last } = nameParts(a.fullName);
  return {
    order_id: order.orderNumber,
    order_date: ymdhm(order.createdAt || Date.now()),
    pickup_location: pickupLocation,
    billing_customer_name: first,
    billing_last_name: last,
    billing_address: a.line1,
    billing_address_2: a.line2 || '',
    billing_city: a.city,
    billing_pincode: a.pincode,
    billing_state: a.state,
    billing_country: 'India',
    billing_email: order.email,
    billing_phone: a.phone,
    shipping_is_billing: true,
    order_items: order.items.map((i) => ({
      name: `${i.name} (${i.size}/${i.color})`.slice(0, 100),
      sku: `${(i.slug || String(i.product)).slice(0, 30)}-${i.size}`,
      units: i.qty,
      selling_price: i.price,
    })),
    payment_method: order.paymentMethod === 'cod' ? 'COD' : 'Prepaid',
    shipping_charges: order.shipping || 0,
    transaction_charges: order.codFee || 0,
    total_discount: Math.round(((order.couponDiscount || 0) + (order.prepaidDiscount || 0)) * 100) / 100,
    sub_total: order.total, // amount to collect (COD) / invoice value (prepaid)
    ...parcel(order),
  };
}

export async function shipWithShiprocket(order) {
  if (['cancelled', 'returned', 'return_requested', 'return_approved', 'delivered'].includes(order.status)) throw new ApiError(400, `A ${order.status.replace('_', ' ')} order cannot be shipped`);
  if (order.paymentMethod === 'razorpay' && order.paymentStatus !== 'paid') throw new ApiError(400, 'This online order is not paid yet');
  if (order.shipment?.awb) throw new ApiError(400, `Already shipped with ${order.shipment.courier || 'Shiprocket'} (AWB ${order.shipment.awb})`);

  // 1) create the order in Shiprocket (skip if a previous attempt already did)
  if (!order.shipment?.shipmentId) {
    const created = await call('POST', '/orders/create/adhoc', buildShiprocketOrder(order));
    if (!created.shipment_id) throw new ApiError(502, `Shiprocket did not return a shipment: ${created.message || JSON.stringify(created).slice(0, 200)}`, 'SHIPROCKET');
    order.set('shipment.provider', 'shiprocket');
    order.set('shipment.providerOrderId', String(created.order_id || ''));
    order.set('shipment.shipmentId', String(created.shipment_id));
    pushTimeline(order, order.status, 'Shipment created in Shiprocket');
    await order.save();
  }

  // 2) assign AWB with the default/recommended courier
  const awbRes = await call('POST', '/courier/assign/awb', { shipment_id: Number(order.shipment.shipmentId) });
  const d = awbRes?.response?.data || {};
  if (!d.awb_code) throw new ApiError(502, `Shiprocket could not assign a courier: ${awbRes.message || awbRes?.response?.data?.awb_assign_error || 'no AWB returned'}. Check the pincode is serviceable and your Shiprocket wallet balance.`, 'SHIPROCKET');
  order.shipment.awb = String(d.awb_code);
  order.shipment.courier = d.courier_name || '';
  order.tracking = { carrier: d.courier_name || 'Shiprocket', number: String(d.awb_code), url: TRACK_URL(d.awb_code) };

  // 3) request pickup (non-fatal: can be retried from the Shiprocket panel)
  let pickupNote = '';
  try {
    const p = await call('POST', '/courier/generate/pickup', { shipment_id: [Number(order.shipment.shipmentId)] });
    order.shipment.pickupScheduledAt = p?.response?.pickup_scheduled_date || '';
    pickupNote = order.shipment.pickupScheduledAt ? `, pickup scheduled ${order.shipment.pickupScheduledAt}` : ', pickup requested';
  } catch (err) {
    pickupNote = ` — pickup request failed (${err.message}); request it in Shiprocket`;
  }

  if (FLOW.indexOf(order.status) < FLOW.indexOf('processing')) await applyOrderStatus(order, 'processing', `Booked with ${order.shipment.courier} (AWB ${order.shipment.awb})${pickupNote}`);
  else pushTimeline(order, order.status, `Booked with ${order.shipment.courier} (AWB ${order.shipment.awb})${pickupNote}`);
  await order.save();
  return order;
}

/* ---------- return pickup (reverse shipment) ---------- */
let warehouseCache = null;
async function warehouse() {
  if (warehouseCache) return warehouseCache;
  const d = await call('GET', '/settings/company/pickup');
  const list = d?.data?.shipping_address || [];
  const w = list.find((x) => x.pickup_location === env.shiprocket.pickupLocation) || list[0];
  if (!w) throw new ApiError(502, 'Shiprocket has no pickup address set up', 'SHIPROCKET');
  warehouseCache = w;
  return w;
}

/**
 * Books a courier to collect a returned order from the customer and bring it to the store's
 * Shiprocket pickup address: create return order → assign AWB → request pickup.
 * Safe to call again after a failure (skips the steps already done). Caller saves the order.
 */
export async function bookReturnPickup(order, value = order.total) {
  if (order.returnShipment?.awb) return order;
  const w = await warehouse();
  const a = order.shippingAddress;
  const { first, last } = nameParts(a.fullName);
  const phone = (s) => String(s || '').replace(/\D/g, '').slice(-10);
  if (!order.returnShipment?.shipmentId) {
    const created = await call('POST', '/orders/create/return', {
      order_id: `${order.orderNumber}-R`,
      order_date: ymdhm(Date.now()),
      pickup_customer_name: first,
      pickup_last_name: last,
      pickup_address: a.line1,
      pickup_address_2: a.line2 || '',
      pickup_city: a.city,
      pickup_state: a.state,
      pickup_country: 'India',
      pickup_pincode: a.pincode,
      pickup_email: order.email,
      pickup_phone: phone(a.phone),
      shipping_customer_name: w.name || 'JIVE Streetwear',
      shipping_last_name: '',
      shipping_address: w.address,
      shipping_address_2: w.address_2 || '',
      shipping_city: w.city,
      shipping_country: w.country || 'India',
      shipping_pincode: w.pin_code,
      shipping_state: w.state,
      shipping_email: w.email || order.email,
      shipping_phone: phone(w.phone),
      order_items: order.items.map((i) => ({ name: `${i.name} (${i.size}/${i.color})`.slice(0, 100), sku: `${(i.slug || String(i.product)).slice(0, 30)}-${i.size}`, units: i.qty, selling_price: i.price })),
      payment_method: 'Prepaid',
      total_discount: 0,
      sub_total: Math.max(1, Math.round(value)),
      ...parcel(order),
    });
    if (!created.shipment_id) throw new ApiError(502, `Shiprocket did not create the return: ${created.message || JSON.stringify(created).slice(0, 200)}`, 'SHIPROCKET');
    order.set('returnShipment.provider', 'shiprocket');
    order.set('returnShipment.providerOrderId', String(created.order_id || ''));
    order.set('returnShipment.shipmentId', String(created.shipment_id));
  }
  const awbRes = await call('POST', '/courier/assign/awb', { shipment_id: Number(order.returnShipment.shipmentId), is_return: 1 });
  const d = awbRes?.response?.data || {};
  if (!d.awb_code) throw new ApiError(502, `Shiprocket could not assign a return courier: ${awbRes.message || d.awb_assign_error || 'no AWB returned'}. Check the customer's pincode and your Shiprocket wallet balance.`, 'SHIPROCKET');
  order.returnShipment.awb = String(d.awb_code);
  order.returnShipment.courier = d.courier_name || '';
  order.returnShipment.error = '';
  try {
    const p = await call('POST', '/courier/generate/pickup', { shipment_id: [Number(order.returnShipment.shipmentId)] });
    order.returnShipment.pickupScheduledAt = p?.response?.pickup_scheduled_date || '';
  } catch {
    // Return pickups are often scheduled automatically when the AWB is assigned.
  }
  return order;
}

/** Courier text that means the parcel has left the customer (picked up or further along). */
export const isPickedUp = (text = '') => /PICKED UP|PICKUP DONE|IN TRANSIT|REACHED|OUT FOR DELIVERY|^DELIVERED|SHIPPED/.test(String(text).toUpperCase().replace(/[_-]+/g, ' ').trim());

/**
 * Records a return-pickup courier status; once the parcel is picked up, completes the return
 * (restock + refund + emails). Saves the order.
 */
export async function applyReturnStatus(order, text) {
  const label = String(text || '').trim();
  if (!label) return false;
  let changed = false;
  if (label !== order.returnShipment.courierStatus) {
    order.returnShipment.courierStatus = label;
    order.returnShipment.lastEventAt = new Date();
    pushTimeline(order, order.status, `Return pickup: ${label}`);
    changed = true;
  }
  if (order.status === 'return_approved' && isPickedUp(label)) {
    await completeReturn(order);
    changed = true;
  }
  if (changed) await order.save();
  return changed;
}

/** Pulls the latest status of the return pickup from Shiprocket. */
export async function refreshReturnPickup(order) {
  if (!order.returnShipment?.awb) throw new ApiError(400, 'No return pickup has been booked yet');
  const data = await call('GET', `/courier/track/awb/${encodeURIComponent(order.returnShipment.awb)}`);
  const t = data?.tracking_data || {};
  const track = (t.shipment_track || [])[0] || {};
  const latest = (t.shipment_track_activities || [])[0] || {};
  const text = track.current_status || latest['sr-status-label'] || latest.activity || '';
  if (!text) return { order, changed: false, message: t.error || 'No pickup activity yet' };
  const changed = await applyReturnStatus(order, text);
  return { order, changed, message: `Pickup status: ${text}` };
}

/* ---------- tracking ---------- */
export async function refreshShipment(order) {
  if (!order.shipment?.awb) throw new ApiError(400, 'This order has no Shiprocket AWB yet');
  const data = await call('GET', `/courier/track/awb/${encodeURIComponent(order.shipment.awb)}`);
  const t = data?.tracking_data || {};
  const track = (t.shipment_track || [])[0] || {};
  const latest = (t.shipment_track_activities || [])[0] || {};
  const text = track.current_status || latest['sr-status-label'] || latest.activity || '';
  if (!text) return { order, changed: false, message: t.error || 'No tracking activity yet' };
  const changed = await applyCourierStatus(order, text, { location: latest.location });
  await order.save();
  return { order, changed, message: `Courier status: ${text}` };
}

// Webhook body: { awb, courier_name, current_status, shipment_status, order_id, current_timestamp, scans: [...] }
export async function handleCourierUpdate(body = {}) {
  const awb = String(body.awb || '').trim();
  // Return pickups: record progress on the return shipment only (the order is already "returned").
  const ret = awb && (await Order.findOne({ 'returnShipment.awb': awb }));
  if (ret) {
    const changed = await applyReturnStatus(ret, body.current_status || body.shipment_status);
    return { matched: true, changed, orderNumber: ret.orderNumber, return: true };
  }
  const ref = String(body.order_id || '').trim();
  const order = (awb && (await Order.findOne({ 'shipment.awb': awb }))) || (ref && (await Order.findOne({ orderNumber: ref })));
  if (!order) return { matched: false };
  if (awb && !order.shipment.awb) { order.shipment.awb = awb; order.shipment.provider = 'shiprocket'; }
  if (body.courier_name && !order.shipment.courier) order.shipment.courier = body.courier_name;
  if (awb && !order.tracking.number) order.tracking = { carrier: body.courier_name || 'Courier', number: awb, url: TRACK_URL(awb) };
  const scans = Array.isArray(body.scans) ? body.scans : [];
  const last = scans[scans.length - 1] || {};
  const changed = await applyCourierStatus(order, body.current_status || body.shipment_status, { location: last.location });
  await order.save();
  return { matched: true, changed, orderNumber: order.orderNumber };
}
