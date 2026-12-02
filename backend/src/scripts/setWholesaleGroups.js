/**
 * Sets the wholesale sub-tab (Product.wholesaleGroup) on existing wholesale products from
 * scripts/data/wholesale-blanks.json, matched by slug. Touches nothing else (no photo uploads).
 *
 *   node src/scripts/setWholesaleGroups.js [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { assertEnv } from '../config/env.js';
import { connectDB } from '../config/db.js';
import Product from '../models/Product.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DRY = process.argv.includes('--dry-run');
assertEnv();
const data = JSON.parse(fs.readFileSync(path.join(here, 'data/wholesale-blanks.json'), 'utf8'));

await connectDB();
let matched = 0;
let changed = 0;
for (const p of data) {
  const doc = await Product.findOne({ slug: p.slug, isWholesale: true }).select('wholesaleGroup');
  if (!doc) {
    console.log(`missing: ${p.code} ${p.slug}`);
    continue;
  }
  matched++;
  if (doc.wholesaleGroup === p.subtab) continue;
  changed++;
  if (!DRY) await Product.updateOne({ _id: doc._id }, { $set: { wholesaleGroup: p.subtab } });
}
console.log(`${matched}/${data.length} found, ${changed} ${DRY ? 'would change' : 'updated'}`);
await mongoose.disconnect();
