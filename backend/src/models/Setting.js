import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// Single document (key: 'site') holding everything the admin can change without touching code.
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'site' },
    store: {
      name: { type: String, default: 'JIVE' },
      email: { type: String, default: 'support@jive.in' },
      phone: { type: String, default: '' },
      address: { type: String, default: '' },
      gstin: { type: String, default: '' },
      instagram: { type: String, default: '' },
    },
    announcement: {
      isActive: { type: Boolean, default: true },
      messages: { type: [String], default: ['Get 10% off on all prepaid orders', 'Free shipping above ₹1,499'] },
    },
    shipping: {
      flatRate: { type: Number, default: 79, min: 0 },
      freeAbove: { type: Number, default: 1499, min: 0 }, // 0 = never free
      estimatedDays: { type: String, default: '4–7 business days' },
      returnFee: { type: Number, default: 79, min: 0 }, // deducted from the item refund when a return is picked up
    },
    tax: {
      rate: { type: Number, default: 5, min: 0, max: 40 }, // GST %
      inclusive: { type: Boolean, default: true }, // prices already include GST
    },
    payment: {
      razorpayEnabled: { type: Boolean, default: true },
      codEnabled: { type: Boolean, default: true },
      codFee: { type: Number, default: 49, min: 0 },
      codMaxOrder: { type: Number, default: 5000, min: 0 }, // 0 = no limit
      prepaidDiscountPercent: { type: Number, default: 10, min: 0, max: 50 },
    },
    homepage: {
      featuredCollections: [{ type: ObjectId, ref: 'Collection' }],
      featuredProducts: [{ type: ObjectId, ref: 'Product' }],
      brandStory: {
        title: { type: String, default: 'Made to move with the street' },
        body: { type: String, default: '' },
        image: { type: String, default: '' },
      },
      instagram: { type: [String], default: [] },
    },
  },
  { timestamps: true }
);

settingSchema.statics.getSite = async function () {
  let doc = await this.findOne({ key: 'site' });
  if (!doc) doc = await this.create({ key: 'site' });
  return doc;
};

export default mongoose.model('Setting', settingSchema);
