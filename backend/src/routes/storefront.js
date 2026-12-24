import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import Collection from '../models/Collection.js';
import Banner from '../models/Banner.js';
import Setting from '../models/Setting.js';
import { Message, Subscriber, Video } from '../models/Misc.js';
import { validate, z } from '../middleware/validate.js';
import { h } from '../utils/http.js';
import { CARD_FIELDS } from './products.js';

const router = Router();

const publicSettings = (s) => ({
  store: s.store,
  announcement: s.announcement,
  shipping: s.shipping,
  tax: s.tax,
  payment: { razorpayEnabled: s.payment.razorpayEnabled, codEnabled: s.payment.codEnabled, codFee: s.payment.codFee, prepaidDiscountPercent: s.payment.prepaidDiscountPercent },
  brandStory: s.homepage.brandStory,
  instagram: s.homepage.instagram,
});

const nav = () =>
  Promise.all([
    Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).select('name slug image description'),
    Collection.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).select('name slug image description isFeatured menuGroup'),
  ]);

// Header, footer, announcement bar.
router.get(
  '/config',
  h(async (_req, res) => {
    const [settings, [categories, collections]] = await Promise.all([Setting.getSite(), nav()]);
    res.json({ settings: publicSettings(settings), categories, collections });
  })
);

router.get(
  '/home',
  h(async (_req, res) => {
    const settings = await Setting.getSite();
    const cards = (filter, sort = { createdAt: -1 }, limit = 8) => Product.find({ isActive: true, isWholesale: { $ne: true }, ...filter }).select(CARD_FIELDS).sort(sort).limit(limit);
    const [[categories, collections], banners, videos] = await Promise.all([
      nav(),
      Banner.find({ isActive: true }).sort({ sortOrder: 1, createdAt: -1 }),
      Video.find({ isActive: true }).sort({ sortOrder: 1, createdAt: -1 }).limit(10).populate('product', CARD_FIELDS),
    ]);

    const picked = settings.homepage.featuredProducts || [];
    const featuredIds = settings.homepage.featuredCollections || [];
    const showcase = featuredIds.length ? collections.filter((c) => featuredIds.some((id) => String(id) === String(c._id))) : collections.filter((c) => c.isFeatured);

    const hoodieCat = categories.find((c) => c.slug === 'oversized-hoodies');
    const [newArrivals, bestSellers, featured, hoodies, allProducts, ...perCollection] = await Promise.all([
      cards({ isNewArrival: true }),
      cards({ isBestSeller: true }, { sold: -1, createdAt: -1 }),
      picked.length ? cards({ _id: { $in: picked } }, { createdAt: -1 }, 12) : cards({ isFeatured: true }),
      hoodieCat ? cards({ category: hoodieCat._id }, { createdAt: -1 }, 4) : [],
      cards({}, { createdAt: -1 }, 16),
      ...showcase.map((c) => cards({ collections: c._id })),
    ]);

    res.json({
      settings: publicSettings(settings),
      banners: { hero: banners.filter((b) => b.placement === 'hero'), promo: banners.filter((b) => b.placement === 'promo'), video: banners.filter((b) => b.placement === 'video') },
      categories,
      collections,
      showcase: showcase.map((c, i) => ({ collection: c, products: perCollection[i] })),
      newArrivals,
      bestSellers,
      featured,
      hoodies,
      allProducts,
      videos,
    });
  })
);

router.get(
  '/videos',
  h(async (_req, res) => res.json({ videos: await Video.find({ isActive: true }).sort({ sortOrder: 1, createdAt: -1 }).populate('product', CARD_FIELDS) }))
);

const formLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: { message: 'Too many submissions. Please try again later.' } });

router.post(
  '/newsletter',
  formLimiter,
  validate(z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email') })),
  h(async (req, res) => {
    await Subscriber.updateOne({ email: req.body.email }, { email: req.body.email }, { upsert: true });
    res.status(201).json({ message: "You're on the list." });
  })
);

router.post(
  '/contact',
  formLimiter,
  validate(
    z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().toLowerCase().email('Enter a valid email'),
      phone: z.string().trim().max(20).optional().default(''),
      subject: z.string().trim().max(160).optional().default(''),
      message: z.string().trim().min(10, 'Please write at least 10 characters').max(4000),
    })
  ),
  h(async (req, res) => {
    await Message.create(req.body);
    res.status(201).json({ message: 'Thanks — we will get back to you within 24 hours.' });
  })
);

export default router;
