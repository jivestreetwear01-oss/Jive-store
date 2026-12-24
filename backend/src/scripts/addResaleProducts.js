/**
 * Adds resale products (other brands' items JIVE resells with their permission) to the store.
 * Photos are read from a local folder (downloaded from the brand's own product page) and uploaded to
 * Cloudinary jive/products/<slug>. Re-running updates the product by slug.
 *
 *   node src/scripts/addResaleProducts.js <photo folder> [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import { assertEnv, env } from '../config/env.js';
import { connectDB } from '../config/db.js';
import Product from '../models/Product.js';
import Category from '../models/Category.js';

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const DIR = path.resolve(args.find((a) => !a.startsWith('--')) || '.');
const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const STOCK = 15; // per size, same as the other streetwear pieces

const CARE = 'Machine wash cold, inside out, with similar colours. Do not bleach. Dry in shade. Warm iron on reverse — do not iron directly on print.';

const PRODUCTS = [
  {
    slug: 'heavenly-restriction-hoodie-off-white',
    name: 'Heavenly Restriction Hoodie – Off White',
    photos: ['kyoshi-1.png', 'kyoshi-2.png', 'kyoshi-3.png', 'kyoshi-4.png', 'kyoshi-5.png'],
    price: 3999,
    salePrice: 1999,
    category: 'oversized-hoodies',
    collections: ['anime', 'streetwear'],
    color: { name: 'Off White', hex: '#e7e2d8' },
    sku: 'JV-HEAVENLY-HOODIE',
    description:
      'A heavyweight off-white hoodie with a clean front and a large ronin-style warrior print on the back in black and muted red, ' +
      'with Japanese-style lettering, brush splatter and distressed ink detailing. Front, back and sleeve graphics with a structured hood. ' +
      'By Kyoshi Studios.',
    fabric: '360 GSM heavyweight cotton fleece with a soft brushed inside.',
    fit: 'Oversized fit with a dense, structured silhouette. Take your regular size for the oversized look, or size down for a relaxed fit.',
  },
  {
    slug: 'one-more-rep-oversized-tee-white',
    name: 'One More Rep Oversized Tee – White',
    photos: ['togg-1.webp', 'togg-2.webp'],
    price: 999,
    salePrice: 799,
    category: 'oversized-t-shirts',
    collections: ['streetwear'],
    color: { name: 'White', hex: '#f5f5f3' },
    sku: 'JV-ONE-MORE-REP-TEE',
    description:
      'A white oversized gym tee with a bold "ONE MORE REP" dumbbell print on the back and a "NO EXCUSES" print on the chest. ' +
      'Made in India. By Toggmuse.',
    fabric: '100% premium cotton, 240 GSM heavyweight — soft, breathable and structured.',
    fit: 'Oversized fit with dropped shoulders. Take your regular size for the oversized look, or size down for a relaxed fit.',
  },
];

async function main() {
  assertEnv();
  if (!DRY) {
    if (!env.cloudinary.cloudName || !env.cloudinary.apiKey || !env.cloudinary.apiSecret) throw new Error('Cloudinary keys missing');
    cloudinary.config({ cloud_name: env.cloudinary.cloudName, api_key: env.cloudinary.apiKey, api_secret: env.cloudinary.apiSecret, secure: true });
  }
  await connectDB();
  console.log(`Database: ${mongoose.connection.host}/${mongoose.connection.name}${DRY ? ' (dry run)' : ''}`);
  const Collection = mongoose.connection.db.collection('collections');

  for (const def of PRODUCTS) {
    const category = await Category.findOne({ slug: def.category });
    if (!category) throw new Error(`Category ${def.category} not found`);
    const cols = await Collection.find({ slug: { $in: def.collections } }).toArray();
    const images = [];
    for (const [i, file] of def.photos.entries()) {
      const full = path.join(DIR, file);
      if (!fs.existsSync(full)) throw new Error(`Missing photo ${full}`);
      if (DRY) {
        images.push({ url: `(upload ${file})`, publicId: '', alt: def.name });
        continue;
      }
      const r = await cloudinary.uploader.upload(full, {
        folder: `jive/products/${def.slug}`, public_id: String(i + 1), overwrite: true, resource_type: 'image', format: 'jpg',
      });
      images.push({ url: r.secure_url, publicId: r.public_id, alt: def.name });
    }
    const doc = {
      name: def.name,
      slug: def.slug,
      description: def.description,
      fabric: def.fabric,
      fit: def.fit,
      care: CARE,
      price: def.price,
      salePrice: def.salePrice,
      images,
      sizes: SIZES,
      colors: [def.color],
      variants: SIZES.map((size) => ({ size, color: def.color.name, stock: STOCK, sku: `${def.sku}-${size}` })),
      category: category._id,
      collections: cols.map((c) => c._id),
      isNewArrival: true,
      isActive: true,
      isWholesale: false,
    };
    if (DRY) {
      console.log(`[dry] ${def.slug}: ₹${def.salePrice} (was ₹${def.price}), ${images.length} photos, ${cols.length} collections`);
      continue;
    }
    const existing = await Product.findOne({ slug: def.slug });
    if (existing) {
      // keep stock already sold/held; refresh everything else
      existing.set({ ...doc, variants: existing.variants });
      await existing.save();
      console.log(`updated ${def.slug}`);
    } else {
      await Product.create(doc);
      console.log(`created ${def.slug}: ₹${def.salePrice} (was ₹${def.price}), ${images.length} photos`);
    }
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
