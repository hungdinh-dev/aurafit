#!/usr/bin/env node
// Converts free-exercise-db (https://github.com/yuhonas/free-exercise-db, Unlicense / public
// domain) into the AuraFit exercise library (WRK-32).
//
//   node supabase/seed/import-free-exercise-db.mjs <path/to/exercises.json>
//
// Input:   dist/exercises.json of free-exercise-db (not committed)
//          supabase/seed/data/exercise-library-vi.json   (Vietnamese names, slug → name)
// Output:  supabase/seed/data/exercise-library.json       (source of truth, committed)
//
// Then run `node supabase/seed/build-seed.mjs` to regenerate the seed SQL and the TypeScript /
// i18n files that ship the library to the app.
//
// Mapping rules (muscles, equipment, movement pattern, rep ranges) live here so a re-import
// gives the same result. Exercises already in exercises_v1.csv are skipped (DUPLICATES).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadStepKg, muscles } from './data/catalog.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const src = process.argv[2];
if (!src) {
  console.error('usage: node supabase/seed/import-free-exercise-db.mjs <exercises.json>');
  process.exit(1);
}

/** free-exercise-db ids already covered by the 146 curated exercises (exercises_v1.csv). */
const DUPLICATES = new Set([
  'Band_Pull_Apart', 'Barbell_Bench_Press_-_Medium_Grip', 'Barbell_Curl', 'Barbell_Hip_Thrust',
  'Barbell_Incline_Bench_Press_-_Medium_Grip', 'Barbell_Shrug', 'Bench_Dips', 'Bent_Over_Barbell_Row',
  'Bodyweight_Squat', 'Cable_Crossover', 'Cable_Crunch', 'Cable_Wrist_Curl', 'Chin-Up', 'Concentration_Curls',
  'Dead_Bug', 'Decline_Barbell_Bench_Press', 'Decline_Push-Up', 'Dumbbell_Bench_Press', 'Dumbbell_Shrug',
  'Dumbbell_Step_Ups', 'EZ-Bar_Curl', 'Face_Pull', 'Farmers_Walk', 'Front_Dumbbell_Raise', 'Goblet_Squat',
  'Good_Morning', 'Hack_Squat', 'Hammer_Curls', 'Hanging_Leg_Raise', 'Incline_Dumbbell_Curl',
  'Incline_Dumbbell_Press', 'Incline_Push-Up', 'Inverted_Row', 'Kettlebell_Overhead_Triceps_Extension',
  'Leg_Extensions', 'Leg_Press', 'Lying_Leg_Curls', 'Machine_Preacher_Curls', 'Mountain_Climbers',
  'One-Arm_Dumbbell_Row', 'Plank', 'Preacher_Curl', 'Rack_Pulls', 'Reverse_Barbell_Curl', 'Reverse_Cable_Curl',
  'Romanian_Deadlift', 'Russian_Twist', 'Seated_Cable_Rows', 'Seated_Calf_Raise', 'Seated_Leg_Curl',
  'Single_Leg_Glute_Bridge', 'Smith_Machine_Bench_Press', 'Smith_Machine_Squat', 'Spider_Curl',
  'Standing_Calf_Raises', 'Straight-Arm_Pulldown', 'Upright_Barbell_Row', 'Zottman_Curl',
  // Same movement under another name.
  'Barbell_Deadlift', 'Pullups', 'Wide-Grip_Lat_Pulldown', 'Barbell_Shoulder_Press', 'Dumbbell_Shoulder_Press',
  'Seated_Dumbbell_Press', 'Arnold_Dumbbell_Press', 'Side_Lateral_Raise', 'Machine_Shoulder_Military_Press',
  'Dumbbell_Bicep_Curl', 'Close-Grip_Barbell_Bench_Press', 'Triceps_Pushdown', 'Triceps_Pushdown_-_Rope_Attachment',
  'Tricep_Dumbbell_Kickback', 'Cable_Rope_Overhead_Triceps_Extension', 'Seated_Palm-Up_Barbell_Wrist_Curl',
  'Standing_Palms-Up_Barbell_Behind_The_Back_Wrist_Curl', 'Barbell_Squat', 'Front_Barbell_Squat',
  'Incline_Cable_Flye', 'Close-Grip_Front_Lat_Pulldown', 'Hyperextensions_Back_Extensions',
  'Smith_Machine_Overhead_Shoulder_Press', 'Lateral_Raise_-_With_Bands', 'Cable_Hammer_Curls_-_Rope_Attachment',
  'Dip_Machine', 'Smith_Machine_Close-Grip_Bench_Press', 'Ab_Crunch_Machine', 'Pallof_Press', 'Pull_Through',
  'Freehand_Jump_Squat', 'Dumbbell_Rear_Lunge', 'Dips_-_Chest_Version', 'Smith_Single-Leg_Split_Squat',
  'Machine_Bench_Press',
]);

const groupOf = new Map(muscles.map(([code, group]) => [code, group]));

const has = (name, re) => re.test(name);

function mapMuscle(raw, name) {
  switch (raw) {
    case 'abdominals':
      return has(name, /oblique|twist|side bend|wood ?chop|windmill|side plank|russian|side jackknife/i) ? 'obliques' : 'abs';
    case 'shoulders':
      if (has(name, /rear|reverse fly|reverse flye|face pull|posterior|bent[- ]over.*(raise|lateral|fly)/i)) return 'rear_delts';
      if (has(name, /lateral|side raise|upright row|\by[- ]raise/i)) return 'side_delts';
      return 'front_delts';
    case 'middle back': return 'upper_back';
    case 'lower back': return 'lower_back';
    case 'quadriceps': return 'quads';
    case 'neck': return 'traps';
    case 'abductors': return 'glutes';
    default: return raw; // hamstrings, adductors, biceps, chest, calves, glutes, lats, triceps, traps, forearms
  }
}

function mapEquipment(raw, name) {
  switch (raw) {
    case 'body only':
      return has(name, /pull.?up|chin.?up|hanging|muscle.?up|\bon bar\b/i) ? 'pullup_bar' : 'bodyweight';
    case 'e-z curl bar': return 'barbell';
    case 'bands': return 'band';
    case 'kettlebells': return 'kettlebell';
    case 'medicine ball': return 'medicine_ball';
    case 'exercise ball': return 'stability_ball';
    case 'foam roll': return 'foam_roller';
    case 'machine': return has(name, /smith/i) ? 'smith_machine' : 'machine';
    case null:
    case undefined:
      return 'bodyweight';
    default: return raw; // barbell, dumbbell, cable, other
  }
}

const HOME = new Set(['bodyweight', 'dumbbell', 'band', 'kettlebell', 'pullup_bar', 'medicine_ball', 'stability_ball', 'foam_roller']);

function movementPattern(e, primary, category) {
  if (category !== 'strength') return null;
  const n = e.name;
  if (has(n, /carry|farmer|yoke|suitcase walk/i)) return 'carry';
  if (primary === 'abs' || primary === 'obliques') return 'core';
  if (has(n, /lunge|split squat|step.?up|step up/i)) return 'lunge';
  if (has(n, /squat|leg press/i) && ['quads', 'glutes', 'adductors'].includes(primary)) return 'squat';
  if (has(n, /deadlift|good ?morning|hip thrust|glute bridge|hip raise|hip lift|swing|pull.?through|back extension|hyperextension|stiff.?leg/i)) return 'hinge';
  if (e.mechanic !== 'compound') return null;
  if (primary === 'chest' && e.force === 'push') return 'push_h';
  if (['front_delts', 'side_delts'].includes(primary) && e.force === 'push' && has(n, /press|jerk|handstand|push.?up/i)) return 'push_v';
  if (['lats', 'upper_back'].includes(primary) && e.force === 'pull') {
    if (has(n, /pulldown|pull.?down|pull.?up|chin|muscle.?up/i)) return 'pull_v';
    if (has(n, /row/i)) return 'pull_h';
  }
  return null;
}

function slugOf(id) {
  return id.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

const curatedSlugs = new Set(
  readFileSync(join(repoRoot, 'docs', '04-database', 'seed', 'exercises_v1.csv'), 'utf8')
    .split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')[0]),
);

const viPath = join(here, 'data', 'exercise-library-vi.json');
const vi = existsSync(viPath) ? JSON.parse(readFileSync(viPath, 'utf8')) : {};

const raw = JSON.parse(readFileSync(src, 'utf8'));
const out = [];
const seen = new Set();
let skipped = 0;
for (const e of raw) {
  if (e.category === 'cardio') continue; // logged on the cardio screen, not as sets
  if (DUPLICATES.has(e.id)) { skipped += 1; continue; }
  let slug = slugOf(e.id);
  if (curatedSlugs.has(slug)) slug = `${slug}_alt`;
  if (seen.has(slug)) throw new Error(`duplicate slug ${slug}`);
  seen.add(slug);

  const name = e.name.trim();
  const category = e.category === 'stretching' ? 'mobility' : 'strength';
  const primary = mapMuscle(e.primaryMuscles[0], name);
  const secondary = [...new Set((e.secondaryMuscles ?? []).map((m) => mapMuscle(m, name)))].filter((m) => m !== primary);
  const mapped = mapEquipment(e.equipment, name);
  // Stretches tagged 'other' use a wall, chair or strap at most.
  const equipment = category === 'mobility' && mapped === 'other' ? 'bodyweight' : mapped;
  const mechanic = e.mechanic ?? (category === 'mobility' ? 'isolation' : 'compound');
  const timed = category === 'mobility' || (e.force === 'static' && !has(name, /curl|raise|press|row|squat|deadlift/i));
  const compound = mechanic === 'compound';
  let repMin;
  let repMax;
  if (category === 'mobility') [repMin, repMax] = [20, 45];
  else if (timed) [repMin, repMax] = [20, 60];
  else if (e.category === 'olympic weightlifting') [repMin, repMax] = [2, 5];
  else if (e.category === 'plyometrics') [repMin, repMax] = [5, 10];
  else if (e.category === 'strongman') [repMin, repMax] = [3, 8];
  else [repMin, repMax] = compound ? [6, 12] : [10, 20];
  if (!groupOf.has(primary)) throw new Error(`${e.id}: unmapped muscle ${primary}`);

  out.push({
    slug,
    sourceId: e.id,
    nameEn: name,
    nameVi: vi[slug] ?? null,
    category,
    sourceCategory: e.category,
    group: groupOf.get(primary),
    primary,
    secondary,
    equipment,
    mechanic,
    level: e.level === 'expert' ? 'advanced' : e.level,
    measure: timed ? 'time' : 'reps',
    homeFriendly: HOME.has(equipment),
    pattern: movementPattern(e, primary, category),
    repMin,
    repMax,
    loadStepKg: timed ? null : (loadStepKg[equipment] ?? null),
    restSec: category === 'mobility' ? 30 : compound ? 150 : 75,
    stepsEn: e.instructions ?? [],
  });
}

out.sort((a, b) => a.slug.localeCompare(b.slug));
writeFileSync(join(here, 'data', 'exercise-library.json'), `${JSON.stringify(out, null, 1)}\n`);
const missingVi = out.filter((x) => !x.nameVi).length;
console.log(`import-free-exercise-db: ${out.length} exercises (${skipped} duplicates skipped, ${missingVi} without Vietnamese name)`);
