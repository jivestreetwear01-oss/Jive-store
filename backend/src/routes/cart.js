import { Router } from 'express';
import mongoose from 'mongoose';
import Cart from '../models/Cart.js';
import Wishlist from '../models/Wishlist.js';
import Product from '../models/Product.js';
import { protect } from '../middleware/auth.js';
import { objectId, validate, z } from '../middleware/validate.js';
import { h } from '../utils/http.js';

const router = Router();

const itemsSchema = z.object({
  items: z
    .array(z.object({ productId: objectId, size: z.string().max(5), color: z.string().max(40), qty: z.coerce.number().int().min(1).max(10) }))
    .max(50),
});

// Turns raw {productId,size,color,qty} into display snapshots with live price and stock.
async function normalize(items) {
  const products = await Product.find({ _id: { $in: items.map((i) => i.productId) }, isActive: true }).select('name slug price finalPrice images variants');
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const seen = new Set();
  const out = [];
  for (const it of items) {
    const key = `${it.productId}|${it.size}|${it.color}`;
    const p = byId.get(String(it.productId));
    const v = p?.variants.find((x) => x.size === it.size && x.color === it.color);
    if (!p || !v || seen.has(key)) continue;
    seen.add(key);
    out.push({ productId: String(p._id), slug: p.slug, name: p.name, image: p.images[0]?.url || '', size: it.size, color: it.color, qty: Math.max(1, Math.min(it.qty, v.stock || 1)), price: p.finalPrice, mrp: p.price, stock: v.stock });
  }
  return out;
}

// Guests: refresh local cart snapshots without saving anything.
router.post('/refresh', validate(itemsSchema), h(async (req, res) => res.json({ items: await normalize(req.body.items) })));

router.get(
  '/',
  protect,
  h(async (req, res) => {
    const cart = await Cart.findOne({ user: req.user._id });
    const raw = (cart?.items || []).map((i) => ({ productId: String(i.product), size: i.size, color: i.color, qty: i.qty }));
    res.json({ items: await normalize(raw) });
  })
);

router.put(
  '/',
  protect,
  validate(itemsSchema),
  h(async (req, res) => {
    const items = await normalize(req.body.items);
    await Cart.updateOne({ user: req.user._id }, { items: items.map((i) => ({ product: i.productId, size: i.size, color: i.color, qty: i.qty })) }, { upsert: true });
    res.json({ items });
  })
);

router.get(
  '/wishlist',
  protect,
  h(async (req, res) => {
    const w = await Wishlist.findOne({ user: req.user._id });
    res.json({ ids: (w?.products || []).map(String) });
  })
);

router.put(
  '/wishlist',
  protect,
  validate(z.object({ ids: z.array(z.string()).max(100) })),
  h(async (req, res) => {
    const ids = [...new Set(req.body.ids.filter((id) => mongoose.isValidObjectId(id)))];
    await Wishlist.updateOne({ user: req.user._id }, { products: ids }, { upsert: true });
    res.json({ ids });
  })
);

export default router;
