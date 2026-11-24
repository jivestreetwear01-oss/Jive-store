import mongoose from 'mongoose';

const videoSchema = new mongoose.Schema(
  {
    title: { type: String, default: '', maxlength: 120 },
    videoUrl: { type: String, default: '' },
    poster: { type: String, default: '' },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const subscriberSchema = new mongoose.Schema(
  { email: { type: String, required: true, unique: true, lowercase: true, trim: true } },
  { timestamps: true }
);

const messageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true },
    phone: { type: String, default: '' },
    subject: { type: String, default: '', maxlength: 160 },
    message: { type: String, required: true, maxlength: 4000 },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Video = mongoose.model('Video', videoSchema);
export const Subscriber = mongoose.model('Subscriber', subscriberSchema);
export const Message = mongoose.model('Message', messageSchema);
