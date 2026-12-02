import { Router } from 'express';
import Product from '../models/Product.js';
import { env } from '../config/env.js';
import { h } from '../utils/http.js';

/**
 * Product feeds for Meta Commerce Manager (WhatsApp Business / Facebook / Instagram catalog).
 * Commerce Manager → Catalog → Data sources → Data feed → "Use a URL" → schedule daily.
 * One row per size × colour; rows of the same product share item_group_id so they show as one item with options.
 */
const router = Router();

const SITE = (env.siteUrl || env.clientUrls.find((u) => u.startsWith('https://')) || 'https://jivestreetwear.in').replace(/\/$/, '');
const abs = (u) => (!u ? '' : /^https?:\/\//.test(u) ? u : `${SITE}${u.startsWith('/') ? '' : '/'}${u}`);
const csv = (v) => {
  const s = String(v ?? '').replace(/\r?\n+/g, ' ').trim();
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const money = (n) => `${Number(n).toFixed(2)} INR`;
const plain = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const COLUMNS = ['id', 'item_group_id', 'title', 'description', 'availability', 'condition', 'price', 'sale_price', 'link', 'image_link', 'additional_image_link', 'brand', 'google_product_category', 'product_type', 'size', 'color', 'gender', 'age_group', 'quantity_to_sell_on_facebook'];

// Size order and newest first, so the catalog reads tidily.
const SIZE_ORDER = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];

export async function metaCatalogRows() {
  // Wholesale blanks are kept out: they were added to the WhatsApp catalogue by hand.
  const products = await Product.find({ isActive: true, isWholesale: { $ne: true } }).populate('category', 'name').sort({ isNewArrival: -1, createdAt: -1 });
  const rows = [];
  for (const p of products) {
    const images = (p.images || []).map((i) => abs(i.url)).filter(Boolean);
    if (!images.length) continue; // Meta rejects items without an image
    const desc = plain([p.description, p.fabric && `Fabric: ${p.fabric}`, p.fit && `Fit: ${p.fit}`].filter(Boolean).join(' · ')) || `${p.name} by JIVE Streetwear.`;
    const type = p.category?.name || 'Clothing';
    const isHoodie = /hoodie|sweat/i.test(`${p.name} ${type}`);
    const variants = [...(p.variants || [])].sort((a, b) => a.color.localeCompare(b.color) || SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size));
    for (const v of variants) {
      const stock = Math.max(0, v.stock || 0);
      rows.push({
        id: (v.sku || `${p.slug}-${v.color}-${v.size}`).replace(/\s+/g, '-').toLowerCase().slice(0, 100),
        item_group_id: p.slug,
        title: `${p.name}`.slice(0, 150),
        description: desc.slice(0, 9999),
        availability: stock > 0 ? 'in stock' : 'out of stock',
        condition: 'new',
        price: money(p.price),
        sale_price: p.salePrice != null && p.salePrice < p.price ? money(p.salePrice) : '',
        link: `${SITE}/products/${p.slug}`,
        image_link: images[0],
        additional_image_link: images.slice(1, 10).join(','),
        brand: 'JIVE Streetwear',
        google_product_category: isHoodie ? 'Apparel & Accessories > Clothing > Activewear > Sweatshirts' : 'Apparel & Accessories > Clothing > Shirts & Tops',
        product_type: type,
        size: v.size,
        color: v.color,
        gender: 'unisex',
        age_group: 'adult',
        quantity_to_sell_on_facebook: stock,
      });
    }
  }
  return rows;
}

router.get(
  '/meta-catalog.csv',
  h(async (_req, res) => {
    const rows = await metaCatalogRows();
    const body = [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => csv(r[c])).join(','))].join('\n');
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'public, max-age=900' }).send(body);
  })
);

export default router;
