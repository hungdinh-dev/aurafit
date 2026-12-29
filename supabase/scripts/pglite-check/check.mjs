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
