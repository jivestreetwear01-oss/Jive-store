import mongoose from 'mongoose';

const cartSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: [
      {
        _id: false,
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        size: { type: String, required: true },
        color: { type: String, required: true },
        qty: { type: Number, required: true, min: 1, max: 5000 }, // wholesale lines go up to 5000; retail is capped at 10 in pricing
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model('Cart', cartSchema);
