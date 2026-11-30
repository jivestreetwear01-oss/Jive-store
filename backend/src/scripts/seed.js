/**
 * Seeds a fresh database with the first admin, categories, collections, sample products,
 * coupons, banners and site settings so the store works end-to-end on day one.
 *
 *   npm run seed            → adds anything missing (safe to re-run)
 *   npm run seed -- --reset → wipes catalogue data first (never touches users or orders)
 *
 * Sample products use placeholder artwork from frontend/public/placeholders.
 * Replace them with real photography from the admin panel (Products → Edit → Images).
 */
import mongoose from 'mongoose';
import { assertEnv, env } from '../config/env.js';
import { connectDB } from '../config/db.js';
import Admin from '../models/Admin.js';
import Category from '../models/Category.js';
import Collection from '../models/Collection.js';
import Product from '../models/Product.js';
import Coupon from '../models/Coupon.js';
import Banner from '../models/Banner.js';
import Setting from '../models/Setting.js';
import { Video } from '../models/Misc.js';
import { hashPassword } from '../utils/tokens.js';

assertEnv();
const reset = process.argv.includes('--reset');
const P = '/placeholders';

const COLORS = {
  black: { name: 'Black', hex: '#0b0b0b', key: 'black' },
  white: { name: 'Off White', hex: '#f2f0ea', key: 'white' },
  charcoal: { name: 'Charcoal', hex: '#3a3a3c', key: 'charcoal' },
  grey: { name: 'Stone Grey', hex: '#9a9a96', key: 'grey' },
  sand: { name: 'Sand', hex: '#cfc6b4', key: 'sand' },
};

const categories = [
  { name: 'Oversized T-Shirts', slug: 'oversized-t-shirts', description: 'Drop-shoulder, heavyweight tees cut for a relaxed street silhouette.', image: `${P}/tee-black-front.svg`, sortOrder: 1 },
  { name: 'Graphic T-Shirts', slug: 'graphic-t-shirts', description: 'Statement prints on premium heavyweight cotton.', image: `${P}/tee-white-back.svg`, sortOrder: 2 },
  { name: 'Oversized Hoodies', slug: 'oversized-hoodies', description: 'Brushed fleece hoodies with a boxy, layered fit.', image: `${P}/hoodie-charcoal-front.svg`, sortOrder: 3 },
  { name: 'Sweatshirts', slug: 'sweatshirts', description: 'Clean crewnecks in loopback terry.', image: `${P}/sweat-grey-front.svg`, sortOrder: 4 },
];

const collections = [
  { name: 'Premium', slug: 'premium', description: '240 GSM combed cotton, enzyme washed, built to last.', image: `${P}/tee-black-front.svg`, isFeatured: true, sortOrder: 1 },
  { name: 'Essentials', slug: 'essentials', description: 'The everyday uniform. Clean, minimal, endlessly wearable.', image: `${P}/tee-white-front.svg`, isFeatured: true, sortOrder: 2 },
  { name: 'Basics', slug: 'basics', description: 'Solid colours, honest prices, zero compromise on fabric.', image: `${P}/tee-grey-front.svg`, isFeatured: true, sortOrder: 3 },
  { name: 'Anime', slug: 'anime', description: 'Original anime-inspired artwork, drawn in-house.', image: `${P}/tee-charcoal-back.svg`, isFeatured: true, sortOrder: 4 },
  { name: 'Streetwear', slug: 'streetwear', description: 'Seasonal drops straight from the street.', image: `${P}/hoodie-black-front.svg`, isFeatured: false, sortOrder: 5 },
];

const COPY = {
  tee: {
    fabric: '100% combed ring-spun cotton, 240 GSM heavyweight single jersey. Bio-washed for a soft hand feel and pre-shrunk.',
    fit: 'Oversized fit with dropped shoulders and a boxy body. Model is 6\'0" and wears size L. Take your regular size for the intended oversized look, or size down for a relaxed fit.',
    care: 'Machine wash cold, inside out, with similar colours. Do not bleach. Dry in shade. Warm iron on reverse — do not iron directly on print.',
  },
  hoodie: {
    fabric: '80% cotton, 20% polyester brushed fleece, 380 GSM. Double-layered hood, ribbed cuffs and hem, kangaroo pocket.',
    fit: 'Oversized, boxy fit with dropped shoulders. Model is 6\'0" and wears size L. Take your regular size.',
    care: 'Machine wash cold, inside out. Do not tumble dry. Dry flat in shade. Do not iron on print.',
  },
  sweat: {
    fabric: '100% cotton loopback French terry, 320 GSM. Ribbed collar, cuffs and hem.',
    fit: 'Relaxed oversized fit with dropped shoulders. Model is 6\'0" and wears size L.',
    care: 'Machine wash cold with similar colours. Dry in shade. Warm iron on reverse.',
  },
};

// [name, type, category, collections[], price, salePrice, colours[], flags, description]
const catalogue = [
  ['Onyx Heavyweight Oversized Tee', 'tee', 'oversized-t-shirts', ['premium'], 1799, 1299, ['black', 'charcoal'], 'NBF', 'Our signature heavyweight tee. A dense 240 GSM jersey that holds its shape, with a small tonal JIVE mark at the chest.'],
  ['Bone Heavyweight Oversized Tee', 'tee', 'oversized-t-shirts', ['premium'], 1799, 1299, ['white', 'sand'], 'NF', 'The off-white counterpart to Onyx. Clean, structured and made to be worn every day.'],
  ['Slate Washed Oversized Tee', 'tee', 'oversized-t-shirts', ['premium', 'streetwear'], 1999, 1499, ['charcoal', 'grey'], 'B', 'Garment-dyed and enzyme washed for a lived-in, vintage tone that gets better with every wear.'],
  ['Everyday Oversized Tee', 'tee', 'oversized-t-shirts', ['essentials'], 1299, 899, ['black', 'white', 'grey'], 'BF', 'The tee you reach for without thinking. Minimal branding, perfect drape.'],
  ['Core Logo Oversized Tee', 'tee', 'oversized-t-shirts', ['essentials'], 1399, 999, ['black', 'white'], 'N', 'A small embroidered JIVE logo on the chest. Nothing more, nothing less.'],
  ['Pocket Oversized Tee', 'tee', 'oversized-t-shirts', ['essentials'], 1399, null, ['sand', 'charcoal'], '', 'A boxy tee finished with a neat chest pocket.'],
  ['Solid Basic Tee — Pack Staple', 'tee', 'oversized-t-shirts', ['basics'], 999, 699, ['black', 'white', 'grey', 'sand'], 'B', 'Solid colour, heavyweight feel, honest price. The foundation of every fit.'],
  ['Blank Canvas Oversized Tee', 'tee', 'oversized-t-shirts', ['basics'], 999, 749, ['charcoal', 'white'], '', 'No print, no logo. Just a great oversized tee.'],
  ['Ronin Spirit Anime Tee', 'tee', 'graphic-t-shirts', ['anime'], 1599, 1199, ['black', 'white'], 'NBF', 'Original ronin artwork screen-printed large across the back, with a small kanji-inspired mark on the front.'],
  ['Neo District Anime Tee', 'tee', 'graphic-t-shirts', ['anime', 'streetwear'], 1599, 1199, ['charcoal', 'black'], 'N', 'A neon-city back print drawn in-house. Puff-print details on the front.'],
  ['Oni Mask Anime Tee', 'tee', 'graphic-t-shirts', ['anime'], 1699, 1249, ['black'], 'B', 'A bold oni mask graphic in high-density print on the back.'],
  ['Static Noise Graphic Tee', 'tee', 'graphic-t-shirts', ['streetwear'], 1499, 1099, ['white', 'grey'], 'F', 'Distorted type graphic inspired by broken broadcast signals.'],
  ['Concrete Jungle Graphic Tee', 'tee', 'graphic-t-shirts', ['streetwear'], 1499, null, ['black', 'sand'], 'N', 'An editorial back print for the ones who grew up on the street.'],
  ['Midnight Oversized Hoodie', 'hoodie', 'oversized-hoodies', ['premium'], 3499, 2499, ['black', 'charcoal'], 'NBF', '380 GSM brushed fleece with a double-layered hood and embroidered JIVE logo.'],
  ['Fog Oversized Hoodie', 'hoodie', 'oversized-hoodies', ['essentials'], 2999, 2199, ['grey', 'sand'], 'B', 'A soft, boxy hoodie in washed neutral tones.'],
  ['Shadow Oversized Hoodie', 'hoodie', 'oversized-hoodies', ['streetwear'], 3299, 2399, ['black'], 'N', 'A heavyweight hoodie with a tonal back print.'],
  ['Basic Fleece Oversized Hoodie', 'hoodie', 'oversized-hoodies', ['basics'], 2499, 1799, ['charcoal', 'white'], 'F', 'An everyday fleece hoodie with no branding.'],
  ['Studio Crew Sweatshirt', 'sweat', 'sweatshirts', ['essentials'], 2299, 1699, ['grey', 'black'], 'NB', 'A clean loopback crewneck with dropped shoulders.'],
  ['Archive Washed Sweatshirt', 'sweat', 'sweatshirts', ['premium'], 2599, 1899, ['charcoal', 'sand'], 'F', 'Acid-washed French terry with a vintage, worn-in look.'],
  ['Monogram Crew Sweatshirt', 'sweat', 'sweatshirts', ['streetwear'], 2399, null, ['white', 'black'], '', 'A tonal JIVE monogram embroidered at the chest.'],
];

const SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function run() {
  await connectDB();

  if (reset) {
    await Promise.all([Category.deleteMany({}), Collection.deleteMany({}), Product.deleteMany({}), Coupon.deleteMany({}), Banner.deleteMany({}), Video.deleteMany({}), Setting.deleteMany({})]);
    console.log('Catalogue data cleared.');
  }

  // 1. Admin
  if (!env.adminEmail || !env.adminPassword) console.warn('ADMIN_EMAIL / ADMIN_PASSWORD not set — skipping admin creation.');
  else if (!(await Admin.exists({ email: env.adminEmail.toLowerCase() }))) {
    await Admin.create({ name: 'JIVE Admin', email: env.adminEmail, passwordHash: await hashPassword(env.adminPassword), role: 'superadmin' });
    console.log(`Admin created: ${env.adminEmail}`);
  }

  // 2. Categories & collections
  const catId = {};
  for (const c of categories) catId[c.slug] = (await Category.findOneAndUpdate({ slug: c.slug }, { $setOnInsert: c }, { upsert: true, new: true }))._id;
  const colId = {};
  for (const c of collections) colId[c.slug] = (await Collection.findOneAndUpdate({ slug: c.slug }, { $setOnInsert: c }, { upsert: true, new: true }))._id;

  // 3. Products
  let created = 0;
  for (const [name, type, category, cols, price, salePrice, colourKeys, flags, description] of catalogue) {
    const s = slug(name);
    if (await Product.exists({ slug: s })) continue;
    const colors = colourKeys.map((k) => COLORS[k]);
    await Product.create({
      name,
      slug: s,
      description,
      ...COPY[type],
      price,
      salePrice,
      images: colors.flatMap((c) => [
        { url: `${P}/${type}-${c.key}-front.svg`, alt: `${name} in ${c.name} — front` },
        { url: `${P}/${type}-${c.key}-back.svg`, alt: `${name} in ${c.name} — back` },
      ]),
      sizes: SIZES,
      colors: colors.map(({ name: n, hex }) => ({ name: n, hex })),
      variants: SIZES.flatMap((size, i) => colors.map((c) => ({ size, color: c.name, stock: size === '3XL' ? 6 : 12 + ((i * 7) % 15), sku: `JV-${s.slice(0, 12).toUpperCase()}-${c.key.toUpperCase().slice(0, 3)}-${size}` }))),
      category: catId[category],
      collections: cols.map((c) => colId[c]),
      isNewArrival: flags.includes('N'),
      isBestSeller: flags.includes('B'),
      isFeatured: flags.includes('F'),
    });
    created++;
  }
  console.log(`Products created: ${created}`);

  // 4. Coupons
  for (const c of [
    { code: 'JIVE10', description: '10% off your first order', type: 'percent', value: 10, minOrder: 999, maxDiscount: 500, perUserLimit: 1 },
    { code: 'STREET200', description: '₹200 off on orders above ₹1,999', type: 'flat', value: 200, minOrder: 1999 },
  ]) {
    await Coupon.updateOne({ code: c.code }, { $setOnInsert: c }, { upsert: true });
  }

  // 5. Banners
  if (!(await Banner.countDocuments())) {
    await Banner.create([
      { placement: 'hero', eyebrow: 'Drop 01 — Out now', title: 'Built heavy. Worn loose.', subtitle: 'Premium oversized streetwear, made in India.', image: `${P}/hero-1.svg`, mobileImage: `${P}/hero-1-mobile.svg`, ctaText: 'Shop new arrivals', link: '/collections/new-arrivals', sortOrder: 1 },
      { placement: 'hero', eyebrow: 'The Premium Collection', title: '240 GSM. No shortcuts.', subtitle: 'Heavyweight cotton that keeps its shape.', image: `${P}/hero-2.svg`, mobileImage: `${P}/hero-2-mobile.svg`, ctaText: 'Shop premium', link: '/collections/premium', sortOrder: 2 },
      { placement: 'video', eyebrow: 'JIVE Studio', title: 'Move different.', subtitle: 'Cut, sewn and finished for the street.', image: `${P}/video-banner.svg`, ctaText: 'Shop by video', link: '/shop-by-video', sortOrder: 1 },
      { placement: 'promo', eyebrow: 'Winter layer', title: 'The Oversized Hoodie', subtitle: '380 GSM brushed fleece. Double-layered hood.', image: `${P}/promo-hoodie.svg`, ctaText: 'Shop hoodies', link: '/collections/oversized-hoodies', sortOrder: 1 },
    ]);
  }

  // 6. Shop-by-video reels (upload real clips from Admin → Content → Videos)
  if (!(await Video.countDocuments())) {
    const picks = await Product.find({ isBestSeller: true }).limit(6);
    await Video.create(picks.map((p, i) => ({ title: p.name, poster: p.images[0]?.url || '', videoUrl: '', product: p._id, sortOrder: i })));
  }

  // 7. Settings
  const settings = await Setting.getSite();
  if (!settings.homepage.brandStory.body) {
    settings.homepage.brandStory = {
      title: 'Made to move with the street',
      body: 'JIVE started with one idea: streetwear should feel as good as it looks. Every piece is cut oversized, built from heavyweight cotton and finished by hand in small batches. No fast fashion. No shortcuts. Just clothes made to be lived in.',
      image: `${P}/story.svg`,
    };
    settings.homepage.instagram = ['tee-black-front', 'hoodie-charcoal-front', 'tee-white-back', 'sweat-grey-front', 'tee-sand-front', 'hoodie-black-back'].map((n) => `${P}/${n}.svg`);
    await settings.save();
  }

  console.log('Seed complete.');
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
