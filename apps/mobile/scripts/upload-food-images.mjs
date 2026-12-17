#!/usr/bin/env node
/**
 * Uploads system pictures of library foods in bulk (NUT-23, canvas 92 "Ảnh món").
 *
 *   node scripts/upload-food-images.mjs <folder> [--dry-run]
 *
 * One file per food, named by the food id: `pho-bo.webp`, `uc-ga.jpg`. Viện Dinh dưỡng ids hold
 * ":", which Windows file names cannot, so write it as "__": `vdd__dish__HAN-123002.webp` is
 * `vdd:dish:HAN-123002`. WebP / JPEG / PNG up to 1 MB (the bucket limit); resize to about 800 px
 * on the long edge first (~60–90 KB).
 *
 * Each picture replaces the food's current one for every user; the replaced file is deleted.
 * Runs with the service role key, so keep it out of the app and the repository:
 *   SUPABASE_URL (or EXPO_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY in the environment.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

import { createClient } from '@supabase/supabase-js';

const BUCKET = 'food-images';
const MAX_BYTES = 1024 * 1024;
const TYPES = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const folder = args.find((a) => !a.startsWith('--'));
if (!folder) {
  console.error('Usage: node scripts/upload-food-images.mjs <folder> [--dry-run]');
  process.exit(1);
}

const url = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set SUPABASE_URL (or EXPO_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

/** `vdd__dish__HAN-123002.webp` → `vdd:dish:HAN-123002`. */
const foodIdOf = (file) => file.slice(0, -extname(file).length).replace(/__/g, ':');

const files = readdirSync(folder)
  .filter((f) => TYPES[extname(f).toLowerCase()])
  .sort();
if (!files.length) {
  console.error(`No .webp / .jpg / .png files in ${folder}`);
  process.exit(1);
}

const ids = files.map(foodIdOf);
const known = new Set();
for (let i = 0; i < ids.length; i += 200) {
  const { data, error } = await db.from('food_catalog').select('id').in('id', ids.slice(i, i + 200));
  if (error) throw error;
  for (const r of data) known.add(r.id);
}
const { data: current, error: currentError } = await db.from('food_images').select('food_id, path').in('food_id', ids);
if (currentError) throw currentError;
const previous = new Map(current.map((r) => [r.food_id, r.path]));

let done = 0;
let skipped = 0;
for (const file of files) {
  const id = foodIdOf(file);
  const full = join(folder, file);
  const size = statSync(full).size;
  if (!known.has(id)) {
    console.warn(`skip ${file}: no library food "${id}"`);
    skipped += 1;
    continue;
  }
  if (size > MAX_BYTES) {
    console.warn(`skip ${file}: ${(size / 1024).toFixed(0)} KB is over 1 MB, resize it first`);
    skipped += 1;
    continue;
  }
  const ext = extname(file).toLowerCase();
  const path = `${id.replace(/:/g, '_')}/${Date.now().toString(36)}${ext === '.jpeg' ? '.jpg' : ext}`;
  if (dryRun) {
    console.log(`would upload ${file} → ${id} (${(size / 1024).toFixed(0)} KB)`);
    done += 1;
    continue;
  }
  const up = await db.storage
    .from(BUCKET)
    .upload(path, readFileSync(full), { contentType: TYPES[ext], cacheControl: '31536000', upsert: false });
  if (up.error) {
    console.error(`fail ${file}: ${up.error.message}`);
    skipped += 1;
    continue;
  }
  const { error } = await db
    .from('food_images')
    .upsert({ food_id: id, path, updated_by: null, updated_at: new Date().toISOString() });
  if (error) {
    await db.storage.from(BUCKET).remove([path]);
    console.error(`fail ${file}: ${error.message}`);
    skipped += 1;
    continue;
  }
  const old = previous.get(id);
  if (old && old !== path) await db.storage.from(BUCKET).remove([old]);
  console.log(`ok   ${file} → ${id}`);
  done += 1;
}
console.log(`${dryRun ? 'Dry run: ' : ''}${done} uploaded, ${skipped} skipped.`);
