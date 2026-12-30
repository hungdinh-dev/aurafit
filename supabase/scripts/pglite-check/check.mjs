// Copy this folder OUTSIDE the repo, then:
//   npm init -y && npm i @electric-sql/pglite
//   node check.mjs <repo>/supabase [--types <repo>/packages/db/src]
// See supabase/README.md "Validate without Supabase".
// PGlite smoke test for AuraFit Supabase migrations + seed.
// Usage: node check.mjs <path-to-repo>/supabase [--types <out.ts>]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';

const supabaseDir = process.argv[2];
const typesIdx = process.argv.indexOf('--types');
const typesOut = typesIdx > 0 ? process.argv[typesIdx + 1] : null;
if (!supabaseDir) { console.error('usage: node check.mjs <supabase dir> [--types out.ts]'); process.exit(2); }

const db = new PGlite({ extensions: { citext } });

const BOOTSTRAP = `
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create schema extensions;
create schema auth;
create schema storage;
grant usage on schema public, extensions to anon, authenticated, service_role;
grant usage on schema auth, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant execute on all functions in schema auth to anon, authenticated, service_role;

create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now()
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text, owner uuid, created_at timestamptz default now()
);
alter table storage.objects enable row level security;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
create function storage.foldername(name text) returns text[] language plpgsql as $$
declare _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end $$;
`;

// Statements PGlite cannot run (Supabase-only extensions).
function preprocess(sql) {
  return sql
    .replace(/create extension if not exists pg_cron[^;]*;/gi, '-- [pglite] skipped pg_cron')
    .replace(/create extension if not exists pg_net[^;]*;/gi, '-- [pglite] skipped pg_net');
}

let failures = 0;
const ok = (msg) => console.log(`  ok   ${msg}`);
const bad = (msg) => { failures++; console.log(`  FAIL ${msg}`); };

async function applyDir(dir, label) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    const sql = preprocess(readFileSync(join(dir, f), 'utf8'));
    try { await db.exec(sql); ok(`${label} ${f}`); }
    catch (e) {
      bad(`${label} ${f}: ${e.message}${e.position ? ` (pos ${e.position}: …${sql.slice(Math.max(0, e.position - 80), Number(e.position) + 20).replace(/\s+/g, ' ')}…)` : ''}`);
      try { await db.exec('rollback'); } catch { /* not in a transaction */ }
    }
  }
  return files.length;
}

async function as(uid, fn) {
  const role = uid ? 'authenticated' : 'anon';
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);
    select set_config('request.jwt.claim.role', '${role}', false); set role ${role};`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); select set_config('request.jwt.claim.role', '', false);`); }
}
async function expectOk(label, fn) { try { const r = await fn(); ok(label); return r; } catch (e) { bad(`${label}: ${e.message}`); } }
async function expectErr(label, fn, re) {
  try { await fn(); bad(`${label}: expected error`); }
  catch (e) { if (!re || re.test(e.message)) ok(`${label} (rejected: ${e.message.slice(0, 70)})`); else bad(`${label}: wrong error ${e.message}`); }
}
const one = async (sql, p) => (await db.query(sql, p)).rows[0];
const count = async (sql, p) => Number(Object.values((await db.query(sql, p)).rows[0])[0]);

await db.exec(BOOTSTRAP);
// A user that exists before the migrations (like the 2 users of the real project) → backfill migration.
const PRE = 'dddddddd-0000-4000-8000-000000000004';
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${PRE}', 'pre@x', '{"name":"Pre"}')`);
console.log('Migrations:');
await applyDir(join(supabaseDir, 'migrations'), 'migration');
const pre = await one(`select p.display_name, s.user_id is not null as settings, c.shields, c.last_monthly_gift, (select count(*) from public.shield_ledger l where l.user_id = p.user_id and l.reason = 'starter' and l.local_date is not null) as starter from public.profiles p join public.coach_settings s using (user_id) join public.coach_state c using (user_id) where p.user_id = $1`, [PRE]);
pre?.display_name === 'Pre' && pre.shields === 1 && /^[0-9]{4}-[0-9]{2}$/.test(pre.last_monthly_gift ?? '') && Number(pre.starter) === 1 ? ok('pre-existing auth user backfilled') : bad(`backfill ${JSON.stringify(pre)}`);
console.log('Seed:');
await applyDir(join(supabaseDir, 'seed'), 'seed');
console.log('Seed re-run (idempotency):');
await applyDir(join(supabaseDir, 'seed'), 'seed');

console.log('Catalog counts:');
for (const [t, n] of [['exercises', 90], ['muscle_groups', 9], ['muscles', 18], ['muscle_heads', 37], ['equipment', 9],
  ['program_templates', 7], ['task_templates', 6], ['badges', 24]]) {
  const c = await count(`select count(*) from public.${t}`);
  c === n ? ok(`${t} = ${c}`) : bad(`${t} = ${c}, expected ${n}`);
}
const emCount = await count('select count(*) from public.exercise_muscles');
emCount > 90 ? ok(`exercise_muscles view rows = ${emCount}`) : bad(`exercise_muscles rows ${emCount}`);
const pte = await count('select count(*) from public.program_template_exercises');
ok(`program_template_exercises = ${pte}`);

console.log('RLS coverage:');
const noRls = (await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)).rows;
noRls.length === 0 ? ok('all public tables have RLS enabled') : bad(`tables without RLS: ${noRls.map((r) => r.relname).join(', ')}`);
const tableCount = await count(`select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname='public' and c.relkind='r'`);
ok(`public tables: ${tableCount}`);

console.log('Behaviour:');
const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000002';
const C = 'cccccccc-0000-4000-8000-000000000003';
await expectOk('create auth users (trigger → profile, settings, coach_state)', () => db.exec(`
  insert into auth.users (id, email, raw_user_meta_data) values
  ('${A}', 'a@x', '{"full_name":"Alice","locale":"en"}'), ('${B}', 'b@x', '{}'), ('${C}', 'c@x', '{}');`));
const st = await one(`select p.locale, p.display_name, s.photo_quota_per_day, c.shields,
  (select count(*) from public.shield_ledger l where l.user_id = p.user_id and reason = 'starter') as starter
  from public.profiles p join public.coach_settings s using (user_id) join public.coach_state c using (user_id) where p.user_id = $1`, [A]);
st?.locale === 'en' && st.display_name === 'Alice' && st.shields === 1 && Number(st.starter) === 1
  ? ok('new user rows created with starter shield') : bad(`new user rows: ${JSON.stringify(st)}`);

await as(A, () => expectOk('A updates own profile', () => db.exec(`update public.profiles set username='alice', timezone='Asia/Ho_Chi_Minh', "character"='mira', onboarding_completed_at = now() - interval '5 days' where user_id = '${A}'`)));
await as(A, () => expectErr('A sets invalid timezone', () => db.exec(`update public.profiles set timezone='Mars/Base' where user_id='${A}'`), /invalid timezone/));
await as(A, () => expectErr('A sets uppercase username', () => db.exec(`update public.profiles set username='Al ice' where user_id='${A}'`)));
const cn = await one(`select character_name from public.profiles where user_id=$1`, [A]);
cn?.character_name === 'Mira' ? ok('character_name defaults to Mira') : bad(`character_name ${JSON.stringify(cn)}`);
await as(B, async () => {
  const r = await count(`select count(*) from public.profiles`);
  r === 1 ? ok('B sees only own profile') : bad(`B sees ${r} profiles`);
});
await as(null, async () => {
  const r = await count(`select count(*) from public.profiles`);
  r === 0 ? ok('anon sees no profiles') : bad(`anon sees ${r} profiles`);
});

let mealId;
await as(A, async () => {
  mealId = (await expectOk('A inserts shared meal (local_date via trigger)', () => one(`insert into public.meal_entries (user_id, meal_slot, source, is_shared, photo_path)
    values ('${A}', 'lunch', 'photo', true, '${A}/m1.jpg') returning id, local_date`)))?.id;
  await expectOk('A inserts meal item', () => db.exec(`insert into public.meal_items (meal_entry_id, user_id, name, kcal, protein_g) values ('${mealId}', '${A}', 'Phở bò', 450, 25)`));
  await expectErr('A inserts meal with photo outside own folder', () => db.exec(`insert into public.meal_entries (user_id, meal_slot, source, photo_path) values ('${A}', 'lunch', 'photo', '${B}/x.jpg')`), /row-level security/);
  await expectErr('A inserts meal for B', () => db.exec(`insert into public.meal_entries (user_id, meal_slot, source) values ('${B}', 'lunch', 'text')`), /row-level security/);
  await expectErr('A writes daily_scores', () => db.exec(`insert into public.daily_scores (user_id, local_date, total, result, strictness) values ('${A}', current_date, 100, 'excellent', 'standard')`), /permission denied/);
  await expectErr('A updates coach_state xp', () => db.exec(`update public.coach_state set xp = 999999 where user_id='${A}'`), /permission denied/);
  await expectErr('A raises photo quota', () => db.exec(`update public.coach_settings set photo_quota_per_day = 99 where user_id='${A}'`), /permission denied/);
  await expectErr('A writes ai_requests', () => db.exec(`insert into public.ai_requests (user_id, kind, provider, model, status) values ('${A}', 'meal_image', 'x', 'y', 'ok')`), /permission denied/);
  await expectOk('A changes strictness', () => db.exec(`update public.coach_settings set strictness='hardcore' where user_id='${A}'`));
  await expectErr('A changes strictness twice in a week', () => db.exec(`update public.coach_settings set strictness='gentle' where user_id='${A}'`), /once per week/);
  await expectErr('A adds weekly_adjust target', () => db.exec(`insert into public.nutrition_targets (user_id, effective_from, kcal, protein_g, carb_g, fat_g, sugar_g, reason) values ('${A}', current_date, 2000, 150, 200, 60, 50, 'weekly_adjust')`), /row-level security/);
  await expectOk('A adds manual target', () => db.exec(`insert into public.nutrition_targets (user_id, effective_from, kcal, protein_g, carb_g, fat_g, sugar_g, reason) values ('${A}', current_date, 2000, 150, 200, 60, 50, 'manual')`));
  await expectOk('A requests shield free day (resolved by close-day)', () => db.exec(`insert into public.free_days (user_id, local_date, kind) values ('${A}', current_date + 2, 'shield')`));
  await expectOk('A adds quota free day', () => db.exec(`insert into public.free_days (user_id, local_date, kind, quoted_extra_kcal) values ('${A}', current_date + 1, 'quota', 1100)`));
  await expectErr('A creates 8 active tasks', () => db.exec(`insert into public.task_definitions (user_id, title, kind)
    select '${A}', 'Task ' || g, 'check' from generate_series(1, 8) g`), /at most 7/);
  await expectOk('A uploads photo to own folder', () => db.exec(`insert into storage.objects (bucket_id, name) values ('meal-photos', '${A}/p.jpg')`));
  await expectErr('A uploads photo to B folder', () => db.exec(`insert into storage.objects (bucket_id, name) values ('meal-photos', '${B}/p.jpg')`), /row-level security/);
  await expectErr('A writes exercises catalog', () => db.exec(`update public.exercises set name_en='x'`), /permission denied/);
  const ex = await count('select count(*) from public.exercises');
  ex === 90 ? ok('A reads 90 exercises') : bad(`A reads ${ex} exercises`);
});

await as(B, async () => {
  const r = await count(`select count(*) from public.meal_entries`);
  r === 0 ? ok('B (not friend) cannot see A meal') : bad(`B sees ${r} meals`);
  await expectOk('B sends friend request to A', () => db.exec(`insert into public.friendships (requester_id, addressee_id) values ('${B}', '${A}')`));
  await expectErr('B accepts own request', () => db.exec(`update public.friendships set status='accepted' where requester_id='${B}'`).then(async () => {
    if ((await count(`select count(*) from public.friendships where status='accepted'`)) === 0) throw new Error('no rows updated (RLS)');
  }), /no rows updated/);
});
await as(A, () => expectOk('A accepts B request', () => db.exec(`update public.friendships set status='accepted' where requester_id='${B}' and addressee_id='${A}'`)));
await as(B, async () => {
  const r = await count(`select count(*) from public.meal_entries`);
  r === 1 ? ok('B (friend) sees A shared meal today') : bad(`B sees ${r} meals`);
  const items = await count(`select count(*) from public.meal_items`);
  // 20261113001200: friends may read the dishes of a meal shared today (FRD-02 story).
  items === 1 ? ok('B (friend) reads dishes of A shared meal today') : bad(`B reads ${items} meal_items`);
  await expectErr('B cannot change A meal_items', () => db.exec(`update public.meal_items set kcal = 1 where meal_entry_id = '${mealId}' returning id`).then((res) => {
    if (!res.at(-1)?.rows.length) throw new Error('no rows updated');
  }), /no rows updated/);
  await expectOk('B reacts to A meal', () => db.exec(`insert into public.meal_reactions (meal_entry_id, user_id, reaction) values ('${mealId}', '${B}', 'fire')`));
  const pc = await count(`select count(*) from public.public_coach_state`);
  pc === 2 ? ok('B sees self + A in public_coach_state') : bad(`public_coach_state rows ${pc}`);
  const pp = await count(`select count(*) from public.public_profiles`);
  pp === 2 ? ok('B sees self + A in public_profiles') : bad(`public_profiles rows ${pp}`);
  await expectErr('B updates public_coach_state', () => db.exec(`update public.public_coach_state set streak = 99`), /permission denied/);
  const f = await one(`select * from public.find_user_by_username('ALICE')`);
  f?.user_id === A ? ok('find_user_by_username (case-insensitive)') : bad(`find_user_by_username ${JSON.stringify(f)}`);
});
await as(A, async () => {
  const r = await count(`select count(*) from public.meal_reactions`);
  r === 1 ? ok('A (meal owner) sees reaction') : bad(`A sees ${r} reactions`);
});
await as(C, async () => {
  const r = await count(`select count(*) from public.meal_entries`);
  r === 0 ? ok('C (stranger) cannot see A meal') : bad(`C sees ${r}`);
  await expectErr('C reacts to A meal', () => db.exec(`insert into public.meal_reactions (meal_entry_id, user_id, reaction) values ('${mealId}', '${C}', 'heart')`), /row-level security/);
  const pc = await count(`select count(*) from public.public_coach_state`);
  pc === 1 ? ok('C sees only self in public_coach_state') : bad(`C public_coach_state rows ${pc}`);
});
let code;
await as(A, async () => { code = (await expectOk('A creates invite', () => one(`insert into public.invites (inviter_id) values ('${A}') returning code`)))?.code; });
await as(C, async () => {
  await expectOk(`C redeems invite ${code}`, () => one(`select public.redeem_invite('${code}') as id`));
  const r = await count(`select count(*) from public.meal_entries`);
  r === 1 ? ok('C (now friend) sees A shared meal') : bad(`C sees ${r}`);
  await expectOk('C starts duo streak with A', () => one(`select public.start_duo_streak('${A}') as id`));
  await expectErr('C calls apply_close_day', () => db.exec(`select public.apply_close_day('{}'::jsonb)`), /permission denied/);
});

console.log('Server functions (service role):');
await db.exec(`set role service_role`);
const due = (await db.query(`select * from public.due_close_days(now() + interval '1 day')`)).rows;
due.length > 0 && due.every((r) => r.user_id === A) ? ok(`due_close_days → ${due.length} day(s) for A`) : bad(`due_close_days ${JSON.stringify(due)}`);
const payload = {
  user_id: A, local_date: due[0]?.local_date?.toISOString?.().slice(0, 10) ?? due[0]?.local_date,
  summary: { kcal_in: 1900, protein_g: 120, water_ml: 2000, weight_kg: 70.2 },
  score: { nutrition_pts: 35, sleep_pts: 15, training_pts: 15, water_pts: 8, tasks_pts: 10, weight_pts: 5, penalty_pts: 0,
    total: 88, result: 'pass', strictness: 'standard', breakdown: { scale: 1 } },
  state: { xp: 88, level: 1, streak: 1, best_streak: 1, shields: 1, shield_fragments: 0, aura_score: 88, aura_tier: 'gold', mood: 'neutral', last_streak_lost_date: null, last_monthly_gift: '2026-11', boss_wins: 0 },
  ledger: [{ delta_shields: 0, delta_fragments: 1, reason: 'excellent_day', local_date: null }], badges: ['first_excellent_day', 'nope'], stats: [{ stat: 'water', value: 80 }],
  quests_completed: [], quests_next: [{ local_date: '2099-01-01', code: 'log_all_meals', stat: 'diet_discipline', params: {}, xp_reward: 15 }],
  boss: { week_start: '2026-11-09', boss_code: 'sugar_demon', hits_required: 5, hits: 1, won_on: null, reward: { shieldFragments: 1, accessoryCode: 'accessory_sugar_demon', badgeCode: 'boss_sugar_demon', won_on: null } },
};
const r1 = await one(`select public.apply_close_day($1::jsonb) as applied`, [JSON.stringify(payload)]);
const r2 = await one(`select public.apply_close_day($1::jsonb) as applied`, [JSON.stringify(payload)]);
r1?.applied === true && r2?.applied === false ? ok('apply_close_day applies once (idempotent)') : bad(`apply_close_day ${JSON.stringify([r1, r2])}`);
const cs = await one(`select xp, streak, aura_tier, last_closed_date, last_monthly_gift from public.coach_state where user_id = $1`, [A]);
Number(cs?.xp) === 88 && cs.aura_tier === 'gold' && cs.last_closed_date && cs.last_monthly_gift === '2026-11' ? ok('coach_state updated') : bad(`coach_state ${JSON.stringify(cs)}`);
const extra = await one(`select (select count(*) from public.quests where user_id = $1) as q, (select count(*) from public.boss_battles where user_id = $1) as b, (select count(*) from public.shield_ledger where user_id = $1 and local_date is not null) as l`, [A]);
Number(extra?.q) === 1 && Number(extra?.b) === 1 && Number(extra?.l) === 2 ? ok('quests_next, boss and ledger persisted') : bad(`extra ${JSON.stringify(extra)}`);
const ub = await count(`select count(*) from public.user_badges where user_id = $1`, [A]);
ub === 1 ? ok('unknown badge codes ignored') : bad(`user_badges ${ub}`);
await db.exec(`reset role`);
await as(A, async () => {
  const ds = await count(`select count(*) from public.daily_scores`);
  ds === 1 ? ok('A reads own daily score') : bad(`A daily_scores ${ds}`);
  const ws = await count(`select count(*) from public.weekly_summaries`);
  ws === 1 ? ok('weekly_summaries view (security_invoker) works') : bad(`weekly_summaries ${ws}`);
});
await as(B, async () => {
  const ds = await count(`select count(*) from public.daily_scores`);
  ds === 0 ? ok('B cannot read A daily score') : bad(`B daily_scores ${ds}`);
});

// ----------------------------------------------------------------- web push (NTF-03)
{
  const P256 = 'B' + 'a'.repeat(86);
  const AUTH = 'b'.repeat(22);
  const EP = 'https://web.push.apple.com/QaBcDeFg';
  const reg = (ep = EP) => `select public.register_push_subscription('${ep}', '${P256}', '${AUTH}', 'https://aurafit-cxp.pages.dev', 'ios', 'test')`;

  await db.exec(`insert into public.notifications (user_id, kind, dedupe_key) values ('${A}', 'badge_earned', 'push-check-0')`);
  (await one(`select push_state from public.notifications where dedupe_key = 'push-check-0'`)).push_state === 'skipped'
    ? ok('notification without a push device is not queued') : bad('push_state should be skipped without a device');

  await as(null, () => expectErr('anon cannot register a push device', () => db.exec(reg())));
  await as(A, () => expectErr('A cannot register an unknown push service', () => db.exec(reg('https://evil.example.com/push')), /unknown_push_service/));
  await as(A, () => expectErr('A cannot register a plain-http endpoint', () => db.exec(reg('http://web.push.apple.com/x')), /unknown_push_service/));
  await as(A, () => expectOk('A registers a push device', () => db.exec(reg())));
  await as(A, () => expectOk('A registers the same device again (upsert)', () => db.exec(reg())));
  (await count(`select count(*) from public.push_subscriptions`)) === 1 ? ok('one row per endpoint') : bad('push_subscriptions should hold 1 row');
  await as(A, () => expectErr('A cannot read push_subscriptions', () => db.query(`select endpoint from public.push_subscriptions`), /permission denied/));
  await as(A, () => expectErr('A cannot write push_subscriptions directly', () => db.exec(`delete from public.push_subscriptions`), /permission denied/));

  await db.exec(`insert into public.notifications (user_id, kind, dedupe_key) values ('${A}', 'badge_earned', 'push-check-1'), ('${B}', 'badge_earned', 'push-check-2')`);
  (await one(`select push_state from public.notifications where dedupe_key = 'push-check-1'`)).push_state === 'pending'
    ? ok('notification of a user with a device is queued for push') : bad('push_state should be pending with a device');
  (await one(`select push_state from public.notifications where dedupe_key = 'push-check-2'`)).push_state === 'skipped'
    ? ok('other users stay unqueued') : bad('B has no device: push_state should be skipped');
  await as(A, () => expectErr('A cannot change push_state', () => db.exec(`update public.notifications set push_state = 'sent' where dedupe_key = 'push-check-1'`), /permission denied/));
  (await one(`select private.push_work_due() as due`)).due === true ? ok('push_work_due sees the pending row') : bad('push_work_due should be true');

  // The same phone, another account: the device moves, it is never shared.
  await as(B, () => expectOk('B registers the same device', () => db.exec(reg())));
  const owner = await one(`select user_id from public.push_subscriptions where endpoint = '${EP}'`);
  owner?.user_id === B && (await count(`select count(*) from public.push_subscriptions`)) === 1
    ? ok('device moved to B') : bad('device should belong to B only');
  await as(A, async () => {
    const r = await one(`select public.unregister_push_subscription('${EP}') as gone`);
    r.gone === false ? ok("A cannot unregister B's device") : bad("A removed B's device");
  });
  await as(B, async () => {
    const r = await one(`select public.unregister_push_subscription('${EP}') as gone`);
    r.gone === true ? ok('B unregisters the device') : bad('B could not unregister');
  });

  await as(A, () => expectOk('A schedules a timer push', () => db.exec(`insert into public.scheduled_pushes (kind, fire_at, link) values ('rest_done', now() + interval '90 seconds', '/today')`)));
  await as(A, () => expectOk('A moves the timer (upsert)', () => db.exec(`insert into public.scheduled_pushes (user_id, kind, fire_at) values ('${A}', 'rest_done', now() + interval '2 minutes') on conflict (user_id, kind) do update set fire_at = excluded.fire_at, link = excluded.link`)));
  await as(A, () => expectErr('A cannot schedule a push a day ahead', () => db.exec(`insert into public.scheduled_pushes (kind, fire_at) values ('focus_done', now() + interval '1 day')`)));
  await as(A, () => expectErr('A cannot schedule an unknown timer kind', () => db.exec(`insert into public.scheduled_pushes (kind, fire_at) values ('spam', now() + interval '1 minute')`)));
  await as(A, () => expectErr('A cannot schedule a push with an outside link', () => db.exec(`insert into public.scheduled_pushes (kind, fire_at, link) values ('focus_done', now() + interval '1 minute', 'https://evil.example.com')`)));
  await as(A, () => expectErr('A cannot schedule a push for B', () => db.exec(`insert into public.scheduled_pushes (user_id, kind, fire_at) values ('${B}', 'focus_done', now() + interval '1 minute')`), /row-level security/));
  await as(B, async () => {
    const n = await count(`select count(*) from public.scheduled_pushes`);
    n === 0 ? ok("B cannot read A's timers") : bad(`B sees ${n} scheduled pushes`);
  });
  await as(A, () => expectOk('A cancels the timer', () => db.exec(`delete from public.scheduled_pushes where kind = 'rest_done'`)));
  (await count(`select count(*) from public.scheduled_pushes`)) === 0 ? ok('timer row removed') : bad('scheduled_pushes should be empty');

  // ---- channel per type (NTF-02, 20261219100000): push / inbox only / off
  await as(A, () => expectOk('A registers a push device again', () => db.exec(reg())));
  await as(A, () => expectOk('A keeps achievements in the inbox only and switches the rest timer off', () => db.exec(
    `insert into public.notification_preferences (user_id, push_muted_topics) values ('${A}', '{achievements,rest_timer}')
     on conflict (user_id) do update set push_muted_topics = excluded.push_muted_topics`)));
  await as(A, () => expectErr('A cannot push-mute an unknown topic', () => db.exec(`update public.notification_preferences set push_muted_topics = '{spam}'`), /check/));
  await db.exec(`insert into public.notifications (user_id, kind, dedupe_key) values ('${A}', 'badge_earned', 'push-check-3'), ('${A}', 'boss_spawned', 'push-check-4')`);
  (await one(`select push_state from public.notifications where dedupe_key = 'push-check-3'`)).push_state === 'skipped'
    ? ok('an inbox-only type is stored but not queued for push') : bad('push-muted topic should be skipped');
  (await one(`select push_state from public.notifications where dedupe_key = 'push-check-4'`)).push_state === 'pending'
    ? ok('other types are still queued') : bad('boss_spawned should be pending');
  await as(A, () => expectOk('A schedules a rest timer that is switched off (no error)', () => db.exec(
    `insert into public.scheduled_pushes (user_id, kind, fire_at) values ('${A}', 'rest_done', now() + interval '2 minutes') on conflict (user_id, kind) do update set fire_at = excluded.fire_at`)));
  await as(A, () => expectOk('A schedules a focus timer', () => db.exec(`insert into public.scheduled_pushes (kind, fire_at) values ('focus_done', now() + interval '5 minutes')`)));
  {
    const rows = await db.query(`select kind from public.scheduled_pushes order by kind`);
    rows.rows.length === 1 && rows.rows[0].kind === 'focus_done' ? ok('the switched-off timer is dropped, the other one is kept') : bad(`scheduled_pushes: ${JSON.stringify(rows.rows)}`);
  }
  await as(A, () => expectOk('A moves the boss to the inbox and switches the focus timer off', () => db.exec(
    `update public.notification_preferences set push_muted_topics = '{achievements,rest_timer,boss,focus_timer}'`)));
  (await one(`select push_state from public.notifications where dedupe_key = 'push-check-4'`)).push_state === 'skipped'
    ? ok('a waiting push of a type that was just switched off is taken back') : bad('pending boss row should become skipped');
  (await count(`select count(*) from public.scheduled_pushes`)) === 0 ? ok('a scheduled timer that was just switched off is removed') : bad('focus timer should be deleted');
  await as(A, () => expectOk('A switches everything back on', () => db.exec(`update public.notification_preferences set push_muted_topics = '{}'`)));
  await db.exec(`insert into public.notifications (user_id, kind, dedupe_key) values ('${A}', 'badge_earned', 'push-check-5')`);
  (await one(`select push_state from public.notifications where dedupe_key = 'push-check-5'`)).push_state === 'pending'
    ? ok('a type switched back to push is queued again') : bad('badge_earned should be pending again');
  await as(A, () => expectOk('A mutes achievements completely', () => db.exec(`update public.notification_preferences set muted_topics = '{achievements}'`)));
  (await one(`select push_state from public.notifications where dedupe_key = 'push-check-5'`)).push_state === 'skipped'
    ? ok('muting a type takes its waiting push back as well') : bad('muted topic: pending row should become skipped');
  await db.exec(`delete from public.notification_preferences where user_id = '${A}'; delete from public.push_subscriptions; delete from public.scheduled_pushes`);
  await db.exec(`delete from public.notifications where dedupe_key like 'push-check-%'`);
}

// ----------------------------------------------------------------- own accent colour (UI-05)
{
  const accentOf = (uid) => one(`select accent from public.profiles where user_id = '${uid}'`);
  (await accentOf(A)).accent === null ? ok('a new account has no colour of its own') : bad('accent is not null by default');
  await as(A, async () => {
    await expectOk('A picks a palette', () => db.exec(`update public.profiles set accent = 'violet' where user_id = '${A}'`));
    await db.exec(`update public.profiles set accent = 'pink' where user_id = '${B}'`);
    await expectErr('A saves a colour in a wrong format', () => db.exec(`update public.profiles set accent = '#12G' where user_id = '${A}'`), /profiles_accent_format/);
  });
  (await accentOf(B)).accent === null ? ok('A cannot change the colour of B') : bad('A changed the colour of B');
  await as(B, async () => {
    await expectOk('B picks a colour by hand', () => db.exec(`update public.profiles set accent = '#B146C2' where user_id = '${B}'`));
    (await count(`select count(*) from public.profiles where user_id = '${A}'`)) === 0 ? ok('B cannot read the colour of A') : bad('B reads the profile of A');
  });
  (await accentOf(A)).accent === 'violet' && (await accentOf(B)).accent === '#B146C2' ? ok('A and B keep their own colours') : bad('colours of A and B are mixed up');
  await as(A, () => expectOk('A goes back to the default', () => db.exec(`update public.profiles set accent = null where user_id = '${A}'`)));
  await as(null, () => expectErr('anon cannot change a colour', () => db.exec(`update public.profiles set accent = 'blue'`), /permission denied/));
  await db.exec(`update public.profiles set accent = null`);
}

// ----------------------------------------------------------------- body scans (HLT-15)
{
  const sheet = (cols, vals) => `insert into public.body_scans (measured_at, local_date, device_brand, device_model, weight_kg${cols}) values ('2026-10-04T00:10:00Z', '2026-10-04', 'InBody', '270', 77.2${vals})`;
  await as(A, async () => {
    await expectOk('A saves a body report of a past date', () => db.exec(sheet(', body_fat_mass_kg, body_fat_pct', ', 19.6, 25.4')));
    await expectErr('A saves the same report twice', () => db.exec(sheet('', '')), /body_scans_sheet_unique/);
    await expectErr('A saves an impossible body fat', () => db.exec(`insert into public.body_scans (measured_at, local_date, device_brand, weight_kg, body_fat_pct) values (now(), current_date, 'InBody', 77, 95)`), /check constraint/);
    await expectErr('A saves a report for B', () => db.exec(`insert into public.body_scans (user_id, measured_at, local_date, device_brand, weight_kg) values ('${B}', now(), current_date, 'InBody', 77)`), /row-level security/);
    await expectOk('A notes where a report was measured', () => db.exec(`update public.body_scans set place = 'Phòng chính', conditions = '{"creatine": "no"}'`));
    await expectErr('A saves an empty place', () => db.exec(`update public.body_scans set place = '  '`), /body_scans_place_check/);
    const exported = await one(`select public.export_my_data()::text as t`);
    exported.t.includes('body_scans') ? ok('the data export includes body reports') : bad('export_my_data misses body_scans');
  });
  await as(B, async () => {
    (await count(`select count(*) from public.body_scans`)) === 0 ? ok('B cannot read the body reports of A') : bad('B reads body reports of A');
    await db.exec(`delete from public.body_scans`);
  });
  await as(null, () => expectErr('anon cannot read body reports', () => db.exec(`select * from public.body_scans`), /permission denied/));
  (await count(`select count(*) from public.body_scans`)) === 1 ? ok('B cannot delete the body reports of A') : bad('B deleted a body report of A');
  await as(A, () => expectOk('A deletes the report', () => db.exec(`delete from public.body_scans`)));
}

// Shared by the blocks below.
const is = (cond, msg, got) => (cond ? ok(msg) : bad(`${msg}: ${JSON.stringify(got)}`));
async function asService(fn) {
  await db.exec('set role service_role');
  try { return await fn(); } finally { await db.exec('reset role'); }
}

// ----------------------------------------------------------------- late logging (OPS-01, COA-01)
{
  const D0 = payload.local_date; // closed above
  const stateOf = (uid) => one(`select xp::int, level, streak, best_streak, shields, shield_fragments, boss_wins, last_closed_date::text from public.coach_state where user_id = $1`, [uid]);
  const recompute = (p) => asService(async () => (await one(`select public.apply_recompute_days($1::jsonb) as r`, [JSON.stringify(p)])).r);
  const before = await stateOf(A);
  const base = { last_closed_date: before.last_closed_date, xp: before.xp, streak: before.streak, shields: before.shields, shield_fragments: before.shield_fragments };
  const state = { ...payload.state, xp: 150, level: 2, streak: 2, best_streak: 2, shields: 2, boss_wins: 1 };
  const score = { nutrition_pts: 57, sleep_pts: 20, training_pts: 0, water_pts: 14, tasks_pts: 0, weight_pts: 5, total: 96, result: 'excellent', shield_used: false, breakdown: { xp_gained: 150 } };
  const boss = { week_start: '2026-11-09', hits: 4, won_on: '2026-11-13', reward: { shieldFragments: 1 } };
  const day = { local_date: D0, summary: { kcal_in: 2100, protein_g: 130, water_ml: 2500, wake_time: '06:30' }, score, stats: [{ stat: 'sleep', value: 70 }], quests_completed: ['drink_water'] };
  const full = { user_id: A, base, days: [day], bosses: [boss], ledger: [{ delta_shields: 1, delta_fragments: 0, reason: 'refund', local_date: D0 }], badges: ['first_excellent_day', 'nope'], state };
  await db.exec(`insert into public.quests (user_id, local_date, code) values ('${A}', '${D0}', 'drink_water')`);

  await as(A, () => expectErr('A cannot recompute days', () => db.exec(`select public.apply_recompute_days('{}'::jsonb)`), /permission denied/));
  await as(null, () => expectErr('anon cannot recompute days', () => db.exec(`select public.apply_recompute_days('{}'::jsonb)`), /permission denied/));
  await expectErr('a payload without the state it starts from', () => recompute({ user_id: A, state }), /are required/);
  is((await recompute({ ...full, base: { ...base, xp: base.xp + 1 } })) === false && JSON.stringify(await stateOf(A)) === JSON.stringify(before), 'another state in the meantime: false, nothing written', await stateOf(A));
  await expectErr('a day that is not closed', () => recompute({ ...full, days: [day, { local_date: '2020-01-01', summary: null, score: null }] }), /2020-01-01 is not closed/);
  is((await one(`select total from public.daily_scores where user_id = $1 and local_date = $2`, [A, D0])).total === 88, 'after that error the other days are not written either');

  is((await recompute(full)) === true, 'apply_recompute_days → true');
  const row = await one(`select s.total, s.result, s.nutrition_pts, d.kcal_in::int as kcal, d.wake_time::text as wake, (select string_agg(stat || '=' || value::int, ',') from public.stat_snapshots t where t.user_id = s.user_id and t.local_date = s.local_date) as stats,
    (select completed_at is not null from public.quests q where q.user_id = s.user_id and q.local_date = s.local_date) as quest from public.daily_scores s join public.daily_summaries d using (user_id, local_date) where s.user_id = $1 and s.local_date = $2`, [A, D0]);
  is(row.total === 96 && row.result === 'excellent' && row.nutrition_pts === 57 && row.kcal === 2100 && row.wake === '06:30:00' && row.quest, 'score, summary and quest of the day follow (more than 40 points for one pillar)', row);
  is(row.stats === 'sleep=70', 'stats without data any more are removed', row.stats);
  is((await count(`select count(*) from public.shield_ledger where user_id = $1 and reason = 'refund' and local_date = $2`, [A, D0])) === 1, 'the refund is in the shield ledger');
  is((await count(`select count(*) from public.user_badges where user_id = $1`, [A])) === 1, 'a badge is never given twice, an unknown one is ignored');
  const up = await stateOf(A);
  is(up.xp === 150 && up.level === 2 && up.streak === 2 && up.shields === 2 && up.boss_wins === 1, 'coach_state follows', up);
  is((await recompute(full)) === false, 'the same payload again: false');

  const lower = { ...full, base: { ...base, xp: 150, streak: 2, shields: 2 }, days: [{ ...day, summary: null, stats: undefined, score: { ...score, nutrition_pts: 0, total: 0, result: 'incomplete' } }], bosses: [{ ...boss, hits: 0, won_on: null }], ledger: [], state: { ...state, xp: 10, level: 1, streak: 0, best_streak: 0, shields: 1, boss_wins: 0 } };
  is((await recompute(lower)) === true, 'a day can become incomplete');
  const down = await stateOf(A);
  is(down.xp === 150 && down.level === 2 && down.best_streak === 2 && down.boss_wins === 1, 'XP, level, best streak and boss wins never go down', down);
  is(down.streak === 0 && down.shields === 1, 'streak and shields are what the recompute says', down);
  const b = await one(`select hits, won_at is not null as won from public.boss_battles where user_id = $1`, [A]);
  is(b.hits === 4 && b.won, 'boss hits never go down, a win stays', b);
  is((await count(`select count(*) from public.stat_snapshots where user_id = $1 and local_date = $2`, [A, D0])) === 1, 'a day without stats in the payload keeps them');
  await expectErr('an unknown result is refused', () => db.exec(`update public.daily_scores set result = 'nope'`), /daily_scores_result_check/);
  await as(B, async () => is((await db.query(`update public.daily_scores set total = 1 returning 1`).catch((e) => e)).message?.includes('permission denied'), 'B cannot write scores'));

  // Averages: not logged is not zero.
  await db.exec(`insert into public.daily_summaries (user_id, local_date, kcal_in, protein_g, water_ml) values ('${C}', '2026-11-02', 2000, 100, 0), ('${C}', '2026-11-03', 0, 0, 1500)`);
  for (const view of ['weekly_summaries', 'monthly_summaries', 'yearly_summaries']) {
    const v = await one(`select days, avg_kcal_in::int as kcal, avg_protein_g::int as protein, avg_water_ml::int as water from public.${view} where user_id = $1`, [C]);
    is(v.days === 2 && v.kcal === 2000 && v.protein === 100 && v.water === 1500, `${view}: a day that was not logged is left out`, v);
  }
}

// ----------------------------------------------------------------- intake_series (PRG-02)
{
  await as(C, async () => {
    const meal = async (date, items) => {
      const { id } = await one(`insert into public.meal_entries (user_id, local_date, meal_slot, source) values ('${C}', '${date}', 'lunch', 'text') returning id`);
      await db.exec(`insert into public.meal_items (meal_entry_id, user_id, name, kcal, protein_g, carb_g, fat_g, sugar_g) select '${id}', '${C}', 'x', v.* from (values ${items}) as v`);
    };
    await meal('2026-11-02', '(500, 20.5, 60, 10, 5), (300, 10, 40, 5, 0)');
    await meal('2026-11-02', '(700, 30, 80, 20, 10)');
    await meal('2026-11-08', '(1000, 50, 100, 30, 20)');
    await meal('2026-11-09', '(400, 15, 50, 10, 5)');
    await db.exec(`insert into public.meal_entries (user_id, local_date, meal_slot, source) values ('${C}', '2026-11-04', 'snack', 'text')`); // no dishes
    const series = async (bucket, from = '2026-11-01', to = '2026-11-30') =>
      (await db.query(`select period_start::text as p, days, kcal::int as kcal, protein_g::float as protein from public.intake_series('${from}', '${to}', '${bucket}')`)).rows.map((r) => [r.p, r.days, r.kcal, r.protein].join(' '));
    const day = await series('day');
    is(day.join('; ') === '2026-11-02 1 1500 60.5; 2026-11-08 1 1000 50; 2026-11-09 1 400 15', 'intake_series by day: sums, days without food are left out', day);
    const week = await series('week');
    is(week.join('; ') === '2026-11-02 2 2500 110.5; 2026-11-09 1 400 15', 'by week: Monday to Sunday, with the number of days', week);
    is((await series('month')).join('; ') === '2026-11-01 3 2900 125.5' && (await series('year')).join('; ') === '2026-01-01 3 2900 125.5', 'by month and year');
    is((await series('day', '2026-11-03', '2026-11-08')).length === 1, 'both ends of the range are included');
    await expectErr('an unknown bucket', () => series('hour'), /bucket must be/);
    // C is a friend of A and may read the meal A shared today, but it is not what C ate.
    const foreign = await count(`select count(*) from public.meal_entries where user_id = '${A}'`);
    const own = await series('day', '2026-12-01', '2100-01-01');
    is(foreign === 1 && own.length === 0, "a friend's shared meal is not counted", { foreign, own });
  });
  await as(null, () => expectErr('anon cannot call intake_series', () => db.exec(`select * from public.intake_series('2026-11-01', '2026-11-30')`), /permission denied/));
}

// ----------------------------------------------------------------- personal records (WRK-07)
{
  const [bench, squat] = (await db.query(`select id from public.exercises order by slug limit 2`)).rows.map((r) => r.id);
  const replace = (exercises, rows) => asService(async () => (await one(`select public.replace_personal_records($1, $2::uuid[], $3::jsonb) as n`, [A, exercises, JSON.stringify(rows)])).n);
  const rec = (exercise_id, kind, value, is_first = false) => ({ exercise_id, kind, value, set_log_id: null, achieved_at: '2026-11-10T11:00:00Z', is_first });
  const stored = async () => (await db.query(`select e.id = $2 as bench, kind, value::float as value, is_first from public.personal_records r join public.exercises e on e.id = r.exercise_id where user_id = $1 order by 1, 2, 3`, [A, bench])).rows
    .map((r) => `${r.bench ? 'bench' : 'squat'} ${r.kind} ${r.value}${r.is_first ? ' first' : ''}`).join('; ');
  await db.exec(`insert into public.personal_records (user_id, exercise_id, kind, value) values ('${A}', '${bench}', 'progression_level', 3), ('${B}', '${bench}', 'max_load', 40)`);

  is((await replace([bench, squat], [rec(bench, 'max_load', 60, true), rec(bench, 'max_load', 65), rec(squat, 'max_reps', 12, true)])) === 3, 'replace_personal_records returns the number of rows');
  is((await replace([bench], [rec(bench, 'max_load', 62.5, true), rec(squat, 'max_reps', 99), rec(bench, 'progression_level', 9)])) === 1, 'only the named exercises, never a progression level');
  is((await stored()) === 'squat max_reps 12 first; bench max_load 62.5 first; bench progression_level 3', 'old rows of the exercise are replaced, the others stay', await stored());
  is((await replace([], [rec(bench, 'max_load', 1)])) === 0 && (await count(`select count(*) from public.personal_records where user_id = $1`, [A])) === 3, 'no exercise named: nothing happens');
  is((await count(`select count(*) from public.personal_records where user_id = $1`, [B])) === 1, 'the records of B stay');
  await as(A, async () => {
    is((await count(`select count(*) from public.personal_records`)) === 3, 'A reads only own records');
    await expectErr('A cannot replace records', () => db.exec(`select public.replace_personal_records('${A}', '{}', '[]')`), /permission denied/);
    await expectErr('A cannot write a record', () => db.exec(`insert into public.personal_records (user_id, exercise_id, kind, value) values ('${A}', '${bench}', 'max_load', 500)`), /permission denied/);
  });
  await as(null, () => expectErr('anon cannot replace records', () => db.exec(`select public.replace_personal_records('${A}', '{}', '[]')`), /permission denied/));
}

// ----------------------------------------------------------------- weekly review of the daily burn (HLT-03)
{
  const review = (uid, date, status, proposed = null) => asService(async () => (await one(`insert into public.tdee_reviews (user_id, review_date, status, tdee_current_kcal, tdee_estimated_kcal, margin_kcal, tdee_proposed_kcal)
    values ('${uid}', '${date}', '${status}', 2400, 2200, 120, ${proposed}) returning id`)).id);
  const mine = await review(A, '2026-12-06', 'proposed', 2250);
  const other = await review(B, '2026-12-06', 'proposed', 2250);
  const plain = await review(A, '2026-11-29', 'no_change');
  await expectErr('a second review of the same Sunday', () => review(A, '2026-12-06', 'no_change'), /tdee_reviews_one_per_day/);
  await expectErr('a proposal without a number', () => review(A, '2026-12-13', 'proposed'), /tdee_reviews_proposal_check/);
  await expectErr('a number without a proposal', () => review(A, '2026-12-13', 'held', 2250), /tdee_reviews_proposal_check/);
  await expectErr('a decision without its time', () => db.exec(`update public.tdee_reviews set decision = 'accepted' where id = '${mine}'`), /tdee_reviews_decided_check/);

  const decide = async (id, decision) => (await one(`select public.decide_tdee_review('${id}', '${decision}') as r`)).r;
  await as(null, async () => {
    await expectErr('anon cannot read reviews', () => db.exec(`select * from public.tdee_reviews`), /permission denied/);
    await expectErr('anon cannot decide', () => decide(mine, 'accepted'), /permission denied/);
  });
  await as(B, async () => is((await decide(mine, 'declined')) === false, 'B cannot decide the proposal of A'));
  await as(A, async () => {
    is((await count(`select count(*) from public.tdee_reviews`)) === 2, 'A reads only own reviews');
    await expectErr('A cannot write a review', () => db.exec(`insert into public.tdee_reviews (user_id, review_date, status, tdee_current_kcal) values ('${A}', '2026-12-20', 'no_change', 2400)`), /permission denied/);
    await expectErr('A cannot change a review', () => db.exec(`update public.tdee_reviews set tdee_proposed_kcal = 4000`), /permission denied/);
    await expectErr('A cannot delete a review', () => db.exec(`delete from public.tdee_reviews`), /permission denied/);
    await expectErr('an unknown decision', () => decide(mine, 'maybe'), /must be accepted, declined or undo/);
    is((await decide(plain, 'accepted')) === false, 'only a proposal can be decided');
    is((await decide(mine, 'declined')) === true && (await decide(mine, 'accepted')) === false, 'A decides once');
    const r = await one(`select decision, decided_at is not null as at from public.tdee_reviews where id = '${mine}'`);
    is(r.decision === 'declined' && r.at, 'the first decision stays', r);
    is((await count(`select count(*) from public.nutrition_targets where reason <> 'manual'`)) === 0, 'deciding changes no target');
    const exported = (await one(`select public.export_my_data()::text as t`)).t;
    is(exported.includes('tdee_reviews') && exported.includes('usage_events'), 'the data export includes reviews and usage events');
  });
  is((await one(`select decision from public.tdee_reviews where id = '${other}'`)).decision === null, 'the proposal of B stays open');
  await expectOk('the two new notification kinds are accepted', () => db.exec(`insert into public.notifications (user_id, kind, dedupe_key) values ('${A}', 'tdee_proposed', 'review-1'), ('${A}', 'intake_check', 'review-2')`));
  const topics = await one(`select private.notification_topic('tdee_proposed') as a, private.notification_topic('intake_check') as b`);
  is(topics.a === 'weekly' && topics.b === 'meal', 'their topics are weekly and meal', topics);
}

// ----------------------------------------------------------------- usage events (ADM-02)
{
  const event = (cols, vals) => db.exec(`insert into public.usage_events (${cols}) values (${vals})`);
  await as(A, async () => {
    await expectOk('A records an opened screen', () => event('kind, name, app_version', `'screen', '(tabs)/workout/[sessionId]', '1.2.0+abc'`));
    await expectOk('A records an error with its first line', () => event('kind, name, detail', `'error', 'nutrition/index', 'TypeError: x is undefined'`));
    await expectErr('A cannot record an event for B', () => event('user_id, kind, name', `'${B}', 'screen', 'today'`), /row-level security/);
    await expectErr('a name with a space', () => event('kind, name', `'screen', 'bún chả'`), /usage_events_name_check/);
    await expectErr('a detail on a screen event', () => event('kind, name, detail', `'screen', 'today', 'weight 70'`), /usage_events_detail_errors_check/);
    await expectErr('a detail that is too long', () => event('kind, name, detail', `'error', 'today', '${'x'.repeat(301)}'`), /usage_events_detail_check/);
    await expectErr('an unknown kind', () => event('kind, name', `'click', 'today'`), /usage_events_kind_check/);
    await expectErr('A cannot change an event', () => db.exec(`update public.usage_events set name = 'x'`), /permission denied/);
    await expectErr('A cannot delete an event', () => db.exec(`delete from public.usage_events`), /permission denied/);
    is((await count(`select count(*) from public.usage_events`)) === 2, 'A reads own events');
  });
  await as(B, async () => is((await count(`select count(*) from public.usage_events`)) === 0, 'B cannot read the events of A'));
  await as(null, () => expectErr('anon cannot record an event', () => event('kind, name', `'screen', 'today'`), /permission denied/));
  await db.exec(`update public.usage_events set created_at = now() - interval '181 days' where kind = 'screen'`);
  await asService(() => db.exec(`delete from public.usage_events where created_at < now() - interval '180 days'`));
  is((await count(`select count(*) from public.usage_events`)) === 1, 'the service role deletes old events');
}

// ----------------------------------------------------------------- notes and their reminders
const VN = 'Asia/Ho_Chi_Minh';
const NY = 'America/New_York';
/** Rows written past the triggers, as if time had gone by. */
async function backdate(sql) {
  await db.exec('set session_replication_role = replica');
  try { await db.exec(sql); } finally { await db.exec('set session_replication_role = origin'); }
}
{
  const id = (n) => `eeeeeeee-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const clock = async (n, tz) => (await one(`select to_char(remind_at at time zone '${tz}', 'YYYY-MM-DD HH24:MI') as at from public.notes where id = '${id(n)}'`)).at;
  const day = async (uid, plus) => (await one(`select (private.user_today('${uid}') + ${plus})::text as d`)).d;
  const note = (n, cols, vals) => db.exec(`insert into public.notes (id, title${cols && ', '}${cols}) values ('${id(n)}', ${vals})`);
  const state = (n) => one(`select remind_at is not null as at, reminded_at is not null as reminded, title from public.notes where id = '${id(n)}'`);
  const queue = () => asService(async () => Number((await one('select public.queue_note_reminders() as n')).n));
  const inbox = async (n) => (await db.query(`select user_id, params, link, dedupe_key, push_state from public.notifications where kind = 'note_reminder' and params->>'note_id' = '${id(n)}'`)).rows;
  const due = (n, ago) => backdate(`update public.notes set remind_at = now() - interval '${ago}' where id = '${id(n)}'`);
  const workDue = async () => (await one('select private.push_work_due() as d')).d;

  await db.exec(`update public.profiles set timezone = '${VN}' where user_id = '${A}'; update public.profiles set timezone = '${NY}' where user_id = '${B}'`);
  const [d1, d2] = [await day(A, 1), await day(A, 2)];
  const b2 = await day(B, 2);

  await as(A, async () => {
    await expectOk('A writes a note with its own id', () => note(1, 'due_date, due_time, remind_before_min', `'  Mua sữa cho con \n', '${d2}', '08:00', 0`));
    await note(2, 'due_date, due_time, remind_before_min', `'Họp', '${d2}', '20:30', 30`);
    await note(3, 'due_date, due_time, remind_before_min', `'Đi khám', '${d2}', '09:15', 1440`);
    await note(4, 'due_date, remind_before_min', `'Đóng tiền điện', '${d2}', 0`);
    await note(5, 'due_date, remind_before_min', `'Sinh nhật mẹ', '${d2}', 1440`);
    await note(6, 'due_date, due_time', `'Không nhắc', '${d2}', '08:00'`);
    await note(7, '', `'Ý tưởng'`);
    await note(8, 'due_date, remind_before_min', `'Hôm qua', '${await day(A, -1)}', 0`);
    await expectOk('300 characters fit', () => note(9, '', `'${'đ'.repeat(300)}'`));
    await expectErr('301 do not', () => note(10, '', `'${'đ'.repeat(301)}'`), /notes_title_check/);
    await expectErr('a title of spaces', () => note(10, '', `' \t \n '`), /notes_title_check/);
    await expectErr('a time without a date', () => note(10, 'due_time', `'x', '08:00'`), /notes_due_time_check/);
    await expectErr('the hour 24', () => note(10, 'due_date, due_time', `'x', '${d2}', '24:00'`), /notes_due_time_check/);
    await expectErr('a reminder without a date', () => note(10, 'remind_before_min', `'x', 0`), /notes_remind_before_min_check/);
    await expectErr('a reminder of 15 minutes', () => note(10, 'due_date, remind_before_min', `'x', '${d2}', 15`), /notes_remind_before_min_check/);
    // Postgres writes the detail of an error to its log.
    const refused = await note(10, 'due_time', `'chuyện riêng', '08:00'`).then(() => null, (e) => [e.message, e.detail, e.where, e.internalQuery]);
    is(refused && !JSON.stringify(refused).includes('riêng'), 'the error of a refused note does not quote it', refused);
  });
  is((await state(1)).title === 'Mua sữa cho con', 'the title is stored without the spaces around it', await state(1));
  is((await clock(1, VN)) === `${d2} 08:00`, 'at the time of the note', await clock(1, VN));
  is((await clock(2, VN)) === `${d2} 20:00`, '30 minutes before', await clock(2, VN));
  is((await clock(3, VN)) === `${d1} 09:15`, 'one day before', await clock(3, VN));
  is((await clock(4, VN)) === `${d2} 08:00` && (await clock(5, VN)) === `${d1} 08:00`, 'a note without a time is reminded at 08:00', [await clock(4, VN), await clock(5, VN)]);
  is((await clock(6, VN)) === null && (await clock(7, VN)) === null && (await clock(8, VN)) === null, 'no reminder: none asked, no date, a day that is over');
  await as(B, () => note(20, 'due_date, due_time, remind_before_min', `'Call home', '${b2}', '08:00', 10`));
  is((await clock(20, NY)) === `${b2} 07:50`, 'New York: 10 minutes before 08:00 on its own clock', await clock(20, NY));
  const apart = (await one(`select extract(epoch from (b.remind_at + interval '10 minutes') - (a.due_date + a.due_time) at time zone '${VN}') / 3600 - 24 * (b.due_date - a.due_date) as h from public.notes a, public.notes b where a.id = '${id(1)}' and b.id = '${id(20)}'`)).h;
  is([11, 12].includes(Number(apart)), '08:00 in New York is 11 or 12 hours after 08:00 in Vietnam', apart);

  // The moment has passed, the note has not.
  const soon = await one(`select to_char(t, 'YYYY-MM-DD') as d, to_char(t, 'HH24:MI') as h from (select date_trunc('minute', now() at time zone '${VN}') + interval '5 minutes' as t) s`);
  await as(A, () => note(11, 'due_date, due_time, remind_before_min', `'Sắp tới', '${soon.d}', '${soon.h}', 60`));
  is((await clock(11, VN)) === `${soon.d} ${soon.h}`, 'a lead that has passed: at the time of the note', await clock(11, VN));

  await as(A, async () => {
    for (const col of ['remind_at', 'reminded_at', 'updated_at']) {
      await expectErr(`A cannot insert ${col}`, () => note(10, col, `'x', now()`), /permission denied/);
      await expectErr(`A cannot update ${col}`, () => db.exec(`update public.notes set ${col} = now()`), /permission denied/);
    }
    await expectErr('A cannot write a note for B', () => note(10, 'user_id', `'x', '${B}'`), /permission denied/);
    await expectErr('A cannot give a note to B', () => db.exec(`update public.notes set user_id = '${B}'`), /permission denied/);
    await expectErr('A cannot change an id', () => db.exec(`update public.notes set id = gen_random_uuid()`), /permission denied/);
    await expectErr('A cannot run the queue', () => db.exec('select public.queue_note_reminders()'), /permission denied/);
    is((await count('select count(*) from public.notes')) === 10, 'A reads own notes');
    await db.exec(`insert into public.notes (id, title) values ('${id(1)}', 'Lần gửi lại') on conflict (id) do nothing`);
    await db.exec(`delete from public.notes where id = '${id(7)}'`);
    await expectOk('undo puts a deleted note back', () => note(7, 'created_at', `'Ý tưởng', now() - interval '3 days'`));
  });
  is((await state(1)).title === 'Mua sữa cho con', 'sending a note twice changes nothing', await state(1));
  await as(B, async () => {
    is((await count('select count(*) from public.notes')) === 1, 'B reads only own notes');
    const changed = (await db.query(`update public.notes set title = 'x' where id = '${id(1)}' returning id`)).rows.length;
    const gone = (await db.query(`delete from public.notes where id = '${id(1)}' returning id`)).rows.length;
    is(changed === 0 && gone === 0, 'B cannot change or delete a note of A');
  });
  await as(null, async () => {
    await expectErr('anon cannot read notes', () => db.query('select * from public.notes'), /permission denied/);
    await expectErr('anon cannot write notes', () => note(10, '', `'x'`), /permission denied/);
    await expectErr('anon cannot run the queue', () => db.exec('select public.queue_note_reminders()'), /permission denied/);
  });

  // The queue. A has a phone.
  await as(A, () => db.exec(`select public.register_push_subscription('https://web.push.apple.com/Notes', '${'B' + 'a'.repeat(86)}', '${'b'.repeat(22)}', 'https://aurafit-cxp.pages.dev', 'ios', 'notes')`));
  await db.exec(`update public.notifications set push_state = 'skipped' where push_state = 'pending'; delete from public.scheduled_pushes`);
  is((await workDue()) === false && (await queue()) === 0, 'nothing is due: no work, nothing queued');
  await due(1, '1 minute');
  is((await workDue()) === true, 'a due note wakes send-push up');
  is((await queue()) === 1, 'the due note is queued');
  const [first] = await inbox(1);
  is(first?.user_id === A && first.link === '/notes' && first.push_state === 'pending' && /^note:[0-9a-f-]{36}:[0-9]{10}$/.test(first.dedupe_key), 'its notification goes to A and to the phone', first);
  is(JSON.stringify(Object.entries(first.params).sort()) === JSON.stringify(Object.entries({ note_id: id(1), title: 'Mua sữa cho con', time: '08:00', date: d2, today: false }).sort()), 'with the title, time and date of the note', first.params);
  is((await workDue()) === true, 'the pending push is work');
  await db.exec(`update public.notifications set push_state = 'sent' where push_state = 'pending'`);
  is((await queue()) === 0 && (await workDue()) === false && (await inbox(1)).length === 1, 'the next run finds nothing');
  await as(A, () => db.exec(`update public.notes set title = 'Mua 2 hộp sữa', due_date = '${d2}', due_time = '08:00', remind_before_min = 0 where id = '${id(1)}'; update public.notes set done_at = now() where id = '${id(1)}'; update public.notes set done_at = null where id = '${id(1)}'`));
  is((await state(1)).reminded && (await queue()) === 0, 'another title, a tick and taking it back do not remind again', await state(1));
  await as(A, () => db.exec(`update public.notes set due_time = '09:00' where id = '${id(1)}'`));
  is(!(await state(1)).reminded && (await clock(1, VN)) === `${d2} 09:00`, 'another time does', await state(1));
  await due(1, '2 minutes');
  is((await queue()) === 1 && (await inbox(1)).length === 2, 'and gives its own notification');

  await db.exec(`update public.notifications set push_state = 'sent' where push_state = 'pending'`);
  await due(2, '1 minute');
  await as(A, () => db.exec(`update public.notes set done_at = now() where id = '${id(2)}'`));
  is((await workDue()) === false && (await queue()) === 0 && (await inbox(2)).length === 0, 'a note that is done is not reminded');
  await backdate(`update public.notes set due_date = '${await day(A, -1)}' where id = '${id(2)}'`);
  await as(A, () => db.exec(`update public.notes set done_at = null where id = '${id(2)}'`));
  is(!(await state(2)).at && (await queue()) === 0, 'reopened after its time: no late reminder', await state(2));

  await due(3, '3 hours 1 minute');
  await due(4, '2 hours 59 minutes');
  is((await queue()) === 1 && (await inbox(3)).length === 0 && (await inbox(4)).length === 1, 'more than 3 hours late is dropped, less is sent');
  is((await state(3)).reminded, 'the dropped one is done with', await state(3));
  is((await inbox(4))[0].params.time === null, 'a note without a time has no time in its notification');

  await as(A, () => expectOk('A switches note reminders off', () => db.exec(`insert into public.notification_preferences (user_id, muted_topics) values ('${A}', '{notes}') on conflict (user_id) do update set muted_topics = excluded.muted_topics`)));
  await due(5, '1 minute');
  is((await queue()) === 0 && (await inbox(5)).length === 0 && (await state(5)).reminded, 'switched off: marked, no notification');
  await as(A, () => expectOk('A keeps them in the inbox only', () => db.exec(`update public.notification_preferences set muted_topics = '{}', push_muted_topics = '{notes}' where user_id = '${A}'`)));
  await backdate(`update public.notes set remind_at = now() - interval '1 minute', due_date = private.user_today('${A}'), title = repeat('đ', 300) where id = '${id(9)}'`);
  is((await queue()) === 1, 'inbox only: still queued');
  const [long] = await inbox(9);
  is(long.push_state === 'skipped' && [...long.params.title].length === 120 && long.params.today === true, 'but not pushed; a long title is cut at 120', long);
  await db.exec(`update public.notification_preferences set push_muted_topics = '{}' where user_id = '${A}'`);
  await backdate(`update public.notes set remind_at = now() - interval '10 minutes', due_date = private.user_today('${A}') - 1, due_time = '23:55' where id = '${id(6)}'`);
  await queue();
  is((await inbox(6))[0]?.params.today === true, 'a note of late yesterday is not announced for tomorrow', await inbox(6));

  // Another time zone.
  await as(A, () => note(12, 'due_date, due_time, remind_before_min', `'Gọi về nhà', '${d2}', '07:00', 10`));
  await as(A, () => db.exec(`update public.profiles set timezone = 'Asia/Tokyo' where user_id = '${A}'`));
  is((await clock(12, 'Asia/Tokyo')) === `${d2} 06:50`, 'the reminder follows the clock of the new time zone', await clock(12, 'Asia/Tokyo'));
  is((await state(5)).reminded && (await state(3)).reminded, 'reminders that are over stay over');
  await db.exec(`update public.profiles set timezone = '${VN}' where user_id = '${A}'; update public.profiles set timezone = '${VN}' where user_id = '${B}'`);
  is((await clock(12, VN)) === `${d2} 06:50` && (await clock(20, VN)) === `${b2} 07:50`, 'and back');

  const kinds = await one(`select private.notification_topic('note_reminder') as a, private.notification_topic('weekly_meeting') as b`);
  is(kinds.a === 'notes' && kinds.b === 'weekly', 'topics of the two new kinds', kinds);
  await expectOk('the kind weekly_meeting is accepted', () => db.exec(`insert into public.notifications (user_id, kind, link, dedupe_key) values ('${A}', 'weekly_meeting', '/plan/meeting', 'weekly_meeting:2026-12-21')`));
  await as(A, () => expectErr('the app cannot create a note reminder itself', () => db.exec(`insert into public.notifications (user_id, kind, dedupe_key) values ('${A}', 'note_reminder', 'x')`), /row-level security/));
}

// ----------------------------------------------------------------- weekly tasks, meetings, day marks, feeling
{
  const MON = '2026-12-21';
  const TASKS = '[{"code": "protein_days", "target": 5}, {"code": "bedtime", "target": 5, "atMin": 1395}]';
  const FACTS = '{"loggedDays": 6}';
  const plan = (tasks = TASKS, week = MON, source = 'edit') => db.exec(`insert into public.weekly_plans (week_start, tasks, source) values ('${week}', '${tasks}', '${source}')`);
  const meeting = (more = {}) => {
    const row = { week_start: MON, choice: 'keep', facts: FACTS, ...more };
    return db.exec(`insert into public.weekly_meetings (${Object.keys(row).join(', ')}) values (${Object.values(row).map((v) => (v === null ? 'null' : `'${v}'`)).join(', ')})`);
  };
  const mark = (value = 'skip', date = MON) => db.exec(`insert into public.intake_day_marks (local_date, mark) values ('${date}', '${value}')`);
  const TABLES = ['weekly_plans', 'weekly_meetings', 'intake_day_marks'];

  await as(A, async () => {
    await expectOk('A saves the tasks of a week', () => plan());
    await expectOk('and changes them (upsert)', () => db.exec(`insert into public.weekly_plans (user_id, week_start, tasks, source) values ('${A}', '${MON}', '[{"code": "walk_20", "target": 4}]', 'meeting') on conflict (user_id, week_start) do update set user_id = excluded.user_id, week_start = excluded.week_start, tasks = excluded.tasks, source = excluded.source`));
    await expectErr('a week that starts on a Tuesday', () => plan(TASKS, '2026-12-22'), /weekly_plans_monday_check/);
    await expectErr('no task', () => plan('[]', '2026-12-28'), /weekly_plans_tasks_check/);
    await expectErr('five tasks', () => plan(JSON.stringify(Array(5).fill({ code: 'x', target: 1 })), '2026-12-28'), /weekly_plans_tasks_check/);
    await expectErr('tasks that are no list', () => plan('{"code": "x"}', '2026-12-28'), /weekly_plans_tasks_check/);
    await expectErr('tasks that are too long', () => plan(JSON.stringify([{ code: 'x'.repeat(1000) }]), '2026-12-28'), /weekly_plans_tasks_check/);
    await expectErr('an unknown source', () => plan(TASKS, '2026-12-28', 'server'), /weekly_plans_source_check/);

    await expectOk('A finishes a meeting', () => meeting({ finding: 'sleep_kcal', finding_answer: 'yes' }));
    await expectOk('and does it again (upsert)', () => db.exec(`insert into public.weekly_meetings (user_id, week_start, choice) values ('${A}', '${MON}', 'lighter') on conflict (user_id, week_start) do update set user_id = excluded.user_id, week_start = excluded.week_start, choice = excluded.choice`));
    await expectOk('a meeting without a finding', () => meeting({ week_start: '2026-12-14', choice: 'thin', finding: null, finding_answer: null }));
    await expectErr('a meeting on a Sunday', () => meeting({ week_start: '2026-12-20' }), /weekly_meetings_monday_check/);
    await expectErr('an unknown choice', () => meeting({ week_start: '2026-12-28', choice: 'quit' }), /weekly_meetings_choice_check/);
    await expectErr('an unknown finding', () => meeting({ week_start: '2026-12-28', finding: 'moon' }), /weekly_meetings_finding_check/);
    await expectErr('an unknown answer', () => meeting({ week_start: '2026-12-28', finding_answer: 'maybe' }), /weekly_meetings_finding_answer_check/);
    await expectErr('facts that are no object', () => meeting({ week_start: '2026-12-28', facts: '[]' }), /weekly_meetings_facts_check/);
    await expectErr('facts over 4 KB', () => meeting({ week_start: '2026-12-28', facts: JSON.stringify({ x: 'y'.repeat(4096) }) }), /weekly_meetings_facts_check/);

    await expectOk('A leaves a day out', () => mark());
    await expectOk('and changes the mark (upsert)', () => db.exec(`insert into public.intake_day_marks (user_id, local_date, mark) values ('${A}', '${MON}', 'complete') on conflict (user_id, local_date) do update set user_id = excluded.user_id, local_date = excluded.local_date, mark = excluded.mark`));
    await expectErr('an unknown mark', () => mark('half', '2026-12-22'), /intake_day_marks_mark_check/);
    await expectOk('A marks another day and takes it off', () => db.exec(`insert into public.intake_day_marks (local_date, mark) values ('2026-12-23', 'skip'); delete from public.intake_day_marks where local_date = '2026-12-23'`));

    for (const t of TABLES.slice(0, 2)) await expectErr(`A cannot delete from ${t}`, () => db.exec(`delete from public.${t}`), /permission denied/);
    for (const [t, cols, vals] of [['weekly_plans', 'week_start, tasks, source', `'${MON}', '${TASKS}', 'edit'`], ['weekly_meetings', 'week_start, choice', `'${MON}', 'keep'`], ['intake_day_marks', 'local_date, mark', `'${MON}', 'skip'`]]) {
      await expectErr(`A cannot write ${t} for B`, () => db.exec(`insert into public.${t} (user_id, ${cols}) values ('${B}', ${vals})`), /row-level security/);
      await expectErr(`A cannot give ${t} to B`, () => db.exec(`update public.${t} set user_id = '${B}'`), /row-level security/);
    }

    const exported = (await one('select public.export_my_data() as e')).e;
    is(['notes', ...TABLES].every((t) => exported[t]?.length > 0), 'the data export includes the four tables', Object.keys(exported));
  });
  await as(B, async () => {
    for (const t of TABLES) {
      const seen = await count(`select count(*) from public.${t}`);
      const changed = (await db.query(`update public.${t} set user_id = user_id returning 1`)).rows.length;
      is(seen === 0 && changed === 0, `B cannot read or change ${t} of A`);
    }
    is((await db.query('delete from public.intake_day_marks returning 1')).rows.length === 0, 'B cannot delete a mark of A');
  });
  await as(null, async () => {
    for (const t of TABLES) await expectErr(`anon cannot read ${t}`, () => db.query(`select * from public.${t}`), /permission denied/);
  });
  is((await count(`select count(*) from public.weekly_plans where source = 'meeting' and updated_at >= created_at`)) === 1, 'one row per user and week');

  await as(A, async () => {
    const feel = (value, unit = 'score') => db.exec(`insert into public.health_samples (user_id, type, value, unit, start_at) values ('${A}', 'feeling', ${value}, '${unit}', now())`);
    await expectOk('A saves how the morning feels', async () => { await feel(1); await feel(5); });
    for (const v of [0, 6, 3.5]) await expectErr(`a feeling of ${v}`, () => feel(v), /health_samples_feeling_range_check/);
    await expectErr('a feeling in kg', () => feel(3, 'kg'), /health_samples_type_unit_check/);
    await expectOk('the older types still fit', () => db.exec(`insert into public.health_samples (user_id, type, value, unit, start_at) values ('${A}', 'mood', 4, 'score', now()), ('${A}', 'waist', 80, 'cm', now())`));
  });

  const reviewId = (await asService(() => one(`insert into public.tdee_reviews (user_id, review_date, status, tdee_current_kcal, tdee_proposed_kcal) values ('${A}', '2026-12-27', 'proposed', 2400, 2250) returning id`))).id;
  const decide = async (decision) => (await one(`select public.decide_tdee_review('${reviewId}', '${decision}') as r`)).r;
  const open = async () => (await one(`select decision is null and decided_at is null as o from public.tdee_reviews where id = '${reviewId}'`)).o;
  await as(A, async () => {
    is((await decide('undo')) === false, 'nothing to undo yet');
    is((await decide('accepted')) === true && (await decide('undo')) === true && (await open()), 'an answer can be taken back');
    is((await decide('declined')) === true, 'and given again');
  });
  await as(B, async () => is((await decide('undo')) === false, 'B cannot undo for A'));
  await db.exec(`update public.tdee_reviews set decided_at = now() - interval '23 hours 59 minutes' where id = '${reviewId}'`);
  await as(A, async () => is((await decide('undo')) === true && (await decide('declined')) === true, 'undo just before 24 hours'));
  await db.exec(`update public.tdee_reviews set decided_at = now() - interval '24 hours 1 minute' where id = '${reviewId}'`);
  await as(A, async () => is((await decide('undo')) === false && !(await open()), 'not after 24 hours'));

  // Account deletion takes everything along.
  await as(C, async () => { await db.exec(`insert into public.notes (title) values ('của C')`); await plan(); await meeting(); await mark(); });
  await db.exec(`delete from auth.users where id = '${C}'`);
  const left = await count(`select (select count(*) from public.notes where user_id = '${C}') + (select count(*) from public.weekly_plans where user_id = '${C}') + (select count(*) from public.weekly_meetings where user_id = '${C}') + (select count(*) from public.intake_day_marks where user_id = '${C}')`);
  is(left === 0, 'deleting the account deletes the four tables of C', left);

  for (const f of ['20261229110000_notes.sql', '20261229110100_weekly_rhythm.sql']) {
    await expectOk(`re-run ${f} with rows of the new kinds`, () => db.exec(readFileSync(join(supabaseDir, 'migrations', f), 'utf8')));
  }
  // 20261229100200, run again below, only knows the older kinds.
  await db.exec(`delete from public.notifications where kind in ('note_reminder', 'weekly_meeting')`);
}

// ----------------------------------------------------------------- the migrations of 2026-12-29 again, now with rows
for (const f of readdirSync(join(supabaseDir, 'migrations')).filter((x) => x.startsWith('20261229')).sort()) {
  await expectOk(`re-run ${f}`, () => db.exec(readFileSync(join(supabaseDir, 'migrations', f), 'utf8')));
}

// ----------------------------------------------------------------- forgot to end the workout (20261230090000)
{
  // Again, after the older migrations above restated the older lists: it must be safe to re-run.
  await expectOk('re-run 20261230090000_training_rules.sql', () => db.exec(readFileSync(join(supabaseDir, 'migrations', '20261230090000_training_rules.sql'), 'utf8')));
  await db.exec(`delete from public.scheduled_pushes; delete from public.workout_sessions; delete from public.notification_preferences where user_id = '${A}'`);

  await expectOk('a training config can be published', () => db.exec(`insert into public.app_config_versions (key, version, body) values ('training', 1, '{"remind":true,"remindAfterMin":45,"autoEndHours":3}')`));
  await as(null, async () => {
    const c = (await one(`select public.get_client_config() as c`)).c;
    is(c.training?.version === 1 && c.training.body.remindAfterMin === 45 && 'survey' in c && 'theme' in c, 'get_client_config returns the training rules', c);
  });
  await expectErr('an unknown config key is refused', () => db.exec(`insert into public.app_config_versions (key, version, body) values ('spam', 1, '{}')`), /app_config_versions_key_check/);
  await expectErr('an unknown draft key is refused', () => db.exec(`insert into public.app_config_drafts (key, body) values ('spam', '{}')`), /app_config_drafts_key_check/);

  const idle = `insert into public.scheduled_pushes (user_id, kind, fire_at, params) values ('${A}', 'workout_idle', now() + interval '45 minutes', '{"title":"Pull","minutes":45}') on conflict (user_id, kind) do update set fire_at = excluded.fire_at`;
  const waiting = () => count(`select count(*) from public.scheduled_pushes where kind = 'workout_idle'`);
  await as(A, () => expectOk('A schedules the workout reminder', () => db.exec(idle)));
  await as(A, () => expectErr('params must be an object', () => db.exec(`update public.scheduled_pushes set params = '[]'`), /scheduled_pushes_params_check/));
  await as(A, () => expectErr('params stay small', () => db.exec(`update public.scheduled_pushes set params = jsonb_build_object('title', repeat('x', 600))`), /scheduled_pushes_params_check/));
  await as(A, () => expectOk('A switches the workout reminder off', () => db.exec(`insert into public.notification_preferences (user_id, push_muted_topics) values ('${A}', '{finish_workout}')`)));
  is((await waiting()) === 0, 'switching it off removes the waiting reminder', await waiting());
  await as(A, () => expectOk('A schedules it while it is off (no error)', () => db.exec(idle)));
  is((await waiting()) === 0, 'a switched-off workout reminder is dropped', await waiting());
  await as(A, () => expectOk('A switches it back on', () => db.exec(`update public.notification_preferences set push_muted_topics = '{}'`)));

  // An ended session takes its reminder with it.
  const open = (await one(`insert into public.workout_sessions (user_id, local_date) values ('${A}', current_date) returning id`)).id;
  await as(A, async () => {
    await db.exec(idle);
    await db.exec(`insert into public.scheduled_pushes (kind, fire_at) values ('rest_done', now() + interval '2 minutes')`);
    await db.exec(`update public.workout_sessions set feeling = 4 where id = '${open}'`);
  });
  is((await waiting()) === 1, 'another change of the open session keeps the reminder', await waiting());
  await as(A, () => expectOk('A ends the session', () => db.exec(`update public.workout_sessions set status = 'completed', ended_at = now(), idle_gap_min = 0 where id = '${open}'`)));
  is((await waiting()) === 0, 'ending the session removes the workout reminder', await waiting());
  is((await count(`select count(*) from public.scheduled_pushes where kind = 'rest_done'`)) === 1, 'other timers stay', null);
  await as(A, () => expectErr('idle_gap_min is at most a day', () => db.exec(`update public.workout_sessions set idle_gap_min = 1441 where id = '${open}'`), /workout_sessions_idle_gap_min_check/));

  // admin_training_gaps: minutes after the start of each made-up session.
  await db.exec(`delete from public.scheduled_pushes; delete from public.workout_sessions; insert into public.admin_users (user_id, role) values ('${A}', 'owner') on conflict (user_id) do update set role = 'owner'`);
  const exercise = (await one('select id from public.exercises limit 1')).id;
  const add = async (user, sets, { end = null, gap = null, status = 'completed', later = false, daysAgo = 1 } = {}) => {
    const w = await one(`insert into public.workout_sessions (user_id, local_date, started_at, ended_at, status, logged_later, idle_gap_min)
      select $1::uuid, t::date, t, t + make_interval(mins => $3::int), $4, $5::boolean, $6::int from (select now() - make_interval(days => $2::int) as t) x returning id, started_at`,
      [user, daysAgo, end, status, later, gap]);
    for (const [i, min] of sets.entries()) {
      await db.query(`insert into public.set_logs (user_id, session_id, exercise_id, set_no, completed_at)
        select $1::uuid, $2::uuid, $3::uuid, $4::int, started_at + make_interval(mins => $5::int) from public.workout_sessions where id = $2::uuid`,
        [user, w.id, exercise, i + 1, min]);
    }
  };
  await add(A, [0, 3], { end: 5 });                       // 3
  await add(A, [0, 40], { end: 40 });                     // 40, between two sets
  await add(B, [0], { end: 100 });                        // 100, up to the end
  await add(B, [0, 2], { end: 4, gap: 200 });             // 200, as recorded
  await add(A, [0, 20]);                                  // 20, no end
  await add(A, [0, 50], { end: 25 });                     // 50, an end before the last set splits nothing
  await add(A, [0], { end: 90, later: true });            // logged later: out
  await add(A, [], { end: 90 });                          // no set: out
  await add(A, [0], { end: 90, status: 'cancelled' });    // out
  await add(A, [0], { end: 90, daysAgo: 100 });           // too old: out
  await as(A, async () => {
    const g = (await one('select public.admin_training_gaps() as g')).g;
    const at = Object.fromEntries(g.asked.map((r) => [r.minutes, r.sessions]));
    is(g.sessions === 6 && g.days === 90, 'admin_training_gaps counts the sessions that qualify', g);
    is(g.asked.length === 22 && at[15] === 5 && at[20] === 5 && at[25] === 4 && at[45] === 3 && at[100] === 2 && at[105] === 1 && at[120] === 1,
      'admin_training_gaps counts per threshold', g.asked);
  });
  await as(B, () => expectErr('a non-admin cannot read the training gaps', () => db.query('select public.admin_training_gaps()'), /not_admin/));
  await as(null, () => expectErr('anon cannot read the training gaps', () => db.query('select public.admin_training_gaps()'), /permission denied/));
  await db.exec('delete from public.workout_sessions');
  for (let i = 0; i < 55; i += 1) await add(A, [0], { end: 1 });
  await as(A, async () => {
    const g = (await one('select public.admin_training_gaps() as g')).g;
    is(g.sessions === 50, 'admin_training_gaps looks at the 50 newest', g.sessions);
  });
}

// ----------------------------------------------------------------- types
if (typesOut) {
  const { generateTypes } = await import('./gen-types.mjs');
  const { types, values } = await generateTypes(db);
  const banner = '// GENERATED from supabase/migrations by supabase/scripts/pglite-check (same shape as\n'
    + '// `supabase gen types typescript`). Regenerate with `supabase gen types typescript --linked`\n'
    + '// once a project exists. Do not edit by hand.\n\n';
  writeFileSync(join(typesOut, 'database.types.ts'), banner + types);
  const lines = Object.entries(values).map(([t, colsMap]) => `  ${t}: {\n${Object.entries(colsMap)
    .map(([c, v]) => `    ${/^[a-z_][a-z0-9_]*$/.test(c) ? c : JSON.stringify(c)}: [${v.map((x) => `'${x}'`).join(', ')}],`).join('\n')}\n  },`);
  writeFileSync(join(typesOut, 'values.ts'), `${banner.replace('(same shape as\n// `supabase gen types typescript`)', '').replace('Regenerate with `supabase gen types typescript --linked`\n// once a project exists. ', '')}`
    + '/** Allowed values of `text` columns constrained by CHECK (col IN (...)) – the DB uses text + check instead of enums. */\n'
    + `export const DbValues = {\n${lines.join('\n')}\n} as const;\n\n`
    + 'export type DbValue<\n  T extends keyof typeof DbValues,\n  C extends keyof (typeof DbValues)[T],\n> = (typeof DbValues)[T][C] extends readonly (infer V)[] ? V : never;\n');
  console.log(`Types written to ${typesOut}`);
}

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
