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
│   ├── close-day/              hourly cron: score each user's day at 03:00 local time
│   └── weekly-review/          weekly summary + adaptive TDEE (Sunday ≥ 20:00 local)
└── scripts/
    ├── bundle-functions.mjs    one bundled index.js + deno.json per function → supabase/.deploy/ (gitignored)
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

- Each function has a `deno.json` import map (`@supabase/supabase-js`, `zod`, `@aurafit/db`, and for
  close-day / weekly-review `@aurafit/core` → `../../../packages/core/src/index.ts`) with
  `"unstable": ["sloppy-imports"]` because the TS packages use extensionless imports.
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

### Function contracts

| Function | Auth | Body | Response |
|---|---|---|---|
| `analyze-meal` | user JWT | `{ photo_path: "<uid>/<file>.jpg", meal_slot?, hint?, reanalyze? }` – photo already in bucket `meal-photos` (≤ 4 MB, ~1024 px) | `{ ai_request_id, model, analysis: { is_food, items[], overall_confidence, clarifying_questions[≤3]{ id, question, item_index, options[2–4]{ label, is_default, adjustment{kcal, protein_g, carb_g, fat_g, sugar_g} } }, notes }, totals, low_confidence, quota{used, limit} }`; 429 `quota_exceeded` |
| `analyze-text` | user JWT | `{ text, meal_slot? }` | same as above |
| `close-day` | Bearer Vault `cron_secret` (or `CRON_SECRET` / service role key) | `{ now?, user_id?, max_backfill_days?, limit?, dry_run? }` | counts + per-day outcomes |
| `weekly-review` | user JWT → read-only summary + TDEE preview; cron token → applies `weekly_adjust` targets | `{ now?, dry_run? }` | summary / results |
| `send-push` | cron token → sends queued notifications and due timers; user JWT → only `{ test: true }` for the caller's own devices | cron: `{ now?, limit? }` · user: `{ test: true, endpoint? }` | cron: counts (`sent`, `skipped`, `held`, `timers`) · user: `{ sent }`; 503 `push_not_configured`, 404 `no_subscription` |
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
```

Why hourly: the day closes at **03:00 in each user's timezone** (gamification.md §3). Every run asks
`public.due_close_days()` which (user, date) pairs are due (backfills ≤ 3 days, never before
onboarding) and persists each with `public.apply_close_day()` – one transaction per day, idempotent.
Check runs: `select * from cron.job_run_details order by start_time desc limit 20;`
Manual dry run (SQL editor): `select private.invoke_edge_function('close-day', '{"dry_run":true}'::jsonb);`
then `select status_code, content from net._http_response order by id desc limit 1;`.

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
  else `skipped`. `send-push` (cron, every minute, only when `private.push_work_due()`) claims pending
  rows, writes the text in the user's language (`packages/core/src/notifications/pushText.ts` – no
  health numbers, no streak / level when scores are hidden) and sends it encrypted (RFC 8291 + VAPID,
  `packages/core/src/webpush`, Web Crypto only). The payload is Declarative Web Push JSON, so iOS 18.4+
  shows it without waking the service worker; older systems show it from `public/sw.js`.
- Quiet hours and rest mode: rows wait and go out as **one** summary when quiet hours end; rows older
  than 12 h (reminders: 3 h) are dropped. A device answering 404 / 410 is deleted.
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
  $ select private.invoke_edge_function('send-push', '{"source":"cron"}'::jsonb)
     where private.push_work_due() $);
select cron.schedule('send-reminders-quarter-hourly', '*/15 * * * *',
  $ select private.invoke_edge_function('send-reminders', '{"source":"cron"}'::jsonb)
     where exists (select 1 from public.push_subscriptions) $);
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

close-day has no scoring logic of its own; `close-day/coach-adapter.ts` only maps DB rows ↔ core:

- `buildCoachState`: `coach_state` (incl. `last_closed_date`, `last_streak_lost_date`, `last_monthly_gift`,
  `boss_wins`) + latest `boss_battles` row + `user_badges` + 37-day history rebuilt from
  `daily_scores.breakdown.record` → core `CoachState`.
- `buildCloseDayInput`: facts from `load.ts` → core `CloseDayInput` (`loggedFullDay` = ≥ 2 meals; safety
  floor via `nutrition.bmr` / `safetyFloorKcal`; `free_days.kind` is the free-day request; today's quests,
  quest facts, week plan, PRs of the day).
- `coach.closeDay(state, input)` → `toPayload` → `public.apply_close_day`: pillars after task
  redistribution, `breakdown` {record, detail, events, quests, xp_gained}, state, shield ledger, new badges,
  hard stats, completed quests, next day's quests (`coach.generateDailyQuests`), boss battle.
- weekly-review uses `health.adaptTdee` (+ `nutrition.safetyFloorKcal` for the new kcal target).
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
seed twice (idempotency) and runs ~60 RLS/behaviour assertions (owner isolation, server-only
writes, friend meal visibility, invites, quotas columns, strictness weekly limit, close-day RPCs).

## 8. Security model (summary)

- RLS on every table, default deny; owner policies use `(select auth.uid())`.
- Server-only (owner read, write privileges revoked): `daily_scores`, `coach_state`,
  `shield_ledger`, `stat_snapshots`, `quests`, `boss_battles`, `user_badges`, `daily_summaries`,
  `ai_requests`, `personal_records`, `muscle_recovery`, `duo_streaks`; `nutrition_targets` accepts
  only `manual` rows from clients; `free_days` rows are requests (`quota` / `shield`) resolved by core at close (the shield is spent
  server-side) and become read-only once the day is closed; `coach_settings.photo_quota_per_day`
  is not client-updatable (column grants).
- Catalog (authenticated read-only): `exercises`, `muscle_groups`, `muscles`, `muscle_heads`,
  `equipment`, `exercise_*`, `program_template*`, `task_templates`, `badges`, `barcode_products`.
- Only cross-user exception: friends read `meal_entries` that are `is_shared` and from the owner's
  **today** (+ reactions on them). Friends see `public_profiles` / `public_coach_state` views only.
- Storage: `meal-photos`, `task-photos` private, folder `<user_id>/…`; `exercise-media` public read,
  service-role write.
- RPCs for clients: `find_user_by_username`, `redeem_invite`, `start_duo_streak`. Service-only:
  `due_close_days`, `apply_close_day`.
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

## 9. Deviations from `docs/04-database` (documented in CHANGELOG)

- Added: `task_templates` catalog; `exercises.home_friendly` (from CSV); `set_logs.distance_m`
  (distance exercises); `ai_requests.error`; private bucket `task-photos`; views
  `weekly_/monthly_/yearly_summaries`; RPCs above.
- `exercise_muscle_heads` seed: until `seed/exercise_muscle_heads_v1.csv` exists, every head of a
  region gets the region stimulus (primary 1.0, secondary 0.5) so the region view (max) is unchanged;
  chest heads use the coefficients from muscle-recovery.md §1b.
- Coach, to persist core state: `coach_state.last_closed_date / last_streak_lost_date / last_monthly_gift /
  boss_wins`, `quests.stat` + unique (user, date, code); `daily_scores` pillar columns hold core pillars
  after task redistribution (max 45/23/17/12/10/6); badge catalog = core `BADGES` (24 codes, i18n keys
  `badge.<code>.*`).
- Either side of a friendship may delete it (unfriend); a requester cannot delete a `blocked` row.
- For `measure = time` exercises, template `rep_min/rep_max` are seconds.
- `friendships` from invite links are created directly as `accepted`.
