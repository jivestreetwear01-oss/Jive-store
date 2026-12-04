import mongoose from 'mongoose';
import { addressFields } from './Address.js';

const { ObjectId } = mongoose.Schema.Types;

export const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'return_requested', 'return_approved', 'returned'];
export const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded', 'partially_refunded'];

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    email: { type: String, required: true, lowercase: true },
    items: [
      {
        _id: false,
        product: { type: ObjectId, ref: 'Product', required: true },
        name: { type: String, required: true },
        slug: String,
        image: String,
        size: { type: String, required: true },
        color: { type: String, required: true },
        qty: { type: Number, required: true, min: 1 },
        price: { type: Number, required: true }, // unit price charged
        mrp: { type: Number, required: true },
        wholesale: { type: Boolean, default: false }, // wholesale blank: no returns, no refunds
      },
    ],
    shippingAddress: { type: new mongoose.Schema(addressFields, { _id: false }), required: true },
    subtotal: { type: Number, required: true },
    couponCode: { type: String, default: '' },
    couponDiscount: { type: Number, default: 0 },
    prepaidDiscount: { type: Number, default: 0 },
    shipping: { type: Number, default: 0 },
    codFee: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    taxRate: { type: Number, default: 0 },
    taxInclusive: { type: Boolean, default: true },
    total: { type: Number, required: true },
    paymentMethod: { type: String, enum: ['razorpay', 'cod'], required: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'pending', index: true },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending', index: true },
    razorpayOrderId: { type: String, index: true, sparse: true },
    razorpayPaymentId: String,
    // Razorpay's fee + GST on the payment (₹). Kept by the store: every refund is the amount paid minus this.
    // null = not read from Razorpay yet (older orders); it is fetched before the first refund.
    gatewayFee: { type: Number, default: null },
    stockDeducted: { type: Boolean, default: false }, // items have left the warehouse (sold)
    stockReserved: { type: Boolean, default: false }, // COD: items held for this order until it ships
    tracking: { carrier: { type: String, default: '' }, number: { type: String, default: '' }, url: { type: String, default: '' } },
    // Courier aggregator shipment (Shiprocket). Filled by the admin "Ship with Shiprocket" action and courier updates.
    shipment: {
      provider: { type: String, default: '' },
      providerOrderId: { type: String, default: '' },
      shipmentId: { type: String, default: '', index: true },
      awb: { type: String, default: '', index: true },
      courier: { type: String, default: '' },
      courierStatus: { type: String, default: '' },
      pickupScheduledAt: { type: String, default: '' },
      lastEventAt: Date,
    },
    // Return pickup booked with Shiprocket when a return is approved.
    returnShipment: {
      provider: { type: String, default: '' },
      providerOrderId: { type: String, default: '' },
      shipmentId: { type: String, default: '' },
      awb: { type: String, default: '', index: true },
      courier: { type: String, default: '' },
      courierStatus: { type: String, default: '' },
      pickupScheduledAt: { type: String, default: '' },
      lastEventAt: Date,
      pickedUpAt: Date, // courier collected the parcel from the customer → refund is issued
      error: { type: String, default: '' },
    },
    timeline: [{ _id: false, status: String, note: String, at: { type: Date, default: Date.now } }],
    cancelReason: { type: String, default: '' },
    // Where the customer wants a refund sent (asked on the return form). Used for COD refunds via RazorpayX.
    refundTo: {
      method: { type: String, enum: ['upi', 'bank', ''], default: '' },
      upiId: { type: String, default: '' },
      accountName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      ifsc: { type: String, default: '' },
    },
    // COD refund the store paid by hand (UPI / bank) — no RazorpayX payout.
    manualRefund: { sentAt: Date, reference: { type: String, default: '' } },
    // Latest RazorpayX payout for a COD refund.
    payout: {
      id: { type: String, default: '', index: true },
      status: { type: String, default: '' },
      amount: { type: Number, default: 0 },
      utr: { type: String, default: '' },
      to: { type: String, default: '' },
      failureReason: { type: String, default: '' },
      at: Date,
    },
    // Razorpay refunds back to the original payment method (cancellations, returns, admin refunds).
    // status follows Razorpay: pending → processed, or failed (then the amount is refundable again).
    refunds: [
      {
        _id: false,
        id: { type: String, index: true },
        amount: Number, // what the customer receives
        feeKept: { type: Number, default: 0 }, // instant-refund charge held back from this refund
        status: { type: String, default: 'pending' },
        reason: { type: String, default: '' }, // cancel / return / manual
        receipt: { type: String, default: '' }, // our idempotency key, also sent to Razorpay
        speed: { type: String, default: '' },
        arn: { type: String, default: '' }, // bank reference the customer can quote to their bank
        failureReason: { type: String, default: '' },
        at: { type: Date, default: Date.now },
        processedAt: Date,
        checkedAt: Date,
      },
    ],
    refundedAmount: { type: Number, default: 0 }, // sent back to the customer
    refundFeesKept: { type: Number, default: 0 }, // instant-refund charges held back from refunds
    refundDueBy: Date, // return refunds: 2 working days after pickup
    paidAt: Date,
    deliveredAt: Date,
  },
  { timestamps: true }
);

orderSchema.index({ createdAt: -1 });

export default mongoose.model('Order', orderSchema);
