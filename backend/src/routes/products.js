import { Router } from 'express';
import mongoose from 'mongoose';
import Product, { SIZES } from '../models/Product.js';
import Category from '../models/Category.js';
import Collection from '../models/Collection.js';
import Review from '../models/Review.js';
import Order from '../models/Order.js';
import { protect } from '../middleware/auth.js';
import { checkId, validate, z } from '../middleware/validate.js';
import { ApiError, escapeRegex, h } from '../utils/http.js';
import { WHOLESALE_GROUPS } from '../utils/wholesale.js';

const router = Router();

export const CARD_FIELDS = 'name slug price salePrice finalPrice images colors sizes variants isNewArrival isBestSeller ratingAvg ratingCount category createdAt isWholesale';

const SPECIAL = {
  all: { title: 'Shop All', description: 'Every JIVE piece in one place.', filter: {} },
  'new-arrivals': { title: 'New Arrivals', description: 'Fresh off the line. The latest drops from JIVE.', filter: { isNewArrival: true } },
  'best-sellers': { title: 'Best Sellers', description: 'The pieces everyone keeps coming back for.', filter: { isBestSeller: true } },
  featured: { title: 'Featured', description: 'Hand-picked by the JIVE team.', filter: { isFeatured: true } },
  sale: { title: 'Sale', description: 'Limited-time prices on selected styles.', filter: { salePrice: { $ne: null } } },
};

async function resolveHandle(handle) {
  if (!handle) return SPECIAL.all;
  if (SPECIAL[handle]) return SPECIAL[handle];
  const category = await Category.findOne({ slug: handle, isActive: true });
  if (category) return { title: category.name, description: category.description, image: category.image, filter: { category: category._id } };
  const collection = await Collection.findOne({ slug: handle, isActive: true });
  if (collection) return { title: collection.name, description: collection.description, image: collection.image, filter: { collections: collection._id } };
  throw new ApiError(404, 'Collection not found');
}

const listQuery = z.object({
  handle: z.string().max(80).optional(),
  q: z.string().trim().max(80).optional(),
  group: z.string().max(40).optional(),
  size: z.string().max(60).optional(),
  color: z.string().max(300).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStock: z.enum(['1']).optional(),
  sort: z.enum(['featured', 'newest', 'price-asc', 'price-desc', 'best-selling', 'rating']).optional().default('featured'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(48).optional().default(16),
});

const SORTS = {
  featured: { isFeatured: -1, isBestSeller: -1, createdAt: -1 },
  newest: { createdAt: -1 },
  'price-asc': { finalPrice: 1 },
  'price-desc': { finalPrice: -1 },
  'best-selling': { sold: -1, createdAt: -1 },
  rating: { ratingAvg: -1, ratingCount: -1 },
};

router.get(
  '/',
  validate(listQuery, 'query'),
  h(async (req, res) => {
    const { handle, q, group, size, color, minPrice, maxPrice, inStock, sort, page, limit } = req.validated;
    const meta = await resolveHandle(handle);
    // Wholesale blanks only show in their own category/collection (and in search), not in Shop All etc.
    const base = { isActive: true, ...(SPECIAL[handle || 'all'] && !q ? { isWholesale: { $ne: true } } : {}), ...meta.filter };
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      base.$or = [{ name: rx }, { description: rx }];
    }

    // Wholesale sub-tabs: counts per group, then narrow the list (facets follow the chosen tab).
    let groups;
    if (handle === 'wholesale-blanks') {
      const counts = await Product.aggregate([{ $match: base }, { $group: { _id: '$wholesaleGroup', n: { $sum: 1 } } }]);
      const byGroup = new Map(counts.map((c) => [c._id, c.n]));
      groups = WHOLESALE_GROUPS.map((g) => ({ ...g, count: byGroup.get(g.slug) || 0 })).filter((g) => g.count);
      if (group && groups.some((g) => g.slug === group)) base.wholesaleGroup = group;
    }

    // Facets come from the unfiltered set so options do not disappear as filters are applied.
    const facetDocs = await Product.find(base).select('sizes colors finalPrice').lean();
    const sizeSet = new Set();
    const colorMap = new Map();
    let lo = Infinity;
    let hi = 0;
    for (const d of facetDocs) {
      (d.sizes || []).forEach((s) => sizeSet.add(s));
      (d.colors || []).forEach((c) => colorMap.set(c.name, c.hex));
      lo = Math.min(lo, d.finalPrice);
      hi = Math.max(hi, d.finalPrice);
    }
    const order = SIZES;
    const facets = {
      sizes: order.filter((s) => sizeSet.has(s)),
      colors: [...colorMap].map(([name, hex]) => ({ name, hex })),
      minPrice: facetDocs.length ? Math.floor(lo) : 0,
      maxPrice: Math.ceil(hi),
    };

    const filter = { ...base };
    if (size) filter.sizes = { $in: size.split(',').filter(Boolean) };
    if (color) filter['colors.name'] = { $in: color.split(',').filter(Boolean) };
    if (minPrice != null || maxPrice != null) {
      filter.finalPrice = {};
      if (minPrice != null) filter.finalPrice.$gte = minPrice;
      if (maxPrice != null) filter.finalPrice.$lte = maxPrice;
    }
    if (inStock) filter.variants = { $elemMatch: { stock: { $gt: 0 } } };

    const [items, total] = await Promise.all([
      Product.find(filter).select(CARD_FIELDS).sort(SORTS[sort]).skip((page - 1) * limit).limit(limit),
      Product.countDocuments(filter),
    ]);
    res.json({ groups, title: q ? `Results for “${q}”` : meta.title, description: meta.description || '', image: meta.image || '', items, total, page, pages: Math.max(1, Math.ceil(total / limit)), facets });
  })
);

router.get(
  '/by-ids',
  validate(z.object({ ids: z.string().max(2000) }), 'query'),
  h(async (req, res) => {
    const ids = req.validated.ids.split(',').filter((id) => mongoose.isValidObjectId(id)).slice(0, 60);
    const docs = await Product.find({ _id: { $in: ids }, isActive: true }).select(CARD_FIELDS);
    const byId = new Map(docs.map((d) => [String(d._id), d]));
    res.json({ items: ids.map((id) => byId.get(id)).filter(Boolean) });
  })
);

router.get(
  '/:slug',
  h(async (req, res) => {
    const wanted = String(req.params.slug).toLowerCase();
    // an old address of a renamed product still finds it; the storefront then redirects to product.slug
    const product =
      (await Product.findOne({ slug: wanted, isActive: true }).populate('category', 'name slug').populate('collections', 'name slug')) ||
      (await Product.findOne({ oldSlugs: wanted, isActive: true }).populate('category', 'name slug').populate('collections', 'name slug'));
    if (!product) throw new ApiError(404, 'Product not found');
    const [related, reviews] = await Promise.all([
      Product.find({ _id: { $ne: product._id }, isActive: true, $or: [{ category: product.category?._id }, { collections: { $in: product.collections.map((c) => c._id) } }] })
        .select(CARD_FIELDS)
        .sort({ sold: -1 })
        .limit(4),
      Review.find({ product: product._id, isApproved: true }).sort({ createdAt: -1 }).limit(50).select('name rating title comment verifiedPurchase createdAt'),
    ]);
    res.json({ product, related, reviews });
  })
);

router.post(
  '/:id/reviews',
  protect,
  checkId(),
  validate(z.object({ rating: z.coerce.number().int().min(1).max(5), title: z.string().trim().max(120).optional().default(''), comment: z.string().trim().min(3, 'Tell us a little more').max(2000) })),
  h(async (req, res) => {
    const product = await Product.findOne({ _id: req.params.id, isActive: true }).select('_id');
    if (!product) throw new ApiError(404, 'Product not found');
    const bought = await Order.exists({ user: req.user._id, 'items.product': product._id, status: { $in: ['confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered'] } });
    const review = await Review.findOneAndUpdate(
      { product: product._id, user: req.user._id },
      { ...req.body, name: req.user.name, verifiedPurchase: !!bought, isApproved: true },
      { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
    );
    await Review.recalc(product._id);
    res.status(201).json({ review });
  })
);

export default router;
