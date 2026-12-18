#!/usr/bin/env node
// Downloads open-licensed exercise media and writes the app's media table (WRK-32).
//
//   node supabase/seed/build-exercise-media.mjs [--offline]
//
// Input:   supabase/seed/data/exercise-media-match.json   app slug → Everkinetic id_num / wger exercise id
// Sources: Everkinetic (https://github.com/everkinetic/data, CC BY-SA 4.0) – two SVG line drawings per
//          exercise (relaxation = start, tension = end);
//          wger (https://wger.de, CC BY-SA 3.0 / 4.0, CC-BY 4.0, CC0, author per file) – photos and
//          drawings (400 px thumbnails), and videos that stay on wger.de (5–30 MB each).
//          AI-generated wger images are left out.
// Outputs: apps/mobile/public/exercise-media/ek/<id>-<0|1>.svg
//          apps/mobile/public/exercise-media/wger/<image id>.png
//          apps/mobile/src/features/workout/exerciseMediaData.ts
//
// Everkinetic drawings win over wger pictures; a wger video is added either way. Files already on
// disk are not downloaded again. --offline only rewrites the TS from the files and the API cache.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const publicDir = join(repoRoot, 'apps', 'mobile', 'public', 'exercise-media');
const cacheDir = join(here, 'data', '.media-cache'); // git-ignored API snapshots
const offline = process.argv.includes('--offline');

const EK_RAW = 'https://raw.githubusercontent.com/everkinetic/data/master/dist/svg';
const WGER_API = 'https://wger.de/api/v2';

const LICENSES = {
  1: ['CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/'],
  2: ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  3: ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  4: ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
};

const fail = (msg) => {
  console.error(`build-exercise-media: ${msg}`);
  process.exit(1);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOk(url, { optional = false } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    const res = await fetch(url, { headers: { 'User-Agent': 'exercise-media-import (open data)' } });
    if (res.ok) return res;
    if (optional && res.status === 404) return null;
    if (attempt >= 3) fail(`${res.status} ${url}`);
    await sleep(1000 * attempt);
  }
}

async function api(name, path) {
  const file = join(cacheDir, `${name}.json`);
  if (offline || existsSync(file)) {
    if (!existsSync(file)) fail(`--offline needs ${file}`);
    return JSON.parse(readFileSync(file, 'utf8'));
  }
  const json = await (await fetchOk(`${WGER_API}/${path}`)).json();
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(file, JSON.stringify(json));
  return json;
}

/** Downloads once; with `optional`, a 404 returns false instead of failing. */
async function download(url, file, optional = false) {
  if (existsSync(file)) return true;
  if (offline) return optional ? false : fail(`missing ${file}`);
  const res = await fetchOk(url, { optional });
  if (!res) return false;
  const buf = Buffer.from(await res.arrayBuffer());
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, buf);
  await sleep(150); // be gentle with the hosts
  return true;
}

/** wger picture, saved under the extension of its real type (thumbnails of JPEGs say .png). */
async function wgerImage(p) {
  for (const ext of ['jpg', 'png']) {
    if (existsSync(join(publicDir, 'wger', `${p.id}.${ext}`))) return `/exercise-media/wger/${p.id}.${ext}`;
  }
  if (offline) fail(`missing wger image ${p.id}`);
  const buf = Buffer.from(await (await fetchOk(p.thumbnails?.medium ?? p.image)).arrayBuffer());
  const ext = buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : buf.subarray(1, 4).toString() === 'PNG' ? 'png' : fail(`unknown image type ${p.id}`);
  mkdirSync(join(publicDir, 'wger'), { recursive: true });
  writeFileSync(join(publicDir, 'wger', `${p.id}.${ext}`), buf);
  await sleep(150);
  return `/exercise-media/wger/${p.id}.${ext}`;
}

/** Everkinetic frame: SVG when the repo has it, else PNG; null when the id has no drawings. */
async function everkineticFrame(id, part, i) {
  for (const ext of ['svg', 'png']) {
    const name = `${id}-${i}.${ext}`;
    if (await download(`${EK_RAW.replace('/svg', `/${ext}`)}/${id}-${part}.${ext}`, join(publicDir, 'ek', name), true)) {
      return `/exercise-media/ek/${name}`;
    }
  }
  return null;
}

const match = JSON.parse(readFileSync(join(here, 'data', 'exercise-media-match.json'), 'utf8'));
const lib = JSON.parse(readFileSync(join(here, 'data', 'exercise-library.json'), 'utf8'));
const enNames = JSON.parse(readFileSync(join(repoRoot, 'apps', 'mobile', 'src', 'i18n', 'en', 'workout.json'), 'utf8'))
  .catalog.exercise;
for (const slug of [...Object.keys(match.everkinetic), ...Object.keys(match.wger)]) {
  if (!enNames[slug]) fail(`unknown exercise ${slug}`);
}
if (lib.length < 700) fail('exercise-library.json looks incomplete');

const images = (await api('wger-images', 'exerciseimage/?limit=1000')).results.filter((r) => !r.is_ai_generated);
const videos = (await api('wger-videos', 'video/?limit=1000')).results;

const credits = [];
const creditIndex = new Map();
function credit(source, author, licenseId) {
  const [license, licenseUrl] = LICENSES[licenseId] ?? fail(`unknown licence ${licenseId}`);
  const key = `${source}|${author ?? ''}|${license}`;
  if (!creditIndex.has(key)) {
    creditIndex.set(key, credits.length);
    credits.push({ source, author: author || null, license, licenseUrl });
  }
  return creditIndex.get(key);
}

const rows = {};
let ekFiles = 0;
const missingEk = new Set();
let wgerFiles = 0;
for (const slug of Object.keys(enNames)) {
  const ek = match.everkinetic[slug];
  const wgerId = match.wger[slug];
  let frames = [];
  let frameCredit = null;

  if (ek) {
    const both = [await everkineticFrame(ek, 'relaxation', 0), await everkineticFrame(ek, 'tension', 1)];
    if (both.every(Boolean)) {
      frames = both;
      ekFiles += 2;
      frameCredit = credit('Everkinetic', 'Greg Priday', 2);
    } else {
      missingEk.add(ek);
    }
  }
  if (frames.length === 0 && wgerId !== undefined) {
    const pics = images
      .filter((r) => r.exercise === wgerId)
      .sort((a, b) => Number(b.is_main) - Number(a.is_main) || a.id - b.id)
      .slice(0, 2);
    for (const p of pics) {
      frames.push(await wgerImage(p));
      wgerFiles += 1;
    }
    if (pics.length) {
      const authors = [...new Set(pics.map((p) => p.license_author?.trim()).filter(Boolean))].join(', ');
      frameCredit = credit('wger', authors, pics[0].license);
    }
  }

  let video = null;
  if (wgerId !== undefined) {
    const v = videos
      .filter((r) => r.exercise === wgerId)
      .sort((a, b) => Number(b.is_main) - Number(a.is_main) || a.size - b.size)[0];
    if (v) video = [v.video, Math.max(1, Math.round(v.size / 1e6)), credit('wger', v.license_author?.trim(), v.license)];
  }

  if (frames.length || video) rows[slug] = [frames, frameCredit, video];
}

const ts = `// GENERATED by supabase/seed/build-exercise-media.mjs from supabase/seed/data/exercise-media-match.json –
// do not edit by hand. Everkinetic (CC BY-SA 4.0) and wger (CC BY-SA / CC-BY / CC0) media.
import type { MediaCredit } from './exerciseMedia';

/** [frames (1–2 paths), frame credit index | null, video [url, MB, credit index] | null] */
export type MediaRow = [frames: string[], credit: number | null, video: [url: string, mb: number, credit: number] | null];

export const MEDIA_CREDITS: readonly MediaCredit[] = ${JSON.stringify(credits, null, 2)};

export const MEDIA: Readonly<Record<string, MediaRow>> = {
${Object.entries(rows)
  .map(([slug, row]) => `  ${/^[a-z_][a-z0-9_]*$/.test(slug) ? slug : JSON.stringify(slug)}: ${JSON.stringify(row)},`)
  .join('\n')}
};
`;
writeFileSync(join(repoRoot, 'apps', 'mobile', 'src', 'features', 'workout', 'exerciseMediaData.ts'), ts);

const pictures = Object.values(rows).filter((r) => r[0].length).length;
const withVideo = Object.values(rows).filter((r) => r[2]).length;
if (missingEk.size) console.log(`build-exercise-media: Everkinetic has no drawings for ${[...missingEk].join(', ')}`);
console.log(`build-exercise-media: ${pictures} exercises with pictures (${ekFiles} Everkinetic + ${wgerFiles} wger files), ${withVideo} with video, ${credits.length} credits`);
