/**
 * One-off: some supplier products reuse an old handle for a new design (e.g. spider-man-oversized-t-shirt is the
 * Seishiro Nagi tee). This gives those products an address made from their name and keeps the old one in oldSlugs,
 * so /products/<old> redirects. Run: node src/scripts/renameMismatchedSlugs.js [--apply]  (without --apply: list only)
 */
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Product from '../models/Product.js';
import { slugify } from '../utils/http.js';
await connectDB();
const STOP = new Set('oversized oversize t shirt tshirt tee hoodie jacket streetwear trendy the of a 1 2 3 toggmuse kyoshi studios vest crop top modern acid off white black'.split(' '));
const words = (s) => slugify(s).split('-').filter((w) => w && !STOP.has(w));
const near = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4))));
const ps = await Product.find({ isWholesale: { $ne: true } }).select('slug name isActive').lean();
const out = []; const taken = new Set(ps.map((p) => p.slug));
for (const p of ps) {
  const sw = words(p.slug), nw = words(p.name);
  if (!nw.length) continue;
  if (sw.some((a) => nw.some((b) => near(a, b)))) continue;
  let n = slugify(p.name), k = 2;
  while (taken.has(n)) n = `${slugify(p.name)}-${k++}`;
  taken.add(n); out.push([p.slug, n]);
}
if (process.argv[2] === '--apply') {
  for (const [o, n] of out) { const r = await Product.updateOne({ slug: o }, { $set: { slug: n }, $addToSet: { oldSlugs: o } }); if (!r.modifiedCount) console.log('NOT CHANGED', o); }
}
console.log(JSON.stringify(Object.fromEntries(out), null, 2));
await mongoose.disconnect();
