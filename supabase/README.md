# AuraFit – Supabase backend

Schema, seed data and Edge Functions for the rebuilt app. The spec is `docs/04-database/` (schema,
v1 – workout v1.3) and `docs/03-design/` (AI strategy, quotas). Every table has RLS; scores, XP,
streaks and shields are **server-authoritative** (only the service role / Edge Functions write them).

```text
supabase/
├── config.toml                 CLI config (no secrets)
├── migrations/                 13 migrations, one+ per module, dependency order (+ backfill, follow-ups)
├── seed/
│   ├── build-seed.mjs          CSV + data/*.mjs → 01_catalog.sql, 02_exercises.sql, 03_program_templates.sql
│   ├── data/                   catalog.mjs (groups, 18 muscles, 37 heads, equipment, task templates, badges),
│   │                           program-templates.mjs (7 templates)
│   └── 0*_*.sql                GENERATED, idempotent (upsert / delete+insert)
├── functions/
│   ├── _shared/                cors, http, env, supabase (auth helpers), time, ai/ (AiProvider + Gemini),
│   │                           prompts/meal-analysis.ts
│   ├── analyze-meal/           photo → items, portions, 7 nutrients, confidence, ≤ 3 clarifying questions
│   ├── analyze-text/           text description → same shape
│   ├── close-day/              hourly cron: score each user's day at 03:00 local time, and the 7 days before
│   │                           it again (late entries count); ends forgotten workouts, rebuilds records
│   └── weekly-review/          weekly summary + review of the TDEE, proposes only (Sunday ≥ 20:00 local, or when
│                               the weekly meeting asks); invites to the meeting
└── scripts/
    ├── bundle-functions.mjs    one bundled index.js + deno.json per function → supabase/.deploy/ (gitignored)
    ├── check-close-day.mjs     close-day and weekly-review on made-up rows, no database needed (§7)
    └── pglite-check/           offline SQL validation + Database type generator
```

## 1. Link a project

Requires the [Supabase CLI](https://supabase.com/docs/guides/cli) (Docker only for local `supabase start`).

```bash
supabase login
supabase link --project-ref <project-ref>      # region near VN, e.g. Singapore
```

## 2. Push migrations and seed

```bash
supabase db push                 # applies supabase/migrations/*
supabase db push --include-seed  # + seed/*.sql (config.toml [db.seed]); safe to re-run
```

Alternative for seed only: `psql "$SUPABASE_DB_URL" -f supabase/seed/01_catalog.sql -f supabase/seed/02_exercises.sql -f supabase/seed/03_program_templates.sql`.

After editing `docs/04-database/seed/exercises_v1.csv` or `seed/data/*.mjs`, regenerate:
`node supabase/seed/build-seed.mjs` (validates slugs, 37 heads, 7 templates).

Local stack: `supabase start` then `supabase db reset` (migrations + seed).

## 3. Secrets

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are injected automatically. Set the rest
(template: `functions/.env.example`):

```bash
supabase secrets set GEMINI_API_KEY=... AI_MODEL_FAST=gemini-flash-latest
# optional: AI_MODEL_STRONG, AI_DAILY_PHOTO_LIMIT (15), AI_DAILY_TEXT_LIMIT (50), AI_TIMEOUT_MS,
#           AI_PRICE_INPUT_PER_MTOK (0.5), AI_PRICE_OUTPUT_PER_MTOK (3), AI_PRICES_JSON, AI_PROVIDER (gemini)
```

Or in the dashboard: Edge Functions → Secrets. `CRON_SECRET` is optional: the cron token lives in Vault
(§5) and the functions check it through `public.is_cron_token`.

Use a **paid** Gemini key before real users (launch-plan.md §4, D-047).

Web Push (§5b) needs three more secrets – `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` – and
optionally `PUSH_ALLOWED_ORIGINS`. Without them push is off and everything else works.

## 4. Deploy functions

```bash
supabase functions deploy analyze-meal
supabase functions deploy analyze-text
supabase functions deploy close-day
supabase functions deploy weekly-review
supabase functions deploy send-push
supabase functions deploy send-reminders
supabase functions deploy export-data
supabase functions deploy delete-account
```

- Each function has a `deno.json` import map (`@supabase/supabase-js`, `zod`, `@aurafit/db`,
  `@aurafit/core` → `../../../packages/core/src/index.ts`) with `"unstable": ["sloppy-imports"]` because the
  TS packages use extensionless imports. close-day and weekly-review do not use the `@aurafit/core` entry:
  they take named imports from the core source files they need, because importing the whole package
  makes the bundle too big for one upload (close-day: 200 → 71 KiB).
- `verify_jwt` is set per function in `config.toml`: true for analyze-*, false for close-day /
  weekly-review / send-push / send-reminders (they check `CRON_SECRET` or a user JWT themselves).
- `send-push` and `send-reminders` import `packages/core/src/webpush` and `…/notifications` by relative
  path, so they are part of the same bundle step (`node supabase/scripts/bundle-functions.mjs send-push
  send-reminders`). `close-day` and `weekly-review` need no redeploy for push: a database trigger marks
  the notification rows they write, and the only change in their bundle is three reminder kinds in a
  lookup table of `_shared/notify.ts` that they never write. Their next regular redeploy picks it up.
- **What is deployed** (project `aurafit`; close-day and weekly-review redeployed 15/12/2026, send-push and
  send-reminders first deployed 19/12/2026, export-data and
  delete-account 23/12/2026; its daily purge cron `delete-account-purge-daily` runs at 20:40 UTC since 23/12/2026): the bundle from
  `node supabase/scripts/bundle-functions.mjs` – one minified `index.js` per function (packages/core and
  packages/db inlined, only `zod` / `@supabase/supabase-js` stay external) plus a `deno.json` with those two
  imports. It was uploaded through the Supabase MCP `deploy_edge_function` (entrypoint `index.js`,
  import map `deno.json`, `verify_jwt` as in `config.toml`), because no Supabase CLI login was available.
  Redeploy after changing a function, packages/core or packages/db: rebundle, then upload
  `supabase/.deploy/<name>/`. With the CLI logged in, do **not** run `supabase functions deploy` on the source
  folders: the hosted bundler cannot resolve the extensionless imports in packages/core and fails with
  "Module not found …/packages/core/src/nutrition". Instead copy `supabase/.deploy/<name>/` into
  `<tmp>/supabase/functions/<name>/`, write a `<tmp>/supabase/config.toml` with `[functions.<name>]`
  `verify_jwt`, `entrypoint = "./functions/<name>/index.js"` and `import_map = "./functions/<name>/deno.json"`,
  then run `supabase functions deploy <name> --use-api --remote=<ref>` from `<tmp>`.
- **Waiting for release (written 29/12/2026, nothing applied or deployed yet):**
  1. Migrations `20261229100000`, `…100100`, `…100200`, `…100300`, `…110000`, `…110100`, in this order. The
     functions that are live now keep working on them.
  2. `send-push`: rings for notes and knows the texts of the four new notification kinds. The build that is
     live skips every waiting notification of a user when the newest one is of a kind it does not know. It
     also runs without the notes migration, so it may go first.
  3. `close-day` and `weekly-review`. The first night scores the last 7 days of every user again. Without
     `…110100` weekly-review does all it did before: no day marks, no invitations to the weekly meeting.
  4. Once, for the older history: the full run in §5.
  5. The web app last: its screens for notes and the week read the new tables.

### Function contracts

| Function | Auth | Body | Response |
|---|---|---|---|
| `analyze-meal` | user JWT | `{ photo_path: "<uid>/<file>.jpg", meal_slot?, hint?, reanalyze? }` – photo already in bucket `meal-photos` (≤ 4 MB, ~1024 px) | `{ ai_request_id, model, analysis: { is_food, items[], overall_confidence, clarifying_questions[≤3]{ id, question, item_index, options[2–4]{ label, is_default, adjustment{kcal, protein_g, carb_g, fat_g, sugar_g} } }, notes }, totals, low_confidence, quota{used, limit} }`; 429 `quota_exceeded` |
| `analyze-text` | user JWT | `{ text, meal_slot? }` | same as above |
| `close-day` | Bearer Vault `cron_secret` (or `CRON_SECRET` / service role key) | `{ now?, user_id?, max_backfill_days? (1–14, default 3), limit?, recompute_days? (7–400, default 7), dry_run? }` | counts (`applied`, `state_changed`, `failed`, `days_recomputed`, `sessions_ended`, `records_rebuilt`…) + per-day outcomes; a dry run returns everything it would write |
| `weekly-review` | user JWT → read-only: weekly summary + latest stored review; user JWT with `action: "review"` → works out the review of the week that ended on `week_end` again (that Sunday to Wednesday, by the clock of the server) and stores it unless it has an answer; cron token → stores one `tdee_reviews` row per user and Sunday, and invites to the weekly meeting when there is no proposal. It only proposes: the target changes when the user accepts | user: `{}` or `{ action: "review", week_end: "YYYY-MM-DD" }` · cron: `{ now?, dry_run? }` | user: `{ summary, tdee_review }` · review: `{ tdee_review }` (null = no target with a known TDEE), 400 `invalid_week_end`, 400 `outside_review_window` · cron: `{ processed, dry_run, results[] }`, `meeting: true` = invited |
| `send-push` | cron token → turns due note reminders into notifications, sends queued notifications and due timers; user JWT → only `{ test: true }` for the caller's own devices | cron: `{ now?, limit? }` · user: `{ test: true, endpoint? }` | cron: `{ configured, notes, inbox: { pushed, held_quiet, expired, … }, timers }` · user: `{ sent }`; 503 `push_not_configured`, 404 `no_subscription` |
| `send-reminders` | cron token only | `{ now?, user_id?, dry_run? }` | counts + reminders written per user |

The app saves the confirmed meal itself (`meal_entries` + `meal_items` with `ai_request_id`);
clarifying answers are applied on the device (no second AI call, D-014). "Phân tích lại" =
`reanalyze: true` → `AI_MODEL_STRONG` if set. Quota = min(`AI_DAILY_PHOTO_LIMIT`,
`coach_settings.photo_quota_per_day`), counted from `ai_requests` (status `ok`) since local midnight.

## 5. Schedule close-day (pg_cron + pg_net + Vault)

The migration enables `pg_cron` / `pg_net` and creates `private.invoke_edge_function(name, body)`,
which reads two Vault secrets. Run once per environment in the SQL editor (values are NOT in git).
The cron token is generated inside the database and never leaves it; close-day / weekly-review accept it
via `public.is_cron_token` (migration `20261116020000`), so it does not have to be copied anywhere:

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret');

select cron.schedule('close-day-hourly', '5 * * * *',
  $$ select private.invoke_edge_function('close-day', '{"source":"cron"}'::jsonb) $$);
select cron.schedule('weekly-review-hourly-sunday', '15 * * * 0,1',
  $$ select private.invoke_edge_function('weekly-review', '{"source":"cron"}'::jsonb) $$);
-- Keeps the sign-in history to the 90 days the app promises (03:20 in Viet Nam). Plain SQL, no Edge Function.
select cron.schedule('auth-events-cleanup-daily', '20 20 * * *',
  $$ select private.cleanup_auth_events() $$);
```

Why hourly: the day closes at **03:00 in each user's timezone** (gamification.md §3). Every run asks
`public.due_close_days()` which (user, date) pairs are due (backfills ≤ 3 days, never before
onboarding). For each of them it first scores the 7 days before again from the raw data, so what was
logged late counts (`public.apply_recompute_days()`), then persists the day itself with
`public.apply_close_day()` – one transaction each, and running it again changes nothing.
Check runs: `select * from cron.job_run_details order by start_time desc limit 20;`
Manual dry run (SQL editor): `select private.invoke_edge_function('close-day', '{"dry_run":true}'::jsonb);`
then `select status_code, content from net._http_response order by id desc limit 1;`.
Full run over the whole history (after a rule changed, or once after the release of 29/12/2026): the same call
with `{"recompute_days":400,"dry_run":true}`, then without `dry_run`. It also rebuilds every personal record,
takes nothing back that was given (XP, shields, badges) and notifies nobody.
Capacity: a function gets 2 s of CPU (<https://supabase.com/docs/guides/functions/limits>). Measured on the
bundle (29/12/2026, development machine): 12 ms per user and night with a few weeks of training, 35 ms with a
year, so about 50 to 150 users per run. Whoever is left stays due and the next hourly run goes on. A full run
starts from the first user every time and needs about 0.5 s per user with 400 days: with long histories call
it once per user (`"user_id"`).

**State of project `aurafit` (13/12/2026):** the project was rebuilt on 10/12 and this section was
not re-run, so close-day never ran and Progress showed no data until 13/12. On 13/12 `cron_secret` was
created, both jobs were scheduled, a close-day dry run returned 200, and a manual run with
`max_backfill_days: 5` closed 10–12/12 for every user (8 days applied, 0 failed).
**After any rebuild or new environment, re-run this section** and check `select count(*) from cron.job;` is 2.

## 5b. Web Push (NTF-03, migration `20261219000000_web_push.sql`)

Push for the installed web app (iPhone / iPad from iOS 16.4 on the Home Screen, Android, desktop). It
does **not** go through the App Store: no Apple Developer account, no APNs certificate, no review. The
only setup is one VAPID key pair that this project makes itself.

**How it works**

- A device registers through `public.register_push_subscription` (endpoint, keys, the origin it was
  installed from). `push_subscriptions` has no client access at all; endpoints are limited to the push
  services of Apple, Google, Mozilla and Microsoft (`private.is_push_endpoint`).
- Every row in `notifications` gets `push_state` from a trigger: `pending` when its user has a device,
  else `skipped`. `send-push` (cron, every minute, only when `private.push_work_due()`) first calls
  `public.queue_note_reminders()` (notes whose time has come → `notifications`), then claims pending
  rows, writes the text in the user's language (`packages/core/src/notifications/pushText.ts` – no
  health numbers, no streak / level when scores are hidden) and sends it encrypted (RFC 8291 + VAPID,
  `packages/core/src/webpush`, Web Crypto only). The payload is Declarative Web Push JSON, so iOS 18.4+
  shows it without waking the service worker; older systems show it from `public/sw.js`.
- Quiet hours: rows wait and go out as **one** summary when quiet hours end; rows older than 12 h
  (reminders: 3 h) are dropped. A device answering 404 / 410 is deleted.
- `note_reminder` is the exception (`isExactTimeKind`): the user chose that minute, so it is pushed in
  quiet hours and rest mode too, one push per note, with high urgency, and it does not count towards the
  daily reminder cap. `muted_topics` / `push_muted_topics` (`notes`) still apply.
- `send-reminders` (cron, every 15 minutes) writes the lunch, water and weigh-in reminders for users who
  have a device, with the same rules the app uses while it is open (`dueReminders`, daily cap, muted
  topics), so they arrive when the app is closed.
- Timers (rest between sets, focus session): the app upserts `scheduled_pushes` (one row per user and
  kind); `send-push` picks up timers ending within the next minute, waits until the exact second and
  pushes with a short TTL. The app takes the row back when the timer is cancelled or ends while the app
  is in front.

**Set up once per environment** (the values are NOT in git):

```bash
node supabase/scripts/generate-vapid-keys.mjs --out ../vapid.env   # a file outside the repo
supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@your-domain
# optional: PUSH_ALLOWED_ORIGINS=https://aurafit-cxp.pages.dev
```

Then set the **public** key as `EXPO_PUBLIC_VAPID_PUBLIC_KEY` in `apps/mobile/.env` and in Cloudflare Pages
(Production and Preview) and rebuild the web app. Deploy `send-push` and `send-reminders` (§4), then schedule:

```sql
select cron.schedule('send-push-minutely', '* * * * *',
  $$ select private.invoke_edge_function('send-push', '{"source":"cron"}'::jsonb)
     where private.push_work_due() $$);
select cron.schedule('send-reminders-quarter-hourly', '*/15 * * * *',
  $$ select private.invoke_edge_function('send-reminders', '{"source":"cron"}'::jsonb)
     where exists (select 1 from public.push_subscriptions) $$);
```

Both jobs skip the HTTP call while nobody has a device or nothing is queued. Check a run with
`select status_code, content from net._http_response order by id desc limit 1;`. Dry run of the
reminders: `select private.invoke_edge_function('send-reminders', '{"dry_run":true}'::jsonb);`.

Things to know:

- A push subscription belongs to the **origin** the app was installed from. Moving the app to another
  domain means every device registers again (the app does it at its next start, after the user allowed
  notifications on the new origin).
- Replacing the VAPID pair has the same effect.
- Timer pushes are best effort: cron ticks once a minute and the push services add their own delay, so a
  rest-timer push can be a few seconds late.
- **State of project `aurafit` (19/12/2026):** the server side is on. The migration is applied (recorded
  as `20261219054401 web_push`), `send-push` and `send-reminders` are deployed (version 1, the uploaded
  files compared byte for byte with `supabase/.deploy/`), the VAPID secrets are set (`send-push` answers
  `"configured": true`) and both cron jobs are scheduled (`select jobname, schedule from cron.job` shows 4).
  Checked on the live database in a rolled-back transaction: registering a device, the client cannot read
  `push_subscriptions`, an unknown push host is refused, a new notification becomes `pending`, a timer more
  than 6 hours away is refused. Calls without credentials get 401. `EXPO_PUBLIC_VAPID_PUBLIC_KEY`
  is set in Cloudflare Pages (found in the Preview build of the push branch, equal to the generated public
  key). First real push: 19/12/2026 13:26 (UTC+7), the "Send test" button on an iPhone with iOS 18.7, app
  installed from the branch preview – delivered and shown as a banner. Not tried yet: the notification on
  the lock screen and a tap on it, the server reminders, the rest / focus timer pushes, Android and desktop.
- **A channel per type (NTF-02, `20261219100000_notification_channels.sql`, applied 19/12/2026 as
  `20261219065739 notification_channels`):** `notification_preferences.push_muted_topics` lists the
  topics that stay in the inbox without a push, plus `rest_timer` / `focus_timer` for the two timer
  pushes. The database decides, the Edge Functions are unchanged: the insert trigger on `notifications`
  sets `push_state = 'skipped'` for such a topic, a trigger on `scheduled_pushes` drops a timer that is
  switched off (no error), and changing the preferences takes back rows that were already waiting.

### Coach logic (`@aurafit/core`)

close-day has no scoring logic of its own. `load.ts` reads all rows of a window at once, `build.ts` (pure)
turns them into the facts of a day, `coach-adapter.ts` (pure) maps DB rows ↔ core, `index.ts` stores:

- `buildDay(rows, date)`: the facts of one day with the numbers the app shows. Sleep target (by age), water
  target (last weigh-in), weight trend, training calendar (moved, busy, swapped days) and safety floor come
  from the core functions the app uses; the score input only from `coach.dayScoreData`. The water target is
  higher on a training day (`workout.isTrainingDay`): a finished workout, a day with a session on the
  program's calendar, or, without a program, a gym day of the newest survey.
- `buildCoachState`: `coach_state` (incl. `last_closed_date`, `last_streak_lost_date`, `last_monthly_gift`,
  `boss_wins`) + latest `boss_battles` row + `user_badges` + 37-day history rebuilt from
  `daily_scores.breakdown.record` → core `CoachState`.
- `recomputeWindow`: the closed days D−7 … D−1 → `coach.recomputeDays` → `public.apply_recompute_days`. What
  was due on a day stays as its first closing saw it (`coach.withStoredPlan`), what was done is read again.
- `closeLoadedDay`: the day D, from the state the recompute returned → `coach.closeDay` →
  `public.apply_close_day`: pillars after sharing out what was not logged, `breakdown` (keys:
  `docs/04-database/05-coach.md`), state, shield ledger, new badges, hard stats, completed quests, next day's
  quests (`coach.generateDailyQuests`), boss battle.
- `sessions.ts` ends workouts nobody ended (`workout.autoEndSession`); `records.ts` rebuilds
  `personal_records` from the sets (`workout.buildPersonalRecords`).
- weekly-review: `adaptive.ts` (pure) picks the days and the target to learn from, `health.reviewTdee` does the
  rest. The last 8 days are read from the log (late entries), older ones from `daily_summaries`;
  `intake_day_marks` leaves a day out or confirms a light one. The result is one `tdee_reviews` row per user
  and Sunday, a proposal at most: the server never writes a target. When the user accepts, the app saves
  the new target (`reason = 'manual'`) and answers with `decide_tdee_review()`; `undo` within 24 h opens
  the proposal again, and the app puts the old target back.
- Not wired yet (passed as unknown): hardcore "arm a shield" (`shieldArmed`, needs a column),
  `strengthTrendPct`, `bodyProgressScore`, `weightMilestone`, `beatLastSession`.

## 6. Database types

`packages/db` (`@aurafit/db`) exports `Database` in the exact `supabase gen types` shape, plus
`DbValues` (allowed values of every `text + check` column). With a linked project:

```bash
supabase gen types typescript --linked --schema public > packages/db/src/database.types.ts
```

The current file comes from the live project (`generate_typescript_types`, migrations up to
`20261116020000`). Regenerate it after every migration. Without a project, `scripts/pglite-check/gen-types.mjs`
(§7) produces the same shape from the migrations. Typecheck: `npx tsc --noEmit -p packages/db/tsconfig.json`.

## 7. Validate without Supabase (PGlite)

```bash
cp -r supabase/scripts/pglite-check <scratch dir outside the repo> && cd <scratch dir>
npm init -y && npm i @electric-sql/pglite
node check.mjs <repo>/supabase --types <repo>/packages/db/src
```

It stubs `auth` (users, `uid()`, `role()`), `storage` (buckets, objects, `foldername()`) and the
`anon` / `authenticated` / `service_role` roles, skips pg_cron/pg_net, applies all migrations, the
seed twice (idempotency) and runs over 300 RLS/behaviour assertions (owner isolation, server-only
writes, friend meal visibility, invites, quotas columns, strictness weekly limit, close-day RPCs, late
logging, records, TDEE reviews, usage events, notes and their reminders, weekly tasks and meetings). Three catalog counts fail since the exercise library grew
(915 exercises, 13 kinds of equipment; the script still expects 90 and 9).

The scoring side needs no database:

```bash
node supabase/scripts/check-close-day.mjs
```

It bundles the pure parts of close-day and weekly-review and runs them on made-up rows: late meals, days
without food, forgotten workouts, moved training days, rows from before the release, a second run that
changes nothing, the same targets as the app; for weekly-review late entries, day marks and which target
and days it learns from.

## 8. Security model (summary)

- RLS on every table, default deny; owner policies use `(select auth.uid())`.
- Server-only (owner read, write privileges revoked): `daily_scores`, `coach_state`,
  `shield_ledger`, `stat_snapshots`, `quests`, `boss_battles`, `user_badges`, `daily_summaries`,
  `ai_requests`, `personal_records`, `muscle_recovery`, `duo_streaks`, `tdee_reviews`; `nutrition_targets` accepts
  only `manual` rows from clients; `free_days` rows are requests (`quota` / `shield`) resolved by core at close (the shield is spent
  server-side) and become read-only once the day is closed; `coach_settings.photo_quota_per_day`
  is not client-updatable (column grants).
- Catalog (authenticated read-only): `exercises`, `muscle_groups`, `muscles`, `muscle_heads`,
  `equipment`, `exercise_*`, `program_template*`, `task_templates`, `badges`, `barcode_products`.
- Only cross-user exception: friends read `meal_entries` that are `is_shared` and from the owner's
  **today** (+ reactions on them). Friends see `public_profiles` / `public_coach_state` views only.
- Storage: `meal-photos`, `task-photos` private, folder `<user_id>/…`; `exercise-media` public read,
  service-role write.
- RPCs for clients: `find_user_by_username`, `redeem_invite`, `start_duo_streak`, `intake_series` (own meals
  only), `decide_tdee_review` (own proposal: one answer, taken back within 24 h). Service-only:
  `due_close_days`, `apply_close_day`, `apply_recompute_days`, `replace_personal_records`,
  `queue_note_reminders`.
- `notes`: owner only, column grants. `remind_at` and `reminded_at` belong to the server (trigger, queue).
  Notes are private text: functions log error codes and messages, never the `details` of an error.
- `weekly_plans`, `weekly_meetings` (no delete), `intake_day_marks`: owner only. Nothing the server scores
  reads them.
- `usage_events`: owner insert + select, no update or delete; route patterns and fixed codes only.
- Admin (`20261211020000_admin_config_survey.sql`): `admin_users`, `app_config_versions`,
  `app_config_drafts`, `admin_audit_log` have no client access at all. Clients read the live survey /
  theme through `get_client_config()` (anon too: the survey runs before sign-up). Admins use
  `admin_whoami`, `admin_get_config`, `admin_save_draft`, `admin_discard_draft`,
  `admin_publish_config`, `admin_rollback_config` (security definer, role checked inside;
  publish / rollback also need a sign-in within 15 minutes → `reauth_required`). Every admin write
  goes to `admin_audit_log`. Grant a role in the SQL editor (never in a migration, it would put an
  email in git):
  `insert into public.admin_users (user_id, role) select id, 'owner' from auth.users where lower(email) = lower('<email>') on conflict (user_id) do update set role = excluded.role;`
- `survey_responses`: entry survey / redo-plan answers, owner insert + select (column grants).
- Admin pages (`20261229130000_admin_pages.sql`): `admin_overview`, `admin_ai_usage`,
  `admin_system_health`, `admin_feedback_list`, `admin_feedback_update`, `admin_users_list`,
  `admin_sign_ins`, `admin_audit_list` (security definer, role checked inside, execute for
  `authenticated` only). Counts, masked e-mails and `u_xxxx` codes only, never health data; feedback text
  is the exception. `feedback_handling` has no client access and no `user_id` column, so the data export
  never includes internal notes. User searches and feedback updates are audit-logged without the searched
  or note text. Cron and `net` are read only where those schemas exist.

## 9. Deviations from `docs/04-database` (documented in CHANGELOG)

- Added: `task_templates` catalog; `exercises.home_friendly` (from CSV); `set_logs.distance_m`
  (distance exercises); `ai_requests.error`; private bucket `task-photos`; views
  `weekly_/monthly_/yearly_summaries`; RPCs above.
- `exercise_muscle_heads` seed: until `seed/exercise_muscle_heads_v1.csv` exists, every head of a
  region gets the region stimulus (primary 1.0, secondary 0.5) so the region view (max) is unchanged;
  chest heads use the coefficients from muscle-recovery.md §1b.
- Coach, to persist core state: `coach_state.last_closed_date / last_streak_lost_date / last_monthly_gift /
  boss_wins`, `quests.stat` + unique (user, date, code); `daily_scores` pillar columns hold core pillars
  after sharing out what was not logged (one pillar can hold up to 100); badge catalog = core `BADGES` (24 codes, i18n keys
  `badge.<code>.*`).
- Either side of a friendship may delete it (unfriend); a requester cannot delete a `blocked` row.
- For `measure = time` exercises, template `rep_min/rep_max` are seconds.
- `friendships` from invite links are created directly as `accepted`.
