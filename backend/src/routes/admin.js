import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import Admin from '../models/Admin.js';
import User from '../models/User.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Address from '../models/Address.js';
import Setting from '../models/Setting.js';
import { Message, Subscriber } from '../models/Misc.js';
import { phoneOtpEnabled } from '../services/phoneOtp.js';
import { env } from '../config/env.js';
import { adminProtect, requireRole } from '../middleware/auth.js';
import { checkId, objectId, validate, z } from '../middleware/validate.js';
import { ApiError, escapeRegex, h } from '../utils/http.js';
import { comparePassword, hashPassword, signAdminToken } from '../utils/tokens.js';
import catalog from './adminCatalog.js';
import orders from './adminOrders.js';

const router = Router();

/* ---------- Auth ---------- */
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: { message: 'Too many sign-in attempts. Try again in 15 minutes.' } });

router.post(
  '/auth/login',
  loginLimiter,
  validate(z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(72) })),
  h(async (req, res) => {
    const admin = await Admin.findOne({ email: req.body.email }).select('+passwordHash');
    if (!admin || !admin.isActive || !(await comparePassword(req.body.password, admin.passwordHash))) throw new ApiError(401, 'Incorrect email or password');
    admin.lastLogin = new Date();
    await admin.save();
    res.json({ token: signAdminToken(admin), admin: admin.toPublic() });
  })
);

// Everything below requires a valid admin token.
router.use(adminProtect);

router.get('/auth/me', (req, res) => res.json({ admin: req.admin.toPublic() }));

router.patch(
  '/auth/profile',
  validate(z.object({ name: z.string().trim().min(2).max(80), email: z.string().trim().toLowerCase().email() })),
  h(async (req, res) => {
    Object.assign(req.admin, req.body);
    await req.admin.save();
    res.json({ admin: req.admin.toPublic() });
  })
);

router.post(
  '/auth/password',
  validate(z.object({ currentPassword: z.string().min(1).max(72), newPassword: z.string().min(10, 'Use at least 10 characters').max(72) })),
  h(async (req, res) => {
    const admin = await Admin.findById(req.admin._id).select('+passwordHash');
    if (!(await comparePassword(req.body.currentPassword, admin.passwordHash))) throw new ApiError(400, 'Current password is incorrect');
    admin.passwordHash = await hashPassword(req.body.newPassword);
    await admin.save();
    res.json({ message: 'Password updated' });
  })
);

/* ---------- Dashboard ---------- */
router.get(
  '/dashboard',
  h(async (_req, res) => {
    // Revenue counts money actually earned: paid online orders plus COD orders that were not cancelled/returned.
    const earning = { status: { $nin: ['cancelled', 'returned'] }, $or: [{ paymentStatus: { $in: ['paid', 'partially_refunded'] } }, { paymentMethod: 'cod', paymentStatus: 'pending' }] };
    const real = { $or: [{ paymentMethod: 'cod' }, { paymentStatus: { $ne: 'pending' } }] };
    const since = new Date(Date.now() - 29 * 24 * 3600 * 1000);
    since.setHours(0, 0, 0, 0);

    const [revenueAgg, totalOrders, totalCustomers, totalProducts, pendingOrders, completedOrders, daily, statusAgg, topProducts, recentOrders, lowStock] = await Promise.all([
      Order.aggregate([{ $match: earning }, { $group: { _id: null, total: { $sum: { $subtract: ['$total', '$refundedAmount'] } } } }]),
      Order.countDocuments(real),
      User.countDocuments({}),
      Product.countDocuments({}),
      Order.countDocuments({ ...real, status: { $in: ['pending', 'confirmed', 'processing'] }, paymentStatus: { $ne: 'failed' } }),
      Order.countDocuments({ status: 'delivered' }),
      Order.aggregate([
        { $match: { ...earning, createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, revenue: { $sum: '$total' }, orders: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate([{ $match: real }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Order.aggregate([
        { $match: earning },
        { $unwind: '$items' },
        { $group: { _id: '$items.product', name: { $first: '$items.name' }, image: { $first: '$items.image' }, units: { $sum: '$items.qty' }, revenue: { $sum: { $multiply: ['$items.qty', '$items.price'] } } } },
        { $sort: { units: -1 } },
        { $limit: 5 },
      ]),
      Order.find(real).sort({ createdAt: -1 }).limit(8).select('orderNumber total status paymentStatus paymentMethod createdAt shippingAddress.fullName'),
      Product.find({ isActive: true, variants: { $elemMatch: { stock: { $lte: 3 } } } }).select('name slug variants images').limit(8),
    ]);

    // Fill missing days so the chart has a continuous 30-day axis.
    const map = new Map(daily.map((d) => [d._id, d]));
    const series = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date(since.getTime() + i * 24 * 3600 * 1000);
      const key = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      series.push({ date: key, revenue: map.get(key)?.revenue || 0, orders: map.get(key)?.orders || 0 });
    }

    res.json({
      stats: { revenue: revenueAgg[0]?.total || 0, totalOrders, totalCustomers, totalProducts, pendingOrders, completedOrders },
      series,
      statusBreakdown: statusAgg.map((s) => ({ status: s._id, count: s.count })),
      topProducts,
      recentOrders,
      lowStock,
    });
  })
);

/* ---------- Customers ---------- */
router.get(
  '/customers',
  validate(z.object({ q: z.string().trim().max(80).optional(), page: z.coerce.number().int().min(1).optional().default(1) }), 'query'),
  h(async (req, res) => {
    const { q, page } = req.validated;
    const limit = 20;
    const filter = {};
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { contactEmail: rx }, { phone: rx }];
    }
    const [users, total] = await Promise.all([User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), User.countDocuments(filter)]);
    const stats = await Order.aggregate([
      { $match: { user: { $in: users.map((u) => u._id) }, status: { $ne: 'cancelled' }, $or: [{ paymentMethod: 'cod' }, { paymentStatus: 'paid' }] } },
      { $group: { _id: '$user', orders: { $sum: 1 }, spent: { $sum: '$total' } } },
    ]);
    const byUser = new Map(stats.map((s) => [String(s._id), s]));
    res.json({
      items: users.map((u) => ({ ...u.toPublic(), isBlocked: u.isBlocked, orders: byUser.get(String(u._id))?.orders || 0, spent: byUser.get(String(u._id))?.spent || 0 })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  })
);

router.get(
  '/customers/:id',
  checkId(),
  h(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) throw new ApiError(404, 'Customer not found');
    const [orders, addresses] = await Promise.all([Order.find({ user: user._id }).sort({ createdAt: -1 }).limit(100), Address.find({ user: user._id })]);
    res.json({ customer: { ...user.toPublic(), isBlocked: user.isBlocked }, orders, addresses });
  })
);

router.patch(
  '/customers/:id',
  checkId(),
  validate(z.object({ isBlocked: z.boolean() })),
  h(async (req, res) => {
    const user = await User.findByIdAndUpdate(req.params.id, { isBlocked: req.body.isBlocked }, { new: true });
    if (!user) throw new ApiError(404, 'Customer not found');
    res.json({ customer: { ...user.toPublic(), isBlocked: user.isBlocked } });
  })
);

router.get('/messages', h(async (_req, res) => res.json({ items: await Message.find().sort({ createdAt: -1 }).limit(200) })));
router.get('/subscribers', h(async (_req, res) => res.json({ items: await Subscriber.find().sort({ createdAt: -1 }).limit(2000) })));

/* ---------- Settings (website + payment + shipping + tax) ---------- */
router.get('/settings', h(async (_req, res) => res.json({ settings: await Setting.getSite(), integrations: { razorpay: !!(env.razorpay.keyId && env.razorpay.keySecret), razorpayWebhook: !!env.razorpay.webhookSecret, cloudinary: !!env.cloudinary.cloudName, smtp: !!env.smtp.host, google: !!env.googleClientId, phoneOtp: phoneOtpEnabled } })));

const settingsSchema = z
  .object({
    store: z.object({ name: z.string().max(60), email: z.string().max(120), phone: z.string().max(30), address: z.string().max(300), gstin: z.string().max(20), instagram: z.string().max(200) }).partial(),
    announcement: z.object({ isActive: z.boolean(), messages: z.array(z.string().trim().min(1).max(140)).max(6) }).partial(),
    shipping: z.object({ flatRate: z.coerce.number().min(0), freeAbove: z.coerce.number().min(0), estimatedDays: z.string().max(60), returnFee: z.coerce.number().min(0).max(5000) }).partial(),
    tax: z.object({ rate: z.coerce.number().min(0).max(40), inclusive: z.boolean() }).partial(),
    payment: z.object({ razorpayEnabled: z.boolean(), codEnabled: z.boolean(), codFee: z.coerce.number().min(0), codMaxOrder: z.coerce.number().min(0), prepaidDiscountPercent: z.coerce.number().min(0).max(50) }).partial(),
    homepage: z
      .object({
        featuredCollections: z.array(objectId).max(8),
        featuredProducts: z.array(objectId).max(12),
        brandStory: z.object({ title: z.string().max(120), body: z.string().max(2000), image: z.string().max(500) }).partial(),
        instagram: z.array(z.string().max(500)).max(12),
      })
      .partial(),
  })
  .partial();

router.put(
  '/settings',
  validate(settingsSchema),
  h(async (req, res) => {
    const moneySections = ['payment', 'tax', 'shipping'];
    if (req.admin.role !== 'superadmin' && moneySections.some((k) => req.body[k])) throw new ApiError(403, 'Only a super admin can change payment, tax and shipping settings');
    const settings = await Setting.getSite();
    for (const [section, values] of Object.entries(req.body)) {
      for (const [k, v] of Object.entries(values)) {
        if (section === 'homepage' && k === 'brandStory') Object.assign(settings.homepage.brandStory, v);
        else settings[section][k] = v;
      }
    }
    await settings.save();
    res.json({ settings });
  })
);

/* ---------- Team (super admin only) ---------- */
router.get('/team', requireRole('superadmin'), h(async (_req, res) => res.json({ items: (await Admin.find().sort({ createdAt: 1 })).map((a) => ({ ...a.toPublic(), isActive: a.isActive })) })));

router.post(
  '/team',
  requireRole('superadmin'),
  validate(z.object({ name: z.string().trim().min(2).max(80), email: z.string().trim().toLowerCase().email(), password: z.string().min(10).max(72), role: z.enum(['superadmin', 'manager']) })),
  h(async (req, res) => {
    const admin = await Admin.create({ name: req.body.name, email: req.body.email, role: req.body.role, passwordHash: await hashPassword(req.body.password) });
    res.status(201).json({ admin: admin.toPublic() });
  })
);

router.delete(
  '/team/:id',
  requireRole('superadmin'),
  checkId(),
  h(async (req, res) => {
    if (String(req.admin._id) === req.params.id) throw new ApiError(400, 'You cannot remove your own account');
    await Admin.findByIdAndDelete(req.params.id);
    res.json({ message: 'Admin removed' });
  })
);

/* ---------- Uploads (Cloudinary) ---------- */
if (env.cloudinary.cloudName) cloudinary.config({ cloud_name: env.cloudinary.cloudName, api_key: env.cloudinary.apiKey, api_secret: env.cloudinary.apiSecret, secure: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 60 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => (/^(image\/(jpeg|png|webp|avif|gif)|video\/(mp4|webm|quicktime))$/.test(file.mimetype) ? cb(null, true) : cb(new ApiError(400, 'Only JPG, PNG, WebP, AVIF, GIF images and MP4, WebM, MOV videos are allowed'))),
});

const toCloudinary = (file) =>
  new Promise((resolve, reject) => {
    const isVideo = file.mimetype.startsWith('video/');
    const stream = cloudinary.uploader.upload_stream({ folder: isVideo ? 'jive/videos' : 'jive/images', resource_type: isVideo ? 'video' : 'image' }, (err, result) => {
      if (err) return reject(new ApiError(502, `Upload failed: ${err.message}`));
      resolve({
        url: result.secure_url,
        publicId: result.public_id,
        resourceType: result.resource_type,
        poster: isVideo ? result.secure_url.replace(/\.[a-z0-9]+$/i, '.jpg') : '',
      });
    });
    stream.end(file.buffer);
  });

router.post(
  '/upload',
  upload.array('files', 10),
  h(async (req, res) => {
    if (!env.cloudinary.cloudName || !env.cloudinary.apiKey || !env.cloudinary.apiSecret) throw new ApiError(503, 'Cloudinary is not configured. Add CLOUDINARY_* keys to the server .env file.');
    if (!req.files?.length) throw new ApiError(400, 'No files received');
    res.status(201).json({ files: await Promise.all(req.files.map(toCloudinary)) });
  })
);

router.use(catalog);
router.use('/orders', orders);

export default router;
