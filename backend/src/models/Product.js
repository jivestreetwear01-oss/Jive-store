import mongoose from 'mongoose';

// Display order matters: listing filters show sizes in this order.
export const SIZES = [
  'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL', '7XL',
  '38', '40', '42', '44', '46', '48', '50', '52', // chest-inch sizes (Ultralock)
  '0-5M', '6-12M', '1-2Y', '3-4Y', '5-6Y', '7-8Y', '9-10Y', '11-12Y', '13-14Y', // infant / kids
];
const { ObjectId } = mongoose.Schema.Types;

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Product name is required'], trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    oldSlugs: { type: [String], default: [], index: true }, // earlier addresses; /products/<old> redirects to the current slug
    description: { type: String, default: '', maxlength: 5000 },
    fabric: { type: String, default: '', maxlength: 2000 },
    fit: { type: String, default: '', maxlength: 2000 },
    care: { type: String, default: '', maxlength: 2000 },
    price: { type: Number, required: [true, 'Regular price is required'], min: 0 },
    salePrice: { type: Number, min: 0, default: null },
    finalPrice: { type: Number, index: true }, // what the customer pays; kept in sync below
    images: [{ _id: false, url: { type: String, required: true }, publicId: String, alt: String, color: String }], // color = photo shows that colour option
    videos: [{ _id: false, url: { type: String, required: true }, publicId: String, poster: String }],
    sizes: [{ type: String, enum: SIZES }],
    colors: [{ _id: false, name: { type: String, required: true, trim: true }, hex: { type: String, default: '#111111' } }],
    variants: [
      {
        _id: false,
        size: { type: String, enum: SIZES, required: true },
        color: { type: String, required: true },
        stock: { type: Number, default: 0, min: 0 }, // available to sell on the website
        reserved: { type: Number, default: 0, min: 0 }, // held for COD orders not shipped yet (still in hand)
        sku: { type: String, default: '' },
      },
    ],
    category: { type: ObjectId, ref: 'Category', required: [true, 'Category is required'], index: true },
    collections: [{ type: ObjectId, ref: 'Collection', index: true }],
    isNewArrival: { type: Boolean, default: false, index: true },
    isBestSeller: { type: Boolean, default: false, index: true },
    isFeatured: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    // Wholesale blanks: price drops with the total wholesale quantity in the order
    // (all wholesale styles, colours and sizes combined). See utils/wholesale.js.
    isWholesale: { type: Boolean, default: false, index: true },
    wholesaleGroup: { type: String, default: '', index: true }, // sub-tab slug, see WHOLESALE_GROUPS
    wholesaleBands: [
      {
        _id: false,
        sizes: [{ type: String }], // empty = every size of the product
        prices: [{ type: Number, min: 0 }], // one per BULK_BREAKS tier, GST included
      },
    ],
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    sold: { type: Number, default: 0 },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

productSchema.virtual('discountPercent').get(function () {
  if (this.salePrice == null || !this.price || this.salePrice >= this.price) return 0;
  return Math.round(((this.price - this.salePrice) / this.price) * 100);
});

productSchema.virtual('totalStock').get(function () {
  return (this.variants || []).reduce((n, v) => n + (v.stock || 0), 0);
});

productSchema.pre('validate', function (next) {
  if (this.salePrice != null && this.salePrice >= this.price) this.salePrice = null;
  this.finalPrice = this.salePrice != null ? this.salePrice : this.price;
  next();
});

export default mongoose.model('Product', productSchema);
