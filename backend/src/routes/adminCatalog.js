import { Router } from 'express';
import Product, { SIZES } from '../models/Product.js';
import Category from '../models/Category.js';
import Collection from '../models/Collection.js';
import Coupon from '../models/Coupon.js';
import Banner from '../models/Banner.js';
import Review from '../models/Review.js';
import { Video } from '../models/Misc.js';
import { checkId, objectId, validate, z } from '../middleware/validate.js';
import { ApiError, escapeRegex, h, slugify } from '../utils/http.js';

const router = Router();

/* ---------- Products ---------- */
const media = z.string().trim().min(1).max(600);
const productSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().max(180).optional().default(''),
  description: z.string().max(5000).optional().default(''),
  fabric: z.string().max(2000).optional().default(''),
  fit: z.string().max(2000).optional().default(''),
  care: z.string().max(2000).optional().default(''),
  price: z.coerce.number().min(1, 'Regular price is required'),
  salePrice: z.union([z.coerce.number().min(0), z.null(), z.literal('')]).optional().transform((v) => (v === '' || v == null || v === 0 ? null : v)),
  // color: the colour option a photo shows (one photo per colour for wholesale blanks), so up to 60 photos.
  images: z.array(z.object({ url: media, publicId: z.string().max(300).optional().default(''), alt: z.string().max(200).optional().default(''), color: z.string().max(40).optional().default('') })).max(60).optional().default([]),
  videos: z.array(z.object({ url: media, publicId: z.string().max(300).optional().default(''), poster: z.string().max(600).optional().default('') })).max(4).optional().default([]),
  sizes: z.array(z.enum(SIZES)).min(1, 'Select at least one size'),
  colors: z.array(z.object({ name: z.string().trim().min(1).max(40), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Colour must be a hex value like #111111') })).min(1, 'Add at least one colour'),
  variants: z.array(z.object({ size: z.enum(SIZES), color: z.string().trim().min(1).max(40), stock: z.coerce.number().int().min(0), sku: z.string().max(60).optional().default('') })).max(400), // wholesale blanks: up to 26 colours x 6 sizes
  category: objectId,
  collections: z.array(objectId).max(10).optional().default([]),
  isNewArrival: z.boolean().optional().default(false),
  isBestSeller: z.boolean().optional().default(false),
  isFeatured: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

// Guarantees exactly one variant per size × colour so stock can never be orphaned.
// Units held for unshipped COD orders are kept from the saved product, never from the form.
function buildVariants(body, existing = []) {
  const stock = new Map(body.variants.map((v) => [`${v.size}|${v.color}`, v]));
  const held = new Map(existing.map((v) => [`${v.size}|${v.color}`, v.reserved || 0]));
  return body.sizes.flatMap((size) => body.colors.map((c) => ({ size, color: c.name, stock: stock.get(`${size}|${c.name}`)?.stock || 0, reserved: held.get(`${size}|${c.name}`) || 0, sku: stock.get(`${size}|${c.name}`)?.sku || '' })));
}

async function uniqueSlug(base, excludeId) {
  const root = slugify(base) || 'product';
  let slug = root;
  for (let i = 2; await Product.exists({ slug, _id: { $ne: excludeId } }); i++) slug = `${root}-${i}`;
  return slug;
}

router.get(
  '/products',
  validate(z.object({ q: z.string().trim().max(80).optional(), category: objectId.optional(), type: z.enum(['retail', 'wholesale', 'all']).optional().default('all'), page: z.coerce.number().int().min(1).optional().default(1), limit: z.coerce.number().int().min(1).max(200).optional().default(20) }), 'query'),
  h(async (req, res) => {
    const { q, category, type, page, limit } = req.validated;
    const filter = {};
    if (q) filter.name = new RegExp(escapeRegex(q), 'i');
    if (category) filter.category = category;
    // Admin tabs: Streetwear (regular products) / Wholesale blanks / All
    const typeFilter = { retail: { isWholesale: { $ne: true } }, wholesale: { isWholesale: true }, all: {} };
    const listFilter = { ...filter, ...typeFilter[type] };
    const [items, total, retailCount, wholesaleCount] = await Promise.all([
      Product.find(listFilter).populate('category', 'name').sort(type === 'wholesale' ? { createdAt: -1, name: 1 } : { createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Product.countDocuments(listFilter),
      Product.countDocuments({ ...filter, ...typeFilter.retail }),
      Product.countDocuments({ ...filter, ...typeFilter.wholesale }),
    ]);
    res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)), counts: { retail: retailCount, wholesale: wholesaleCount, all: retailCount + wholesaleCount } });
  })
);

router.get(
  '/products/:id',
  checkId(),
  h(async (req, res) => {
    const product = await Product.findById(req.params.id);
    if (!product) throw new ApiError(404, 'Product not found');
    res.json({ product });
  })
);

router.post(
  '/products',
  validate(productSchema),
  h(async (req, res) => {
    const body = req.body;
    const product = await Product.create({ ...body, slug: await uniqueSlug(body.slug || body.name), variants: buildVariants(body) });
    res.status(201).json({ product });
  })
);

router.put(
  '/products/:id',
  checkId(),
  validate(productSchema),
  h(async (req, res) => {
    const product = await Product.findById(req.params.id);
    if (!product) throw new ApiError(404, 'Product not found');
    const body = req.body;
    product.set({ ...body, slug: await uniqueSlug(body.slug || body.name, product._id), variants: buildVariants(body, product.variants) });
    await product.save(); // save() (not findByIdAndUpdate) so finalPrice is recalculated
    res.json({ product });
  })
);

router.delete(
  '/products/:id',
  checkId(),
  h(async (req, res) => {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) throw new ApiError(404, 'Product not found');
    await Review.deleteMany({ product: product._id });
    res.json({ message: 'Product deleted' });
  })
);

/* ---------- Simple resources: one factory, five endpoints each ---------- */
function crud(path, Model, schema, { sort = { sortOrder: 1, createdAt: -1 }, populate = null, beforeDelete } = {}) {
  const prep = (body) => (body.slug !== undefined ? { ...body, slug: slugify(body.slug || body.name) } : body);
  router.get(
    `/${path}`,
    h(async (_req, res) => {
      const query = Model.find().sort(sort);
      if (populate) query.populate(populate);
      res.json({ items: await query });
    })
  );
  router.post(`/${path}`, validate(schema), h(async (req, res) => res.status(201).json({ item: await Model.create(prep(req.body)) })));
  router.put(
    `/${path}/:id`,
    checkId(),
    validate(schema),
    h(async (req, res) => {
      const item = await Model.findByIdAndUpdate(req.params.id, prep(req.body), { new: true, runValidators: true });
      if (!item) throw new ApiError(404, 'Not found');
      res.json({ item });
    })
  );
  router.delete(
    `/${path}/:id`,
    checkId(),
    h(async (req, res) => {
      if (beforeDelete) await beforeDelete(req.params.id);
      const item = await Model.findByIdAndDelete(req.params.id);
      if (!item) throw new ApiError(404, 'Not found');
      res.json({ message: 'Deleted' });
    })
  );
}

const url = z.string().trim().max(600).optional().default('');
const base = {
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().max(100).optional().default(''),
  description: z.string().max(500).optional().default(''),
  image: url,
  sortOrder: z.coerce.number().int().optional().default(0),
  isActive: z.boolean().optional().default(true),
};

crud('categories', Category, z.object(base), {
  beforeDelete: async (id) => {
    const n = await Product.countDocuments({ category: id });
    if (n) throw new ApiError(409, `${n} product(s) use this category. Move them to another category first.`);
  },
});

crud('collections', Collection, z.object({ ...base, isFeatured: z.boolean().optional().default(false) }), {
  beforeDelete: (id) => Product.updateMany({ collections: id }, { $pull: { collections: id } }),
});

const optionalDate = z.union([z.string().datetime({ offset: true }), z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(''), z.null()]).optional().transform((v) => (v ? new Date(v) : null));
crud(
  'coupons',
  Coupon,
  z
    .object({
      code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, 'Use 3–30 letters, numbers, - or _'),
      description: z.string().max(200).optional().default(''),
      type: z.enum(['percent', 'flat']),
      value: z.coerce.number().positive(),
      minOrder: z.coerce.number().min(0).optional().default(0),
      maxDiscount: z.coerce.number().min(0).optional().default(0),
      usageLimit: z.coerce.number().int().min(0).optional().default(0),
      perUserLimit: z.coerce.number().int().min(0).optional().default(0),
      startsAt: optionalDate,
      expiresAt: optionalDate,
      isActive: z.boolean().optional().default(true),
    })
    .refine((c) => c.type !== 'percent' || c.value <= 90, { message: 'Percentage discount cannot exceed 90%', path: ['value'] }),
  { sort: { createdAt: -1 } }
);

crud(
  'banners',
  Banner,
  z.object({
    title: z.string().max(120).optional().default(''),
    subtitle: z.string().max(240).optional().default(''),
    eyebrow: z.string().max(60).optional().default(''),
    image: url,
    mobileImage: url,
    videoUrl: url,
    ctaText: z.string().max(40).optional().default('Shop now'),
    link: z.string().max(300).optional().default('/collections/all'),
    placement: z.enum(['hero', 'promo', 'video']),
    sortOrder: z.coerce.number().int().optional().default(0),
    isActive: z.boolean().optional().default(true),
  })
);

crud(
  'videos',
  Video,
  z.object({
    title: z.string().max(120).optional().default(''),
    videoUrl: url,
    poster: url,
    product: z.union([objectId, z.null(), z.literal('')]).optional().transform((v) => v || null),
    sortOrder: z.coerce.number().int().optional().default(0),
    isActive: z.boolean().optional().default(true),
  }),
  { populate: { path: 'product', select: 'name slug' } }
);

/* ---------- Reviews moderation ---------- */
router.get('/reviews', h(async (_req, res) => res.json({ items: await Review.find().sort({ createdAt: -1 }).limit(200).populate('product', 'name slug') })));

router.patch(
  '/reviews/:id',
  checkId(),
  validate(z.object({ isApproved: z.boolean() })),
  h(async (req, res) => {
    const review = await Review.findByIdAndUpdate(req.params.id, { isApproved: req.body.isApproved }, { new: true });
    if (!review) throw new ApiError(404, 'Review not found');
    await Review.recalc(review.product);
    res.json({ item: review });
  })
);

router.delete(
  '/reviews/:id',
  checkId(),
  h(async (req, res) => {
    const review = await Review.findByIdAndDelete(req.params.id);
    if (review) await Review.recalc(review.product);
    res.json({ message: 'Deleted' });
  })
);

export default router;
