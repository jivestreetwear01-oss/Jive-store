import mongoose from 'mongoose';

const collectionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '', maxlength: 500 },
    image: { type: String, default: '' },
    isFeatured: { type: Boolean, default: false },
    menuGroup: { type: String, default: '', index: true }, // header menu column: anime | pop | theme | brand
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('Collection', collectionSchema);
