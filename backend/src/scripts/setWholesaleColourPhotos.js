/**
 * Gives every wholesale blank one model photo per colour, so the product page switches photo with the colour.
 * Photos come from design/whatsapp-catalog/site_colour_photos.py (site-photos/manifest.json).
 *
 *   node src/scripts/setWholesaleColourPhotos.js [--dir <site-photos folder>] [--dry-run]
 *
 * Uploads to Cloudinary folder jive/wholesale/colours (overwriting by name, so re-running is safe) and
 * replaces each product's images with [{ url, publicId, alt, color }]. Products marked "keep" are untouched.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import { assertEnv, env } from '../config/env.js';
import { connectDB } from '../config/db.js';
import Product from '../models/Product.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const dirArg = args.indexOf('--dir') >= 0 ? args[args.indexOf('--dir') + 1] : null;
const DIR = path.resolve(dirArg || path.join(here, '../../../../design/whatsapp-catalog/site-photos'));
const SRC_IMAGES = path.resolve(DIR, '../images');
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function upload(file, publicId) {
  if (DRY) return { url: `(upload ${path.basename(file)})`, publicId };
  const r = await cloudinary.uploader.upload(file, { folder: 'jive/wholesale/colours', public_id: publicId, overwrite: true, resource_type: 'image' });
  return { url: r.secure_url, publicId: r.public_id };
}

// Small pool so 300+ uploads don't take forever but stay polite to Cloudinary.
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

async function main() {
  assertEnv();
  const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
  if (!DRY) {
    if (!env.cloudinary.cloudName || !env.cloudinary.apiKey || !env.cloudinary.apiSecret) throw new Error('Cloudinary keys missing');
    cloudinary.config({ cloud_name: env.cloudinary.cloudName, api_key: env.cloudinary.apiKey, api_secret: env.cloudinary.apiSecret, secure: true });
  }
  await connectDB();
  console.log(`Database: ${mongoose.connection.host}/${mongoose.connection.name}${DRY ? ' (dry run)' : ''}\nPhotos:   ${DIR}`);

  let updated = 0;
  let photos = 0;
  for (const [slug, entry] of Object.entries(manifest)) {
    if (entry.keep) continue;
    const product = await Product.findOne({ slug, isWholesale: true });
    if (!product) {
      console.warn(`! ${slug}: not on the site, skipped`);
      continue;
    }
    const known = new Set(product.colors.map((c) => c.name));
    const list = entry.photos.filter((p) => {
      if (!known.has(p.color)) console.warn(`! ${slug}: colour "${p.color}" is not on the product, skipped`);
      return known.has(p.color);
    });
    // The untouched supplier photo comes first (no colour tag): product cards use it, and colours without a
    // recoloured photo of their own show it next to their swatch.
    const images = [];
    if (entry.original) {
      images.push({ ...(await upload(path.join(SRC_IMAGES, entry.original), `${slug}-original`)), alt: product.name, color: '' });
    }
    images.push(...(await pool(list, 4, async (p) => ({
      ...(await upload(path.join(DIR, p.file), `${slug}-${slugify(p.color)}`)),
      alt: `${product.name} — ${p.color}`,
      color: p.color,
    }))));
    for (const extra of entry.extra || []) {
      images.push({ ...(await upload(path.join(SRC_IMAGES, extra), `${slug}-pack`)), alt: `${product.name} — colour pack`, color: '' });
    }
    photos += images.length;
    if (!DRY) {
      // Update only the images (no validation of other fields, no change to stock).
      await Product.updateOne({ _id: product._id }, { $set: { images } });
    }
    updated += 1;
    console.log(`${DRY ? '[dry] ' : ''}${slug}: ${images.length} photos`);
  }
  console.log(`\n${updated} products, ${photos} photos${DRY ? ' (dry run — nothing written)' : ''}`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
