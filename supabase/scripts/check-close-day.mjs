#!/usr/bin/env node
// Checks the pure part of close-day (rows → day facts → payloads) on made-up rows, without a
// database: late dinner, a day without food, a forgotten workout, a moved training day, days closed
// before 2026-12-30, and that a second run changes nothing. Also which target and days weekly-review
// learns from, and what a day mark does there. The SQL side of the payloads is checked by pglite-check.
//
// Usage: node supabase/scripts/check-close-day.mjs
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const bundle = await build({
  stdin: {
    resolveDir: root,
    loader: 'ts',
    contents: `
      export * from './supabase/functions/close-day/build.ts';
      export * from './supabase/functions/close-day/coach-adapter.ts';
      export * from './supabase/functions/close-day/stored.ts';
      export * from './supabase/functions/close-day/sessions.ts';
      export * from './supabase/functions/close-day/records.ts';
      export * from './supabase/functions/close-day/notify.ts';
      export * from './supabase/functions/close-day/duo.ts';
      export * from './supabase/functions/weekly-review/adaptive.ts';
      export { dayWeightKg } from './supabase/functions/_shared/samples.ts';
      export { addDays, isoWeekday } from './supabase/functions/_shared/time.ts';
      export { computeDailyScore } from './packages/core/src/coach/dailyScore.ts';
      export { levelForXp } from './packages/core/src/coach/xp.ts';
      export { waterTargetMl } from './packages/core/src/health/water.ts';
      export { recommendedSleepRange } from './packages/core/src/health/sleep.ts';
      export { weightTrend } from './packages/core/src/health/weightTrend.ts';
    `,
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  alias: { '@aurafit/core': join(root, 'packages/core/src/index.ts'), '@aurafit/db': join(root, 'packages/db/src/index.ts') },
});
const fn = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const { addDays } = fn;

let failures = 0;
function check(name, run) {
  try {
    run();
    console.log(`  ok   ${name}`);
  } catch (e) {
    failures += 1;
    console.log(`  FAIL ${name}: ${e.message.split('\n').slice(0, 12).join('\n       ')}`);
  }
}

// ---------------------------------------------------------------------------
// A made-up user, one array per table (one user, so no user_id).
// ---------------------------------------------------------------------------
const TZ = 'Asia/Ho_Chi_Minh'; // UTC+7, no daylight saving
const MON = '2026-11-02';
const d = (i) => addDays(MON, i);
/** Instant of a local clock time. */
const at = (date, time) => new Date(`${date}T${time}:00+07:00`).toISOString();
let seq = 0;
const id = (p) => `${p}-${String(++seq).padStart(4, '0')}`;

function newUser() {
  return {
    coach_settings: { strictness: 'standard', free_days_per_week: 1 },
    profiles: { sex: 'male', birth_date: '1995-05-05', height_cm: 172 },
    coach_state: {
      xp: 0, level: 1, streak: 0, best_streak: 0, shields: 1, shield_fragments: 0, aura_score: 0, aura_tier: 'gray',
      mood: 'neutral', last_closed_date: null, last_streak_lost_date: null, last_monthly_gift: '2026-11', boss_wins: 0,
    },
    nutrition_targets: [{
      effective_from: d(-10), created_at: at(d(-10), '09:00'), kcal: 2000, protein_g: 120, sugar_g: 50, explanation: { floorKcal: 1700 },
    }],
    meal_entries: [], health_samples: [], daily_summaries: [], daily_scores: [], free_days: [], rest_periods: [], quests: [],
    boss_battles: [], user_badges: [], task_definitions: [], task_logs: [], programs: null, planned_sessions: [],
    training_day_overrides: [], recurring_activities: [], workout_sessions: [], personal_records: [], survey_responses: null,
    // Not part of the window: what sets and shields are left.
    sets: [], ledger: [], stat_snapshots: [],
  };
}

const meal = (u, date, slot, kcal, protein_g, sugar_g = 10) => u.meal_entries.push({
  id: id('meal'), local_date: date, meal_slot: slot,
  meal_items: [{ kcal, protein_g, carb_g: 80.4, fat_g: 20.3, sugar_g }],
});
const sample = (u, type, local_date, value, start_at, more = {}) => u.health_samples.push({
  type, value, start_at, end_at: null, local_date, source: 'manual', metadata: {}, created_at: start_at, ...more,
});
const water = (u, date, ml, time = '12:00') => sample(u, 'water', date, ml, at(date, time));
const weigh = (u, date, kg, time = '07:00') => sample(u, 'weight', date, kg, at(date, time));
const sleep = (u, date, minutes = 460, wake = '06:30', more = {}) => sample(
  u, 'sleep_session', date, minutes, new Date(Date.parse(at(date, wake)) - minutes * 60_000).toISOString(),
  { end_at: at(date, wake), created_at: at(date, wake), metadata: { quality: 4 }, ...more },
);
/** Everything logged and on target. */
function goodDay(u, date) {
  meal(u, date, 'lunch', 1000, 65);
  meal(u, date, 'dinner', 1000, 65);
  water(u, date, 3000);
  sleep(u, date);
  weigh(u, date, 70);
}

/** What load.ts returns. Through JSON, with the keys of every object in another order (like jsonb). */
const reorder = (v) => {
  if (Array.isArray(v)) return v.map(reorder);
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reorder(x)]));
};
function windowOf(u, to, back = 7) {
  const { sets, ledger, stat_snapshots, ...tables } = u;
  return reorder(JSON.parse(JSON.stringify({ user_id: 'u1', timezone: TZ, from: addDays(to, -back), to, ...tables })));
}

// ---------------------------------------------------------------------------
// The two RPCs, in short (the real ones are in the migrations).
// ---------------------------------------------------------------------------
const put = (rows, key, row) => {
  const i = rows.findIndex((r) => r[key] === row[key]);
  if (i < 0) rows.push(row);
  else rows[i] = { ...rows[i], ...row };
};
function store(u, p, date) {
  if (p.summary) {
    // Postgres returns a time with seconds.
    put(u.daily_summaries, 'local_date', { ...p.summary, wake_time: p.summary.wake_time && `${p.summary.wake_time}:00`, local_date: date });
  }
  if (p.score) put(u.daily_scores, 'local_date', { ...p.score, local_date: date });
  if (p.stats) {
    u.stat_snapshots = u.stat_snapshots.filter((s) => s.local_date !== date).concat(p.stats.map((s) => ({ ...s, local_date: date })));
  }
  for (const q of u.quests) if (q.local_date === date && p.quests_completed.includes(q.code)) q.completed_at ??= at(addDays(date, 1), '03:10');
}
function applyState(u, p, bosses) {
  for (const b of bosses) put(u.boss_battles, 'week_start', { ...b, won_at: b.won_on && at(b.won_on, '03:10') });
  Object.assign(u.coach_state, p.state, { xp: Math.max(u.coach_state.xp, p.state.xp), level: Math.max(u.coach_state.level, p.state.level) });
  u.ledger.push(...p.ledger);
  u.user_badges.push(...p.badges.map((badge_code) => ({ badge_code })));
}
function applyRecompute(u, p) {
  if (Object.entries(p.base).some(([k, v]) => u.coach_state[k] !== v)) return false;
  for (const day of p.days) {
    assert.ok(u.daily_scores.some((s) => s.local_date === day.local_date), `${day.local_date} is not closed`);
    store(u, day, day.local_date);
  }
  applyState(u, p, p.bosses);
  return true;
}
function applyClose(u, p) {
  assert.ok(!u.daily_scores.some((s) => s.local_date === p.local_date), `${p.local_date} is closed twice`);
  store(u, p, p.local_date);
  applyState(u, p, p.boss ? [p.boss] : []);
  u.coach_state.last_closed_date = p.local_date;
  u.quests.push(...p.quests_next.map((q) => ({ ...q, completed_at: null })));
}

/** One night, in the order of index.ts. */
function night(u, date, { back = 7, close = true, now = at(addDays(date, 1), '03:05') } = {}) {
  let rows = windowOf(u, date, back);
  const sessions = fn.planSessionEnds(rows, new Date(now));
  rows = fn.withSessionEnds(rows, sessions);
  for (const s of sessions) {
    Object.assign(u.workout_sessions.find((w) => w.id === s.id), { status: s.status, ended_at: s.ended_at });
    if (s.rotation && u.programs.next_rotation_index === s.rotation.from) u.programs.next_rotation_index = s.rotation.to;
  }
  const done = new Set(u.workout_sessions.filter((w) => w.status === 'completed').map((w) => w.id));
  const wanted = fn.exercisesToRebuild(rows);
  const next = fn.recordRows(u.sets.filter((s) => done.has(s.session_id) && wanted.includes(s.exercise_id)));
  const exercises = fn.outdatedExercises(wanted, u.personal_records, next);
  const records = { exercises, records: next.filter((r) => exercises.includes(r.exercise_id)) };
  rows = fn.withRecords(rows, records);
  u.personal_records = u.personal_records.filter((r) => r.kind === 'progression_level' || !exercises.includes(r.exercise_id)).concat(records.records);

  const start = fn.buildCoachState(rows);
  const redone = fn.recomputeWindow(rows, start.state, new Date(now));
  if (redone.payload) assert.equal(applyRecompute(u, redone.payload), true);
  if (!close) return { sessions, records, redone, closed: null };
  const closed = fn.closeLoadedDay(rows, { state: redone.state, ledger: start.ledger });
  applyClose(u, closed.payload);
  const news = fn.notificationsForRun({
    date, closed: closed.events, recomputed: redone, tierBefore: start.state.auraTier, tierAfter: closed.state.auraTier,
  });
  return { sessions, records, redone, closed, news };
}
const scoreOf = (u, date) => u.daily_scores.find((s) => s.local_date === date);
const summaryOf = (u, date) => u.daily_summaries.find((s) => s.local_date === date);
/** Running the same night again must not find anything to write. */
function assertSettled(u, date, back = 7) {
  const r = night(u, date, { close: false, back });
  assert.equal(r.redone.payload, null);
  assert.deepEqual([r.sessions, r.records.exercises], [[], []]);
}
const keys = (news) => news.map((n) => n.dedupeKey).sort();

// ---------------------------------------------------------------------------
console.log('Targets equal to the app\'s:');
check('sleep target follows the age; unknown birth date = adult', () => {
  const u = newUser();
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).facts.sleepTargetMin, fn.recommendedSleepRange(31).minMin);
  u.profiles.birth_date = '2010-06-01';
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).facts.sleepTargetMin, fn.recommendedSleepRange(16).minMin);
  u.profiles.birth_date = null;
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).facts.sleepTargetMin, 420);
});
check('water target: latest weigh-in on or before the day, more on a training day, none without a weight', () => {
  const u = newUser();
  water(u, d(0), 1500);
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).facts.waterTargetMl, null);
  weigh(u, d(-190), 74); // half a year back is the limit, also when a full run loads more
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).facts.waterTargetMl, null);
  weigh(u, d(-20), 74);
  weigh(u, d(-3), 70);
  weigh(u, d(1), 90); // later: must not count for d(0)
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).facts.waterTargetMl, fn.waterTargetMl({ weightKg: 70, isTrainingDay: false }));
  u.workout_sessions.push({ id: id('w'), local_date: d(0), status: 'completed', started_at: at(d(0), '18:00'), planned_session_id: null, set_logs: [] });
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).facts.waterTargetMl, fn.waterTargetMl({ weightKg: 70, isTrainingDay: true }));
});
check('weight trend is the core trend of the raw weigh-ins', () => {
  const u = newUser();
  const kg = [[-30, 72], [-21, 71.4], [-12, 71.6], [-5, 70.8], [0, 70.2]];
  for (const [i, v] of kg) weigh(u, d(i), v);
  const expected = fn.weightTrend(kg.map(([i, weightKg]) => ({ date: d(i), weightKg })), { until: d(0) }).at(-1).trendKg;
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).summary.weight_trend_kg, expected);
});
check('usual wake-up time: earlier nights, also one logged late', () => {
  const u = newUser();
  sleep(u, d(0), 460, '06:30');
  night(u, d(0));
  night(u, d(1));
  assert.equal(fn.buildDay(windowOf(u, d(2)), d(2)).facts.usualWakeMin, 390);
  sleep(u, d(1), 460, '09:00');
  assert.equal(fn.buildDay(windowOf(u, d(2)), d(2)).facts.usualWakeMin, 465);
});
check('the score of a day is what the app shows from the same facts', () => {
  const u = newUser();
  goodDay(u, d(0));
  night(u, d(0));
  const facts = fn.buildDay(windowOf(u, d(0)), d(0)).facts;
  assert.deepEqual(
    [facts.mealsLogged, facts.kcalIn, facts.proteinG, facts.sugarG, facts.kcalFloor, facts.sleepMin, facts.waterMl, facts.weighed],
    [2, 2000, 130, 20, 1700, 460, 3000, true]);
  assert.deepEqual([scoreOf(u, d(0)).total, scoreOf(u, d(0)).result], [100, 'excellent']);
  assert.equal(scoreOf(u, d(0)).breakdown.coverage_pct, 100);
});
check('a night saved again replaces the first one; device nights are added up', () => {
  const u = newUser();
  sleep(u, d(0), 300, '05:00');
  sleep(u, d(0), 450, '07:00', { created_at: at(d(0), '21:00') });
  assert.deepEqual((({ sleepMin, wakeTimeMin }) => [sleepMin, wakeTimeMin])(fn.buildDay(windowOf(u, d(0)), d(0)).facts), [450, 420]);
  sleep(u, d(0), 200, '03:00', { source: 'garmin' });
  sleep(u, d(0), 190, '06:30', { source: 'garmin' });
  assert.deepEqual((({ sleepMin, wakeTimeMin }) => [sleepMin, wakeTimeMin])(fn.buildDay(windowOf(u, d(0)), d(0)).facts), [390, 390]);
});
check('a glass of water logged the next morning is not one before 10:00', () => {
  const u = newUser();
  water(u, d(0), 600, '08:00');
  sample(u, 'water', d(0), 500, at(d(1), '07:30'));
  const day = fn.buildDay(windowOf(u, d(0)), d(0));
  assert.deepEqual([day.facts.waterMl, day.questFacts.waterMlBefore10], [1100, 600]);
});

console.log('Logged late:');
check('late dinner: score, summary, streak and XP follow; nothing is given twice', () => {
  const u = newUser();
  goodDay(u, d(0));
  night(u, d(0));
  meal(u, d(1), 'lunch', 900, 50);
  water(u, d(1), 3000);
  sleep(u, d(1));
  weigh(u, d(1), 70);
  night(u, d(1));
  const first = scoreOf(u, d(1));
  assert.deepEqual([first.result, u.coach_state.streak, u.coach_state.shields], ['fail', 1, 0]);
  const xp = u.coach_state.xp;

  meal(u, d(1), 'dinner', 1100, 70);
  goodDay(u, d(2));
  const r = night(u, d(2));
  assert.deepEqual([scoreOf(u, d(1)).result, summaryOf(u, d(1)).kcal_in], ['excellent', 2000]);
  // d(1) passes: 3 days in a row, and the shield it had cost comes back.
  assert.equal(u.coach_state.streak, 3);
  assert.ok(u.ledger.some((l) => l.reason === 'refund' && l.local_date === d(1)));
  assert.equal(u.ledger.reduce((n, l) => n + l.delta_shields, 1), u.coach_state.shields);
  assert.equal(u.coach_state.xp, u.daily_scores.reduce((n, s) => n + s.breakdown.xp_gained, 0));
  assert.ok(u.coach_state.xp > xp);
  assert.ok(typeof scoreOf(u, d(1)).breakdown.recomputed_at === 'string');
  const types = scoreOf(u, d(1)).breakdown.events.map((e) => e.type);
  assert.deepEqual(types.filter((t) => /^(day_scored|streak_|shield_used)/.test(t)), ['day_scored', 'streak_extended']);
  assert.ok(types.includes('excellent_day') && types.includes('shield_refunded'));
  assert.ok(!keys(r.news).includes(`streak_protected:${d(1)}`));
  assertSettled(u, d(2));
});
check('day without food: no score, the streak waits; logged on day 7 it counts', () => {
  const u = newUser();
  goodDay(u, d(0));
  night(u, d(0));
  sleep(u, d(1));
  night(u, d(1));
  assert.deepEqual([scoreOf(u, d(1)).result, scoreOf(u, d(1)).total, scoreOf(u, d(1)).breakdown.streak_outcome], ['incomplete', 0, 'pending']);
  assert.ok(scoreOf(u, d(1)).breakdown.record.missing.includes('nutrition'));
  assert.equal(scoreOf(u, d(1)).breakdown.xp_gained, 0);
  for (let i = 2; i < 8; i++) {
    goodDay(u, d(i));
    night(u, d(i));
  }
  assert.deepEqual([u.coach_state.streak, scoreOf(u, d(1)).breakdown.streak_outcome], [7, 'pending']);
  goodDay(u, d(1));
  goodDay(u, d(8));
  night(u, d(8));
  assert.deepEqual([u.coach_state.streak, scoreOf(u, d(1)).breakdown.streak_outcome], [9, 'extended']);
  assertSettled(u, d(8));
});
check('day without food that is never logged costs a shield a week later, and says so', () => {
  const u = newUser();
  goodDay(u, d(0));
  night(u, d(0));
  night(u, d(1));
  let r;
  for (let i = 2; i <= 8; i++) {
    goodDay(u, d(i));
    r = night(u, d(i));
  }
  assert.equal(scoreOf(u, d(1)).breakdown.streak_outcome, 'protected');
  assert.ok(keys(r.news).includes(`streak_protected:${d(1)}`));
  assert.ok(u.ledger.some((l) => l.reason === 'protect_streak' && l.local_date === d(1)));
  assertSettled(u, d(8));
});
check('only the summary changed: it is rewritten, the score is not', () => {
  const u = newUser();
  goodDay(u, d(0));
  night(u, d(0));
  sample(u, 'steps', d(0), 8000, at(d(0), '20:00'));
  const r = night(u, d(0), { close: false });
  assert.deepEqual(r.redone.payload.days.map((x) => [x.local_date, x.summary?.steps, x.score, x.stats]), [[d(0), 8000, null, undefined]]);
  assert.deepEqual(r.redone.payload.base.xp, r.redone.payload.state.xp);
  assertSettled(u, d(0));
});
check('the news of a run is kept with its last day, even when that day did not change', () => {
  const u = newUser();
  for (const i of [0, 1]) {
    goodDay(u, d(i));
    if (i === 0) u.health_samples.find((x) => x.type === 'water').value = 500;
    night(u, d(i));
  }
  // One XP before the next level: the water logged late brings it.
  while (fn.levelForXp(u.coach_state.xp + 1) === u.coach_state.level) u.coach_state.xp += 1;
  water(u, d(0), 2500);
  const r = night(u, d(1), { close: false });
  const last = r.redone.payload.days.find((x) => x.local_date === d(1));
  assert.deepEqual(last.score.breakdown.events.filter((e) => e.type === 'level_up'), [{ type: 'level_up', level: u.coach_state.level }]);
  assertSettled(u, d(1));
});
check('a task switched off after the day was closed still counts there', () => {
  const u = newUser();
  for (const t of ['t1', 't2']) {
    u.task_definitions.push({ id: t, days_of_week: [1, 2, 3, 4, 5, 6, 7], is_active: true, created_at: at(d(-5), '08:00') });
    u.task_logs.push({ task_id: t, local_date: d(0), is_completed: true });
  }
  goodDay(u, d(0));
  night(u, d(0));
  assert.deepEqual([scoreOf(u, d(0)).breakdown.record.criteria.tasksScheduled, scoreOf(u, d(0)).breakdown.record.criteria.tasksCompleted], [2, 2]);
  u.task_definitions[1].is_active = false;
  assertSettled(u, d(0));
});

console.log('Workouts:');
const program = (mode, sessions, more = {}) => ({
  programs: { id: 'p1', schedule_mode: mode, started_on: MON, total_weeks: 8, days_per_week: sessions.length, next_rotation_index: 0, ...more },
  planned_sessions: Array.from({ length: 8 }, (_, w) => sessions.map((s, i) => ({
    id: `s${w + 1}-${i}`, name: s.name, week_no: w + 1, day_of_week: s.dow ?? null, rotation_index: s.dow ? null : i, is_deload: false,
  }))).flat(),
});
const addSets = (u, session, list) => list.forEach(([exercise_id, load_kg, reps, time], i) => {
  u.sets.push({ id: id('set'), session_id: session.id, exercise_id, load_kg, added_load_kg: null, reps, duration_sec: null, is_warmup: false, completed_at: at(session.local_date, time), n: i });
  session.set_logs.push({ exercise_id, completed_at: at(session.local_date, time) });
});
function workout(u, date, status, planned, sets, time = '18:00') {
  const s = { id: id('w'), local_date: date, status, started_at: `${date}T${time}:20.772464+07:00`, planned_session_id: planned, set_logs: [] };
  u.workout_sessions.push(s);
  addSets(u, s, sets);
  return s;
}
check('forgotten workout: ends at its last set, counts for its day, moves the A → B → C pointer once', () => {
  const u = newUser();
  Object.assign(u, program('rotation', [{ name: 'A' }, { name: 'B' }, { name: 'C' }]));
  goodDay(u, d(0));
  const s = workout(u, d(0), 'in_progress', 's1-0', [['bench', 60, 8, '18:20'], ['bench', 60, 8, '18:41']]);
  const empty = workout(u, d(0), 'in_progress', 's1-1', [], '19:30');
  const open = workout(u, d(1), 'in_progress', 's1-1', [['row', 40, 8, '02:30']], '02:10');
  const r = night(u, d(0));
  assert.deepEqual([s.status, s.ended_at], ['completed', at(d(0), '18:41')]);
  // Without a set: cancelled, and the start is stored as given (microseconds kept).
  assert.deepEqual([empty.status, empty.ended_at], ['cancelled', empty.started_at]);
  assert.equal(open.status, 'in_progress');
  assert.equal(u.programs.next_rotation_index, 1);
  assert.equal(r.sessions.length, 2);
  const c = scoreOf(u, d(0)).breakdown.record.criteria;
  assert.deepEqual([c.workoutsScheduled, c.workoutsCompleted], [1, 1]);
  assert.equal(night(u, d(0), { close: false }).sessions.length, 0);
});
check('a session the server ends keeps its silence; the published hours decide when (ADM-22)', () => {
  const u = newUser();
  workout(u, d(0), 'in_progress', null, [['bench', 60, 8, '18:20'], ['bench', 60, 8, '18:41']]);
  workout(u, d(0), 'in_progress', null, [], '19:30');
  const plan = (now, hours) => fn.planSessionEnds(windowOf(u, d(0)), new Date(now), hours).map((s) => s.idle_gap_min);
  // 18:41 to 03:05 the next day, and nothing without a set.
  assert.deepEqual(plan(at(d(1), '03:05')), [504, null]);
  assert.deepEqual(plan(at(d(1), '03:05'), 12), []);
  assert.deepEqual(plan(at(d(3), '03:05')), [1440, null]);
});
check('a pointer that has moved on is left alone', () => {
  const u = newUser();
  Object.assign(u, program('rotation', [{ name: 'A' }, { name: 'B' }], { next_rotation_index: 1 }));
  workout(u, d(0), 'in_progress', 's1-0', [['bench', 60, 8, '18:20']]);
  assert.deepEqual(fn.planSessionEnds(windowOf(u, d(0)), new Date(at(d(1), '03:05'))).map((s) => s.rotation), [null]);
});
check('moved, swapped, pushed and dropped training days', () => {
  const u = newUser();
  Object.assign(u, program('weekday', [{ name: 'Push', dow: 1 }, { name: 'Pull', dow: 3 }, { name: 'Legs', dow: 5 }]));
  const plan = () => Array.from({ length: 7 }, (_, i) => fn.buildDay(windowOf(u, d(i)), d(i)).facts.workouts.scheduled).join('');
  const change = (date, action, to_date = null) => {
    u.training_day_overrides = [{ id: 'o1', local_date: date, kind: action === 'move' ? 'moved' : action === 'swap' ? 'swap' : 'rest', action, to_date, replacement_session_id: null }];
  };
  assert.equal(plan(), '1010100');
  change(d(2), 'move', d(3));
  assert.equal(plan(), '1001100');
  const wed = fn.buildDay(windowOf(u, d(2)), d(2));
  assert.deepEqual([wed.tomorrow.workoutScheduled, wed.scheduledThisWeek], [true, 3]);
  const sun = fn.buildDay(windowOf(u, d(6)), d(6));
  assert.deepEqual([sun.tomorrow.workoutScheduled, sun.scheduledThisWeek], [true, 3]);
  change(d(4), 'replace');
  assert.equal(plan(), '1010000');
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).scheduledThisWeek, 2);
  change(d(0), 'shift');
  assert.equal(plan(), '0010100');
  u.training_day_overrides = [];
  u.recurring_activities = [{ id: 'r1', weekday: 5, action: 'replace', starts_on: MON, ends_on: null }];
  assert.equal(plan(), '1010000');
});
check('a rest day because the session was moved costs no points', () => {
  const u = newUser();
  Object.assign(u, program('weekday', [{ name: 'Push', dow: 1 }]));
  u.training_day_overrides = [{ id: 'o1', local_date: d(0), kind: 'moved', action: 'move', to_date: d(1), replacement_session_id: null }];
  goodDay(u, d(0));
  night(u, d(0));
  assert.deepEqual([scoreOf(u, d(0)).total, scoreOf(u, d(0)).breakdown.record.criteria.workoutsScheduled], [100, 0]);
  goodDay(u, d(1));
  night(u, d(1));
  assert.equal(scoreOf(u, d(1)).breakdown.record.criteria.workoutsScheduled, 1);
  assert.ok(scoreOf(u, d(1)).total < 100);
});
check('a new program does not rewrite what was due on closed days', () => {
  const u = newUser();
  Object.assign(u, program('weekday', [{ name: 'Push', dow: 1 }]));
  meal(u, d(0), 'lunch', 2000, 130);
  sleep(u, d(0));
  weigh(u, d(0), 70);
  water(u, d(0), 2600); // enough for a rest day (2450 ml), not for a training day (2950 ml)
  night(u, d(0));
  goodDay(u, d(1));
  night(u, d(1));
  Object.assign(u, program('rotation', [{ name: 'A' }], { started_on: d(1) }));
  assertSettled(u, d(1));
});
check('training day for the water target: without a program the gym days of the survey, with one only its calendar', () => {
  const u = newUser();
  for (const i of [0, 1]) goodDay(u, d(i));
  const target = (i) => fn.buildDay(windowOf(u, d(1)), d(i)).facts.waterTargetMl;
  const rest = fn.waterTargetMl({ weightKg: 70, isTrainingDay: false });
  assert.deepEqual([target(0), target(1)], [rest, rest]);
  const survey = (kinds) => ({ answers: { training: { kinds, days: [1] } } }); // Monday
  u.survey_responses = survey(['cardio']);
  assert.deepEqual([target(0), target(1)], [rest, rest]);
  u.survey_responses = survey(['gym', 'cardio']);
  assert.deepEqual([target(0), target(1)], [rest + 500, rest]);
  // The closed day keeps it, and the next run finds nothing to change.
  night(u, d(0));
  night(u, d(1));
  assert.deepEqual([target(0), target(1)], [rest + 500, rest]);
  assertSettled(u, d(1));
  // A program decides alone, also one that starts later (nothing planned yet).
  u.daily_scores = [];
  Object.assign(u, program('weekday', [{ name: 'Push', dow: 2 }]));
  assert.deepEqual([target(0), target(1)], [rest, rest + 500]);
  u.programs.started_on = d(7);
  assert.deepEqual([target(0), target(1)], [rest, rest]);
});
check('a day closed with a workout on its plan stays a training day when that program ends', () => {
  const u = newUser();
  Object.assign(u, program('weekday', [{ name: 'Push', dow: 1 }]));
  goodDay(u, d(0));
  night(u, d(0));
  const before = fn.buildDay(windowOf(u, d(0)), d(0)).facts.waterTargetMl;
  u.programs = null;
  u.planned_sessions = [];
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).facts.waterTargetMl, before);
  assert.equal(before, fn.waterTargetMl({ weightKg: 70, isTrainingDay: true }));
  assertSettled(u, d(0));
});
check('personal records: the first value is a start, a better one a record; edits correct them', () => {
  const u = newUser();
  for (const i of [0, 1, 2]) goodDay(u, d(i));
  workout(u, d(0), 'completed', null, [['bench', 60, 8, '18:10'], ['bench', 62.5, 6, '18:20']]);
  let r = night(u, d(0));
  assert.deepEqual(u.personal_records.map((x) => [x.kind, x.value, x.is_first]).sort(), [['est_1rm', 76, true], ['max_load', 62.5, true], ['max_reps', 8, true]]);
  assert.equal(fn.buildDay(windowOf(u, d(0)), d(0)).newPrs, 0);
  const w2 = workout(u, d(1), 'completed', null, [['bench', 65, 6, '18:10']]);
  r = night(u, d(1));
  assert.equal(fn.buildDay(windowOf(u, d(1)), d(1)).newPrs, 2);
  assert.ok(r.closed.events.some((e) => e.type === 'new_pr' && e.count === 2));
  // The set is corrected: another value for the same record, then no record any more.
  u.sets.find((s) => s.session_id === w2.id).load_kg = 67.5;
  night(u, d(1), { close: false });
  assert.equal(u.personal_records.find((x) => x.kind === 'max_load' && !x.is_first).value, 67.5);
  u.sets.find((s) => s.session_id === w2.id).load_kg = 55;
  r = night(u, d(2));
  assert.deepEqual(r.records.exercises, ['bench']);
  assert.equal(u.personal_records.filter((x) => !x.is_first).length, 0);
  assertSettled(u, d(2));
});

console.log('Days closed before 2026-12-30:');
/** The row as the old engine wrote it: none of the new keys. */
function makeOld(row) {
  const { streak_outcome, streak_after, coverage_pct, excellent_rewarded, recomputed_at, ...rest } = row.breakdown;
  const { missing, ...record } = rest.record;
  row.breakdown = { ...rest, record };
}
check('they keep streak, XP and rewards, and get the new keys once', () => {
  const u = newUser();
  for (let i = 0; i < 4; i++) {
    goodDay(u, d(i));
    night(u, d(i));
  }
  const before = JSON.stringify([u.coach_state, u.ledger, u.daily_scores.map((s) => s.breakdown.xp_gained)]);
  u.daily_scores.forEach(makeOld);
  const r = night(u, d(3), { close: false });
  assert.equal(r.redone.payload.days.length, 4);
  assert.deepEqual([r.redone.payload.ledger, r.redone.payload.badges, r.redone.payload.bosses, r.redone.events], [[], [], [], []]);
  assert.equal(JSON.stringify([u.coach_state, u.ledger, u.daily_scores.map((s) => s.breakdown.xp_gained)]), before);
  assert.deepEqual(u.daily_scores.map((s) => [s.breakdown.streak_outcome, s.breakdown.streak_after]), [1, 2, 3, 4].map((n) => ['extended', n]));
  assertSettled(u, d(3));
});
check('the total of an old free day and of an old rest day stays', () => {
  const u = newUser();
  goodDay(u, d(0));
  night(u, d(0));
  // Free day: far over the target, still full points for kcal and sugar.
  meal(u, d(1), 'lunch', 1800, 60, 70);
  meal(u, d(1), 'dinner', 1700, 60, 40);
  water(u, d(1), 1000);
  sleep(u, d(1));
  weigh(u, d(1), 70);
  u.free_days.push({ local_date: d(1), kind: 'quota' });
  night(u, d(1));
  // Rest day (COA-09), half the food logged.
  meal(u, d(2), 'lunch', 900, 40);
  sleep(u, d(2));
  water(u, d(2), 800);
  u.rest_periods.push({ start_date: d(2), end_date: d(3) });
  night(u, d(2));
  const totals = () => [1, 2].map((i) => [scoreOf(u, d(i)).total, scoreOf(u, d(i)).result, scoreOf(u, d(i)).breakdown.free_day, scoreOf(u, d(i)).breakdown.rest_day]);
  const before = totals();
  assert.deepEqual([before[0][2], before[1][3]], ['quota', true]);
  assert.ok(before[1][0] > 0);
  const streak = u.coach_state.streak;
  u.daily_scores.forEach(makeOld);
  night(u, d(2), { close: false });
  assert.deepEqual([totals(), u.coach_state.streak, summaryOf(u, d(1)).is_free_day], [before, streak, true]);
  assert.deepEqual(scoreOf(u, d(2)).breakdown.events.map((e) => e.type).filter((t) => t === 'day_scored' || t === 'rest_mode_day'), ['rest_mode_day']);
  assertSettled(u, d(2));
});
check('a row without a record does not stop the run', () => {
  const u = newUser();
  goodDay(u, d(0));
  night(u, d(0));
  scoreOf(u, d(0)).breakdown = {};
  goodDay(u, d(1));
  night(u, d(1));
  assertSettled(u, d(1));
});

console.log('Whole run:');
check('stale state: the recompute payload is refused', () => {
  const u = newUser();
  goodDay(u, d(0));
  night(u, d(0));
  meal(u, d(0), 'snack', 100, 5);
  const rows = windowOf(u, d(0));
  const { payload } = fn.recomputeWindow(rows, fn.buildCoachState(rows).state, new Date());
  u.coach_state.xp += 5;
  assert.equal(applyRecompute(u, payload), false);
});
check('no coach_state row yet: the first day closes with the starter shield', () => {
  const u = newUser();
  u.coach_state = null;
  goodDay(u, d(0));
  const rows = windowOf(u, d(0));
  const start = fn.buildCoachState(rows);
  assert.equal(fn.recomputeWindow(rows, start.state, new Date()).payload, null);
  const { payload } = fn.closeLoadedDay(rows, start);
  assert.deepEqual([payload.ledger[0].reason, payload.state.streak], ['starter', 1]);
});
check('two light days: one question a week', () => {
  const u = newUser();
  const light = (date) => {
    meal(u, date, 'lunch', 700, 40);
    meal(u, date, 'dinner', 600, 40);
  };
  light(d(1));
  assert.ok(!keys(night(u, d(1)).news).some((k) => k.startsWith('intake_check')));
  light(d(2));
  const n = night(u, d(2)).news.find((x) => x.kind === 'intake_check');
  assert.deepEqual([n.dedupeKey, n.params, n.link], [`intake_check:${MON}`, { from: d(1), to: d(2) }, '/today']);
  light(d(3));
  assert.ok(keys(night(u, d(3)).news).includes(`intake_check:${MON}`));
  // Logged late: that day was not light after all.
  meal(u, d(3), 'snack', 800, 40);
  night(u, d(3), { close: false });
  assert.ok(!scoreOf(u, d(3)).breakdown.events.some((e) => e.type === 'below_floor_two_days'));
});
check('the news of older days keeps its own key; a tier that falls again is not announced', () => {
  const boss = { weekStart: MON, bossCode: 'drought', hitsRequired: 5, hits: 5, wonAt: d(4), reward: {} };
  const run = (tierBefore, tierAfter) => keys(fn.notificationsForRun({
    date: d(6), closed: [{ type: 'level_up', level: 3 }, { type: 'aura_tier_down', tier: 'gray', previousTier: 'green' }],
    recomputed: { events: [{ type: 'boss_defeated', bossCode: 'drought' }, { type: 'aura_tier_up', tier: 'green', previousTier: 'gray' }], bossesWon: [boss], protectedDays: [] },
    tierBefore, tierAfter,
  }));
  assert.deepEqual(run('gray', 'gray'), [`boss_defeated:${d(4)}`, 'level_up:3']);
  assert.deepEqual(run('gray', 'green'), [`aura_tier_up:${d(6)}`, `boss_defeated:${d(4)}`, 'level_up:3']);
});
check('duo streak: a day without food holds it, a miss ends it, a shield saves it', () => {
  const day = (result, shield_used = false, breakdown = {}) => ({ result, shield_used, breakdown });
  const after = (...days) => fn.duoStreakAfter(4, days);
  assert.deepEqual(
    [after(day('pass'), day('excellent')), after(day('pass'), day('incomplete')), after(day('fail'), day('incomplete')), after(day('fail', false, { rest_day: true }), day('pass')), after(day('fail', true), day('pass')), after(day('fail'), day('pass'))],
    [5, 4, 4, 4, 5, 0]);
});
check('ten mixed weeks: ledger, XP and streak add up, and a full run over them changes nothing', () => {
  const u = newUser();
  Object.assign(u, program('weekday', [{ name: 'Push', dow: 1 }, { name: 'Pull', dow: 3 }, { name: 'Legs', dow: 5 }]));
  u.task_definitions.push({ id: 't1', days_of_week: [1, 2, 3, 4, 5], is_active: true, created_at: at(d(-5), '08:00') });
  const late = [];
  for (let i = 0; i < 70; i++) {
    const date = d(i);
    const kind = (i * 7 + (i % 5)) % 11;
    if (kind === 3) late.push([i + 2, date]);
    else if (kind === 5) meal(u, date, 'lunch', 800, 30);
    else if (kind !== 8) goodDay(u, date);
    if ([0, 2, 4].includes(i % 7) && kind !== 9) workout(u, date, i % 3 ? 'completed' : 'in_progress', null, [['bench', 50 + i / 4, 8, '18:10']]);
    if (i % 2) u.task_logs.push({ task_id: 't1', local_date: date, is_completed: true });
    if (i === 30) u.free_days.push({ local_date: date, kind: 'quota' });
    if (i === 40) u.rest_periods.push({ start_date: date, end_date: d(43) });
    for (const [when, day] of late) if (when === i) goodDay(u, day);
    night(u, date);
  }
  assert.equal(1 + u.ledger.reduce((n, l) => n + l.delta_shields, 0), u.coach_state.shields);
  assert.equal(u.daily_scores.reduce((n, s) => n + s.breakdown.xp_gained, 0), u.coach_state.xp);
  assert.equal(scoreOf(u, d(69)).breakdown.streak_after, u.coach_state.streak);
  assert.equal(new Set(u.user_badges.map((b) => b.badge_code)).size, u.user_badges.length);
  assertSettled(u, d(69));
  const state = JSON.stringify(u.coach_state);
  const r = night(u, d(69), { close: false, back: 400 });
  assert.equal(JSON.stringify(u.coach_state), state);
  assert.deepEqual((r.redone.payload?.days ?? []).map((x) => x.local_date), []);
});

console.log('Weekly review:');
const SUN = d(34);
const target = (i, tdee_kcal, kcal, more = {}) =>
  ({ effective_from: d(i), created_at: at(d(i), '09:00'), reason: 'initial', tdee_kcal, kcal, explanation: {}, ...more });
/**
 * Eats 1,900 kcal a day and weighs in every second day, up to the day before SUN. Rows of the log for
 * the last 8 days, whose closed days say "nothing", and closed days before that. `edit` changes the rows.
 */
function review(burns, targets, { from = 0, notLogged = [], declined = [], marks = {}, edit = () => {} } = {}) {
  const rows = {
    profile: { sex: 'male', birth_date: '1995-05-05', height_cm: 172 },
    targets: [...targets].reverse(),
    days: [],
    meals: [],
    weighIns: [],
    marks: Object.entries(marks).map(([i, mark]) => ({ local_date: d(Number(i)), mark })),
    declined,
  };
  for (let i = from; i < 34; i++) {
    const kcal = notLogged.includes(i) ? 0 : 1900;
    const kg = i % 2 ? null : Math.round((80 + ((1900 - burns) / 7700) * (i - from)) * 10) / 10;
    const live = i >= 26;
    rows.days.push({ local_date: d(i), kcal_in: live ? 0 : kcal, weight_kg: live ? null : kg, weight_trend_kg: 80 });
    if (live && kcal) rows.meals.push({ local_date: d(i), meal_items: [{ kcal: 700 }] }, { local_date: d(i), meal_items: [{ kcal: 900 }, { kcal: 300 }] });
    if (live && kg) rows.weighIns.push(weighIn(i, kg));
  }
  edit(rows);
  return fn.weeklyTdeeReview(reorder({ ...rows, days: rows.days.reverse() }), SUN, TZ);
}
const weighIn = (i, value, time = '06:30', source = 'manual') => ({ local_date: d(i), value, source, start_at: at(d(i), time) });
check('losing as planned: nothing to propose; burning far less than assumed: one step of 150 kcal', () => {
  const planned = review(2400, [target(0, 2400, 1900)]);
  assert.deepEqual([planned.status, planned.tdee_proposed_kcal], ['no_change', null]);
  const less = review(1800, [target(0, 2400, 1900)]);
  assert.deepEqual([less.review_date, less.status, less.reasons, less.tdee_current_kcal, less.tdee_proposed_kcal], [SUN, 'proposed', ['step_limited'], 2400, 2250]);
  assert.deepEqual(less.facts, { windowStart: d(20), windowEnd: d(33), weighIns: 7, loggedDays: 14, avgIntakeKcal: 1900, learningDays: 34 });
});
check('no target or no TDEE: no review; a day with 0 kcal was not logged', () => {
  assert.equal(review(2400, []), null);
  assert.equal(review(2400, [target(0, 2400, 1900), target(9, null, 1900)]), null);
  assert.equal(review(2400, [target(0, 2400, 1900)], { notLogged: [25, 27] }).facts.loggedDays, 12);
});
check('the last 8 days come from the log, not from the closed days', () => {
  const { facts } = review(2400, [target(0, 2400, 1900)]);
  assert.deepEqual([facts.loggedDays, facts.avgIntakeKcal, facts.weighIns], [14, 1900, 7]);
  const changed = review(2400, [target(0, 2400, 1900)], {
    edit: (rows) => {
      rows.meals = rows.meals.filter((m) => m.local_date !== d(33)); // deleted after the day was closed
      for (const day of rows.days) if (day.local_date === d(33)) Object.assign(day, { kcal_in: 1900, weight_kg: 80 });
      for (const day of rows.days) if (day.local_date === d(25)) day.kcal_in = 0; // 9 days back: as closed
      rows.meals.push({ local_date: d(25), meal_items: [{ kcal: 1900 }] });
      rows.weighIns.push(weighIn(27, 79)); // added late
    },
  }).facts;
  assert.deepEqual([changed.loggedDays, changed.weighIns], [12, 8]);
});
check('a live day weighs what close-day would store: the last weigh-in, a scale of a device first', () => {
  const day = [weighIn(30, 81.04), weighIn(30, 79.96, '21:00')];
  assert.equal(fn.dayWeightKg(day), 80);
  assert.equal(fn.dayWeightKg([...day].reverse()), 80);
  assert.equal(fn.dayWeightKg([...day, weighIn(30, 78.5, '05:00', 'garmin')]), 78.5);
  assert.equal(fn.dayWeightKg([]), null);
});
check('a day the user leaves out has no kcal; a very light day counts once the user confirms it', () => {
  const logged = (marks, more) => review(2400, [target(0, 2400, 1900)], { marks, ...more }).facts.loggedDays;
  assert.equal(logged({ 22: 'skip', 30: 'skip' }), 12); // a closed day and a live one
  const edit = (rows) => { for (const m of rows.meals) if (m.local_date === d(30)) m.meal_items = [{ kcal: 250 }]; };
  assert.equal(logged({}, { edit }), 13); // 500 kcal: under half the resting energy
  assert.equal(logged({ 30: 'complete' }, { edit }), 14);
  assert.equal(logged({ 27: 'complete' }, { notLogged: [27] }), 13); // nothing logged stays unknown
});
check('learning starts at the last new TDEE of the formula, at most 120 days ago', () => {
  const learningDays = (...targets) => review(2400, targets, { from: -200 }).facts.learningDays;
  const first = target(-10, 2400, 1900);
  assert.equal(learningDays(first), 44);
  assert.equal(learningDays(first, target(6, 2500, 1950)), 44); // 4 %: the same plan at another weight
  assert.equal(learningDays(first, target(6, 2550, 1950)), 28);
  assert.equal(learningDays(first, target(6, 2250, 1750, { reason: 'weekly_adjust' })), 44);
  assert.equal(learningDays(first, target(6, 2250, 1750, { reason: 'manual', explanation: { tdeeSource: 'provided' } })), 44);
  assert.equal(learningDays(target(-300, 2400, 1900)), 120);
});
check('of two targets saved for one day the last one counts, a future one does not', () => {
  const twice = [target(10, 2300, 1800, { created_at: at(d(10), '21:00') }), target(10, 2350, 1850)];
  for (const pair of [twice, [...twice].reverse()]) {
    assert.equal(review(2400, [target(0, 2400, 1900), ...pair, target(35, 3000, 2500)]).tdee_current_kcal, 2300);
  }
});
check('after a change of 300 kcal the scale counts for less', () => {
  const margin = (kcal) => review(2400, [target(0, 2400, 1900), target(20, 2400, kcal)]).margin_kcal;
  assert.ok(margin(1600) > margin(1601));
});
check('after "keep as is" the same direction waits two weeks', () => {
  const after = (day, time, tdee_proposed_kcal = 2250) => {
    const r = review(1800, [target(0, 2400, 1900)], { declined: [{ tdee_current_kcal: 2400, tdee_proposed_kcal, decided_at: at(d(day), time) }] });
    return [r.status, r.reasons[0], r.tdee_proposed_kcal];
  };
  assert.deepEqual(after(28, '08:00'), ['held', 'declined_recently', null]);
  assert.deepEqual(after(21, '00:30'), ['held', 'declined_recently', null]); // still the day before in UTC
  assert.deepEqual(after(20, '21:00'), ['proposed', 'step_limited', 2250]);
  assert.deepEqual(after(28, '08:00', 2550), ['proposed', 'step_limited', 2250]);
});

console.log('Cost:');
{
  const u = newUser();
  for (let i = 0; i < 400; i++) {
    goodDay(u, d(i));
    for (const t of ['08:00', '10:00', '15:00', '20:00']) water(u, d(i), 200, t);
    u.daily_scores.push({ local_date: d(i), nutrition_pts: 0, sleep_pts: 0, training_pts: 0, water_pts: 0, tasks_pts: 0, weight_pts: 0, total: 0, result: 'fail', strictness: 'standard', is_free_day: false, shield_used: false, breakdown: {} });
  }
  u.coach_state.last_closed_date = d(399);
  const rows = windowOf(u, d(399), 400);
  const t0 = process.cpuUsage();
  const r = fn.recomputeWindow(rows, fn.buildCoachState(rows).state, new Date());
  const ms = process.cpuUsage(t0).user / 1000;
  console.log(`  ${r.payload.days.length} days scored again in ${Math.round(ms)} ms of CPU`);
}

console.log(failures === 0 ? 'All checks passed.' : `${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
