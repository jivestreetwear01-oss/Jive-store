/**
 * Imports the full catalogues of the brands JIVE resells (with their permission): Kyoshi Studios and Toggmuse.
 *
 *   node src/scripts/importResaleCatalog.js <folder with kyoshi-all.json + togg-all.json> [--dry-run] [--hide-old]
 *
 * The JSON files are each Shopify store's public /products.json plus collection membership
 * ({ products: [...], collections: { <handle>: { title, products: [handles] } } }).
 *
 * - Sets up the categories (garment types) and collections (anime series, pop culture, themes, brands) used by
 *   the header menu (Collection.menuGroup = main | theme shown; anime-series | pop-series | brand not in the menu).
 * - Creates/updates one product per source product (slug = source handle), photos uploaded from the brand's CDN
 *   to Cloudinary jive/products/<slug> (max 6 per product, overwriting by name, so re-running is safe).
 * - --hide-old: hides (isActive=false, nothing deleted) every non-wholesale product that is not from this import,
 *   and the old categories/collections left empty.
 */
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import { assertEnv, env } from '../config/env.js';
import { connectDB } from '../config/db.js';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import Collection from '../models/Collection.js';

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const HIDE_OLD = args.includes('--hide-old');
const COLLECTIONS_ONLY = args.includes('--collections-only'); // re-sort existing products into collections; no photo uploads, nothing else changed
const DIR = path.resolve(args.find((a) => !a.startsWith('--')) || '.');
// colours.json (optional, same folder): { <handle>: colour } read from the product text or its main photo
const COLOURS = fs.existsSync(path.join(DIR, 'colours.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'colours.json'), 'utf8')) : {};
const STOCK = 15; // per size and colour, same as the other streetwear pieces
const MAX_PHOTOS = 6;
const CARE = 'Machine wash cold, inside out, with similar colours. Do not bleach. Dry in shade. Warm iron on reverse — do not iron directly on print.';

const BRANDS = {
  kyoshi: { file: 'kyoshi-all.json', name: 'Kyoshi Studios', collection: 'kyoshi-studios' },
  togg: { file: 'togg-all.json', name: 'Toggmuse', collection: 'toggmuse' },
};

// Products already added by hand earlier get updated instead of duplicated.
const SLUG_OVERRIDE = {
  'heavenly-restricted-hoodie': 'heavenly-restriction-hoodie-off-white',
  'one-more-rep-oversized-t-shirt': 'one-more-rep-oversized-tee-white',
  // supplier handles that name a different design than the product (renamed 2026-12-24, see renameMismatchedSlugs.js)
  'ghost-streetwear-oversized-t-shirt': 'hero-streetwear-oversized-hoodie',
  'call-of-duty-oversized-t-shirt': 'thunder-oversized-hoodie',
  'cod-ghost-oversized-t-shirt': 'world-oversized-hoodie',
  'ghost-oversized-t-shirt': 'aura-oversized-hoodie',
  '911-porsche-oversized-t-shirt-1': 'one-piece-oversized-hoodie',
  'need-for-pordche-oversized-t-shirt': 'itachi-oversized-hoodie',
  '911-porsche-oversized-t-shirt': 'aizen-oversized-hoodie',
  'nezuko-oversized-t-shirt': 'dr-doom-oversized-t-shirt',
  'bmw-oversized-t-shirt': 'shunsui-kyoraku-oversized-hoodie',
  'inosuke-oversized-t-shirt': 'doom-iron-oversized-t-shirt',
  'zenitsu-oversize-t-shirt': 'doom-trendy-oversized-t-shirt',
  'spider-man-trendy-oversized-t-shirt': 'blue-lock-oversized-t-shirt',
  'kokushibo-oversize-t-shirt': 'doom-oversized-t-shirt',
  'spider-man-streetwear-oversized-t-shirt': 'meguru-bachira-oversized-t-shirt',
  'spider-gwen-streetwear-oversized-t-shirt': 'yoichi-isagi-oversized-t-shirt',
  'spider-gwen-oversized-t-shirt': 'shidou-ryusei-oversized-t-shirt',
  'webhead-spider-man-oversized-t-shirt': 'seishiro-nagi-trendy-oversized-t-shirt',
  'spider-man-oversized-t-shirt': 'seishiro-nagi-oversized-t-shirt',
  'obito-sesthetic-oversized-t-shirt': 'non-existent-oversized-t-shirt',
  'obito-oversized-t-shirt': 'offline-oversized-t-shirt',
  'sasuke-oversized-t-shirt': 'unsimulated-oversized-t-shirt',
  'naruto-oversized-t-shirt': 'identity-oversized-t-shirt',
  'toji-oversized-t-shirt': '111-oversized-t-shirt',
  'beige-oversized-t-shirt': 'ichigo-kurosaki-oversized-t-shirt',
  'blue-oversized-t-shirt': 'espada-oversized-t-shirt',
  'eren-yeager-mikasa-modern-oversized-t-shirt': 'zaraki-oversized-t-shirt',
  'blech-oversized-t-shirt': 'shunsui-modern-oversized-t-shirt',
  'almighty-eye-oversized-t-shirt': 'aizen-oversized-t-shirt',
  'toji-oversized-t-shirt-1': 'shunsui-kyoraku-trendy-oversized-t-shirt',
  'maki-oversized-t-shirt': 'besto-oversized-t-shirt',
  'muscles-oversized-t-shirt': 'beast-mode-oversized-t-shirt',
};

// Categories the store does not sell any more: their products are skipped (and hidden by --hide-old).
const SKIP_CATEGORIES = new Set(['jackets']); // removed 2026-12-24 at the owner's request

const CATEGORIES = [
  { slug: 'oversized-t-shirts', name: 'Oversized T-Shirts', sortOrder: 1 },
  { slug: 'oversized-hoodies', name: 'Hoodies', sortOrder: 2 },
  { slug: 'jackets', name: 'Jackets', sortOrder: 3 },
  { slug: 'jerseys', name: 'Jerseys', sortOrder: 4 },
  { slug: 'acid-wash-tees', name: 'Acid Wash Tees', sortOrder: 5 },
  { slug: 'crop-tops', name: 'Crop Tops', sortOrder: 6 },
  { slug: 'vests', name: 'Vests', sortOrder: 7 },
];

function categoryFor(p, brand, membership) {
  const t = `${p.title} ${p.product_type}`.toLowerCase();
  const inCol = (h) => (membership[h]?.products || []).includes(p.handle);
  if (/jacket|bomber/.test(t)) return 'jackets';
  if (/hoodie/.test(t)) return 'oversized-hoodies';
  if (/jersey/.test(t)) return 'jerseys';
  if (/crop/.test(t) || inCol('crop-top')) return 'crop-tops';
  if (/\bvest\b|tank/.test(t) || inCol('vest')) return 'vests';
  if (/acid/.test(t) || inCol('acid-dorp') || inCol('acid-wash-tees')) return 'acid-wash-tees';
  return 'oversized-t-shirts';
}

// Source collections that put a product in the wrong series (checked against the product photos).
const NOT_IN = {
  'guts-dragon-slayer-tee': ['hunter-x-hunter'], // Berserk design
  'dragon-oversized-t-shirt': ['hunter-x-hunter'], // plain dragon graphic, not anime
};

// Merged collections: [slug, name, menuGroup, source collection handles, title keywords]
const COLLECTIONS = [
  ['anime', 'Anime', 'main', [], null], // every anime product (the series below feed it)
  ['pop-culture', 'Pop Culture', 'main', [], null], // every pop-culture product
  ['naruto', 'Naruto', 'anime-series', [], /madara|itachi|naruto|sasuke|kakashi|8 gates|uchiha|akatsuki/],
  ['one-piece', 'One Piece', 'anime-series', ['one-piece-zone'], /zoro|luffy|one piece|doflamingo|pirate hunter|ashura|king of hell|ace\b|shanks|captain bomber/],
  ['jujutsu-kaisen', 'Jujutsu Kaisen', 'anime-series', ['jjk-zone'], /domain expansion|zenin|heavenly restri|blood manipulation|gojo|sukuna|toji|jjk|jujutsu/],
  ['demon-slayer', 'Demon Slayer', 'anime-series', ['demon-slayer-zone'], /kokushibo|akaza|tanjiro|zenitsu|rengoku|demon slayer/],
  ['bleach', 'Bleach', 'anime-series', ['bleach-thousand-year-blood-war'], /aizen|shunsui|ichigo|bleach|kenpachi/],
  ['berserk', 'Berserk', 'anime-series', [], /guts|berserk|griffith/],
  ['black-clover', 'Black Clover', 'anime-series', ['balck-clover'], /asta|black clover/],
  ['hunter-x-hunter', 'Hunter x Hunter', 'anime-series', ['hunter-x-hunter-inspired'], /phantom troupe|chain jail|killua|gon\b|hisoka/],
  ['blue-lock', 'Blue Lock', 'anime-series', ['blue-lock'], /blue lock|isagi|bachira|nagi\b|shidou/],
  ['vinland-saga', 'Vinland Saga', 'anime-series', ['vinland-saga'], /vinland|thorfinn/],
  ['attack-on-titan', 'Attack on Titan', 'anime-series', [], /attack on titan|eren|levi\b|mikasa/],
  ['dragon-ball', 'Dragon Ball', 'anime-series', [], /goku|vegeta|dragon ball|beast mode/],
  ['anime-drops', 'More Anime', 'anime-series', ['anime-essentials', 'anime-must-have', 'anime-drop-zone'], /roy mustang|dungeon hunter|flame flame|requiem|gate of death|death gate/],
  ['ufc-boxing', 'UFC & Boxing', 'pop-series', ['ufc'], /ufc|khabib|nurmagomedov|mcgregor|tyson/],
  ['the-boys', 'The Boys', 'pop-series', ['the-boys'], /homelander|butcher|soldier boy|the boy/],
  ['game-of-thrones', 'Game of Thrones', 'pop-series', ['game-of-thrones'], /targaryen|jon snow|the north|thrones/],
  ['doom', 'Doom', 'pop-series', ['doom'], /\bdoom\b/],
  ['taylor-swift', 'Taylor Swift', 'pop-series', ['taylor-swift'], /taylor|swift/],
  ['michael-jackson', 'Michael Jackson', 'pop-series', ['michael-jackson'], /michael jackson|\bmj\b/],
  ['ye', 'Ye', 'pop-series', ['ye'], /\bye\b|kanye/],
  ['the-real-goat', 'The Real GOAT', 'pop-series', ['the-real-goat'], null],
  ['the-weeknd', 'The Weeknd', 'pop-series', [], /weeknd|starboy|star girl/],
  ['diljit-dosanjh', 'Diljit Dosanjh', 'pop-series', [], /diljit|punjabi aa gaye|^goat oversized/],
  ['linkin-park', 'Linkin Park', 'pop-series', [], /linkin park/],
  ['gym-power-mode', 'Gym & Power Mode', 'theme', ['power-mode'], /one more rep|gym|no excuses/],
  ['travel-adventure', 'Travel & Ride', 'theme', ['travel-adventure'], null],
  ['gen-z', 'Gen Z', 'theme', ['gen-z'], null],
  ['aura', 'Aura', 'theme', ['aura'], null],
  ['street-legacy', 'Street Legacy', 'theme', ['street-legacy'], null],
  ['weekend-zone', 'Weekend Zone', 'theme', ['weekend-zone'], null],
  ['all-but-us', 'All But Us', 'theme', ['all-but-us'], null],
  ['summer', 'Summer', 'theme', ['mens-summer', 'womens-summer'], null],
  ['kyoshi-studios', 'Kyoshi Studios', 'brand', [], null],
  ['toggmuse', 'Toggmuse', 'brand', [], null],
];

const COLOR_HEX = {
  black: '#0b0b0b', white: '#f5f5f3', 'off white': '#e7e2d8', beige: '#d9c7a7', cream: '#efe6d2', grey: '#8a8a8a', gray: '#8a8a8a',
  'dark grey': '#4a4a4a', charcoal: '#36454f', navy: '#1f2a44', blue: '#2b5cab', red: '#b3202a', maroon: '#6b1d24', green: '#3d6b3a',
  olive: '#6b6b3a', brown: '#6b4a2b', lavender: '#b9a6d6', pink: '#e8a1b5', yellow: '#e8c84a', orange: '#e0782a', purple: '#5b3a8a',
};
const COLOR_WORDS = Object.keys(COLOR_HEX).sort((a, b) => b.length - a.length);
const hexFor = (name) => {
  const n = String(name).toLowerCase();
  return COLOR_HEX[n] || COLOR_HEX[COLOR_WORDS.find((w) => n.includes(w))] || '#9a9a9a';
};
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s(\-/&])([a-z])/g, (_m, a, b) => a + b.toUpperCase());

function cleanTitle(raw) {
  let t = raw.replace(/\s+/g, ' ').replace(/[\s,]+$/, '').trim().replace(/^HEVEANLY/i, 'HEAVENLY');
  const letters = t.replace(/[^A-Za-z]/g, '');
  const upper = letters.replace(/[^A-Z]/g, '').length;
  if (letters && (upper / letters.length > 0.8 || upper / letters.length < 0.2)) t = titleCase(t);
  t = t.replace(/(^|\s)([a-z])([a-z]*)/g, (_m, a, b, c) => a + b.toUpperCase() + c); // stray lowercase words
  return t
    .replace(/\bT-shirt\b/g, 'T-Shirt').replace(/\bOversize\b/g, 'Oversized').replace(/\bUfc\b/g, 'UFC').replace(/\bJjk\b/g, 'JJK')
    .replace(/\bDr\b/g, 'Dr').replace(/\bCc\b/g, 'cc').slice(0, 160);
}

function colourFromTitle(title) {
  const t = title.toLowerCase();
  const hit = COLOR_WORDS.find((w) => new RegExp(`\\b${w}\\b`).test(t));
  return hit ? titleCase(hit) : null;
}

const stripHtml = (h) => String(h || '')
  .replace(/<\/(p|div|li|h\d|br)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
  .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, '’')
  .replace(/&[a-z]+;/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();

const sizeOf = (v) => {
  const s = String(v).trim().toUpperCase();
  if (s === '2XL') return 'XXL';
  return ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL'].includes(s) ? s : null;
};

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

async function upload(src, slug, i) {
  if (DRY) return { url: src, publicId: '' };
  for (let attempt = 0; ; attempt += 1) {
    try {
      const r = await cloudinary.uploader.upload(src, { folder: `jive/products/${slug}`, public_id: String(i + 1), overwrite: true, resource_type: 'image', format: 'jpg' });
      return { url: r.secure_url, publicId: r.public_id };
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
  }
}

function buildProduct(p, brandKey, membership, ids) {
  const brand = BRANDS[brandKey];
  const slug = SLUG_OVERRIDE[p.handle] || p.handle.toLowerCase();
  const name = cleanTitle(p.title);
  const sizeOpt = p.options.find((o) => /size/i.test(o.name));
  const colorOpt = p.options.find((o) => /colou?r/i.test(o.name));
  const sizeIdx = sizeOpt ? p.options.indexOf(sizeOpt) + 1 : 0;
  const colorIdx = colorOpt ? p.options.indexOf(colorOpt) + 1 : 0;
  const fixedColour = colourFromTitle(p.title) || COLOURS[p.handle] || 'As Shown';

  const variants = [];
  const seen = new Set();
  for (const v of p.variants) {
    const size = sizeIdx ? sizeOf(v[`option${sizeIdx}`]) : null;
    if (!size) continue;
    const color = colorIdx ? titleCase(String(v[`option${colorIdx}`])) : fixedColour;
    const key = `${size}|${color}`;
    if (seen.has(key)) continue;
    seen.add(key);
    variants.push({ size, color, stock: v.available ? STOCK : 0, sku: `${brandKey.toUpperCase()}-${slug}-${size}-${color}`.toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 60) });
  }
  const sizes = [...new Set(variants.map((v) => v.size))].sort((a, b) => ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL'].indexOf(a) - ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL'].indexOf(b));
  const colors = [...new Set(variants.map((v) => v.color))].map((c) => ({ name: c, hex: hexFor(c) }));

  const prices = p.variants.map((v) => Number(v.price)).filter((x) => x > 0);
  const compares = p.variants.map((v) => Number(v.compare_at_price || 0)).filter((x) => x > 0);
  const sale = Math.min(...prices);
  const mrp = compares.length ? Math.max(...compares) : 0;
  const price = mrp > sale ? mrp : sale;
  const salePrice = mrp > sale ? sale : null;

  // photo → colour (only when the product has a colour option and the photo is tied to that colour's variants)
  const variantColour = new Map(p.variants.map((v) => [v.id, colorIdx ? titleCase(String(v[`option${colorIdx}`])) : '']));
  const photos = p.images.slice(0, MAX_PHOTOS).map((im) => ({
    src: im.src.split('?')[0],
    color: colorIdx && im.variant_ids?.length ? variantColour.get(im.variant_ids[0]) || '' : '',
  }));

  // collections
  const t = `${p.title}\n${name}`.toLowerCase().replace(/\s+/g, ' ').replace(/heveanly/g, 'heavenly');
  const cols = new Set([brand.collection]);
  for (const [cslug, , , sources, re] of COLLECTIONS) {
    if (sources.some((h) => (membership[h]?.products || []).includes(p.handle))) cols.add(cslug);
    if (re && re.test(t)) cols.add(cslug);
  }
  for (const c of NOT_IN[slug] || []) cols.delete(c);
  const anime = COLLECTIONS.filter((c) => c[2] === 'anime-series' && c[0] !== 'anime-drops').map((c) => c[0]);
  if ((membership['anime-essentials']?.products || []).includes(p.handle) && [...cols].some((c) => anime.includes(c))) cols.delete('anime-drops');
  // Kyoshi Studios is an anime label (every product is tagged "anime"): anything not matched to a series goes to More Anime
  if (brandKey === 'kyoshi' && ![...cols].some((c) => COLLECTIONS.find((x) => x[0] === c)?.[2] === 'anime-series')) cols.add('anime-drops');
  // parent collections shown in the menu
  const groupOf = Object.fromEntries(COLLECTIONS.map((c) => [c[0], c[2]]));
  if ([...cols].some((c) => groupOf[c] === 'anime-series')) cols.add('anime');
  if ([...cols].some((c) => groupOf[c] === 'pop-series')) cols.add('pop-culture');

  const newDrop = brandKey === 'kyoshi'
    ? (membership['new-arrivals']?.products || []).includes(p.handle)
    : p.created_at >= '2026-11-01';

  const desc = stripHtml(p.body_html);
  return {
    slug,
    name,
    description: `${desc}${desc ? '\n\n' : ''}By ${brand.name}.`.slice(0, 5000),
    care: CARE,
    price,
    salePrice,
    photos,
    sizes,
    colors,
    variants,
    category: ids.categories[categoryFor(p, brandKey, membership)],
    collections: [...cols].map((c) => ids.collections[c]).filter(Boolean),
    isNewArrival: newDrop,
    isActive: variants.some((v) => v.stock > 0),
    isWholesale: false,
  };
}

async function main() {
  assertEnv();
  if (!DRY) {
    if (!env.cloudinary.cloudName || !env.cloudinary.apiKey || !env.cloudinary.apiSecret) throw new Error('Cloudinary keys missing');
    cloudinary.config({ cloud_name: env.cloudinary.cloudName, api_key: env.cloudinary.apiKey, api_secret: env.cloudinary.apiSecret, secure: true });
  }
  await connectDB();
  console.log(`Database: ${mongoose.connection.host}/${mongoose.connection.name}${DRY ? ' (dry run)' : ''}`);

  // categories + collections
  const ids = { categories: {}, collections: {} };
  for (const c of CATEGORIES) {
    const doc = DRY ? (await Category.findOne({ slug: c.slug })) || { _id: `new:${c.slug}` }
      : await Category.findOneAndUpdate({ slug: c.slug }, { $set: { name: c.name, sortOrder: c.sortOrder, isActive: !SKIP_CATEGORIES.has(c.slug) } }, { upsert: true, new: true });
    ids.categories[c.slug] = doc._id;
  }
  for (const [i, [slug, name, menuGroup]] of COLLECTIONS.entries()) {
    const doc = DRY ? (await Collection.findOne({ slug })) || { _id: `new:${slug}` }
      : await Collection.findOneAndUpdate({ slug }, { $set: { name, menuGroup, sortOrder: i + 1, isActive: true } }, { upsert: true, new: true });
    ids.collections[slug] = doc._id;
  }

  const built = [];
  for (const key of Object.keys(BRANDS)) {
    const data = JSON.parse(fs.readFileSync(path.join(DIR, BRANDS[key].file), 'utf8'));
    for (const p of data.products) {
      if (SKIP_CATEGORIES.has(categoryFor(p, key, data.collections))) continue;
      const b = buildProduct(p, key, data.collections, ids);
      if (built.some((x) => x.slug === b.slug)) b.slug = `${b.slug}-${BRANDS[key].collection}`; // same handle on both sites
      built.push(b);
    }
  }
  const dupes = built.map((b) => b.slug).filter((s, i, a) => a.indexOf(s) !== i);
  if (dupes.length) throw new Error(`Duplicate slugs: ${dupes.join(', ')}`);

  if (COLLECTIONS_ONLY) {
    let changed = 0;
    for (const b of built) {
      if (DRY) continue;
      const r = await Product.updateOne({ slug: b.slug }, { $set: { collections: b.collections } });
      changed += r.modifiedCount;
    }
    const anime = await Product.countDocuments({ isActive: true, collections: ids.collections.anime });
    const pop = await Product.countDocuments({ isActive: true, collections: ids.collections['pop-culture'] });
    console.log(`collections re-sorted: ${changed} products changed; Anime ${anime}, Pop Culture ${pop}`);
    await mongoose.disconnect();
    return;
  }

  let done = 0;
  await pool(built, 3, async (b) => {
    const images = await Promise.all(b.photos.map(async (ph, i) => ({ ...(await upload(ph.src, b.slug, i)), alt: b.name, color: ph.color })));
    const { photos, ...doc } = b;
    doc.images = images;
    if (!DRY) {
      const existing = await Product.findOne({ slug: b.slug });
      if (existing) {
        existing.set(doc);
        await existing.save();
      } else {
        await Product.create(doc);
      }
    }
    done += 1;
    if (done % 20 === 0 || DRY) console.log(`${DRY ? '[dry] ' : ''}${done}/${built.length} ${b.slug} | ${b.name} | ₹${b.salePrice ?? b.price}${b.salePrice ? ` (₹${b.price})` : ''} | ${b.sizes.join('/')} | ${b.colors.map((c) => c.name).join('/')} | ${images.length} photos | ${b.collections.length} cols`);
  });

  if (HIDE_OLD) {
    const keep = built.map((b) => b.slug);
    const filter = { isWholesale: { $ne: true }, slug: { $nin: keep }, isActive: true };
    const n = await Product.countDocuments(filter);
    if (!DRY) await Product.updateMany(filter, { $set: { isActive: false } });
    console.log(`${DRY ? '[dry] would hide' : 'Hid'} ${n} old products`);
    // old categories/collections with nothing left to show
    const wanted = { cat: new Set([...CATEGORIES.map((c) => c.slug), 'wholesale-blanks']), col: new Set(COLLECTIONS.map((c) => c[0])) };
    const oldCats = await Category.find({ slug: { $nin: [...wanted.cat] }, isActive: true });
    const oldCols = await Collection.find({ slug: { $nin: [...wanted.col] }, isActive: true });
    if (!DRY) {
      await Category.updateMany({ _id: { $in: oldCats.map((c) => c._id) } }, { $set: { isActive: false } });
      await Collection.updateMany({ _id: { $in: oldCols.map((c) => c._id) } }, { $set: { isActive: false } });
    }
    console.log(`${DRY ? '[dry] would hide' : 'Hid'} categories: ${oldCats.map((c) => c.slug).join(', ') || '-'}; collections: ${oldCols.map((c) => c.slug).join(', ') || '-'}`);
  }

  const counts = {};
  for (const b of built) counts[b.category] = (counts[b.category] || 0) + 1;
  console.log(`\n${built.length} products${DRY ? ' (dry run — nothing written)' : ''}; ${built.filter((b) => b.isNewArrival).length} new arrivals; ${built.filter((b) => !b.isActive).length} sold out (hidden)`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
