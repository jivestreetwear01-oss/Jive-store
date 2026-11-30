import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: String, enum: ['razorpay', 'cod'], required: true },
    razorpayOrderId: { type: String, index: true, sparse: true },
    razorpayPaymentId: String,
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: ['created', 'captured', 'failed', 'refunded', 'partially_refunded', 'cod_pending', 'cod_collected'], default: 'created' },
    method: { type: String, default: '' }, // upi / card / netbanking — from Razorpay
    refunds: [{ _id: false, refundId: String, amount: Number, note: String, at: { type: Date, default: Date.now } }],
    failureReason: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('Payment', paymentSchema);
