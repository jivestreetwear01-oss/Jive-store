import mongoose from 'mongoose';

const bannerSchema = new mongoose.Schema(
  {
    title: { type: String, default: '', maxlength: 120 },
    subtitle: { type: String, default: '', maxlength: 240 },
    eyebrow: { type: String, default: '', maxlength: 60 },
    image: { type: String, default: '' },
    mobileImage: { type: String, default: '' },
    videoUrl: { type: String, default: '' },
    ctaText: { type: String, default: 'Shop now', maxlength: 40 },
    link: { type: String, default: '/collections/all', maxlength: 300 },
    placement: { type: String, enum: ['hero', 'promo', 'video'], default: 'hero', index: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('Banner', bannerSchema);
