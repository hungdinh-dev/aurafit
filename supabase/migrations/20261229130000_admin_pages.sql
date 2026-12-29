-- =============================================================================
-- Admin pages, group A (29/12/2026): overview (ADM-02), AI (ADM-12), system health (ADM-17),
-- feedback inbox (ADM-16), users (ADM-03, list only), sign-ins (ADM-06), audit log (ADM-07).
-- Spec: docs/01-discovery/research/03-admin-quan-tri.md.
--
--   1. feedback_handling     status and internal note of one feedback message. A table of its own,
--                            without a user_id column, so export_my_data() does not hand the note
--                            to the person who wrote the feedback. No client access.
--   2. private helpers       user code, masked e-mail, admin name, range check, days in
--                            Asia/Ho_Chi_Minh, active days, one feedback item.
--   3. admin_* RPCs          security definer, role checked first (private.require_admin of
--                            20261211020000). All return jsonb.
--
-- What these pages never return: health data, food names, note text, photos, full e-mail
-- addresses. Counts only; the feedback text is the exception (people sent it to us).
-- "Day" = calendar day in Asia/Ho_Chi_Minh. Unknown = null, never 0.
-- Active day (our own rule) = the person wrote at least one row that day: meal_entries,
-- health_samples, workout_sessions (status <> 'cancelled') or task_logs, by local_date.
--
-- cron and net exist only on a Supabase project: admin_overview and admin_system_health look them
-- up with to_regclass() and read them with dynamic SQL.
-- Re-running is safe ("if not exists", "or replace").
-- =============================================================================

-- 1. feedback_handling ----------------------------------------------------------
create table if not exists public.feedback_handling (
  feedback_id uuid primary key references public.feedback (id) on delete cascade,
  status      text not null default 'new' check (status in ('new', 'in_progress', 'done')),
  note        text check (char_length(note) <= 500),
  handled_by  uuid references auth.users (id) on delete set null,
  handled_at  timestamptz not null default now()
);
comment on table public.feedback_handling is
  'ADM-16: status and internal note of a feedback message. No row = new. Read and written by admin_feedback_list / admin_feedback_update only.';

alter table public.feedback_handling enable row level security;
revoke all on public.feedback_handling from anon, authenticated;
grant select, insert, update, delete on public.feedback_handling to service_role;

-- Indexes for the date ranges that cross all users.
create index if not exists ai_requests_created_idx on public.ai_requests (created_at);
create index if not exists meal_entries_local_date_idx on public.meal_entries (local_date);
create index if not exists health_samples_local_date_idx on public.health_samples (local_date);
create index if not exists workout_sessions_local_date_idx on public.workout_sessions (local_date);
create index if not exists task_logs_local_date_idx on public.task_logs (local_date);
create index if not exists notifications_created_idx on public.notifications (created_at);

-- 2. Private helpers ------------------------------------------------------------
create or replace function private.user_code(p_user_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'u_' || right(p_user_id::text, 4);
$$;

-- name@example.com → n•••@example.com
create or replace function private.mask_email(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_email is null or p_email = '' then null
    else left(p_email, 1) || '•••@' || split_part(p_email, '@', 2)
  end;
$$;

-- Display name of an admin, 'Admin' when empty, null when there is nobody.
create or replace function private.admin_name(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_user_id is null then null else coalesce(
    (select nullif(p.display_name, '') from public.profiles p where p.user_id = p_user_id), 'Admin') end;
$$;

create or replace function private.vn_date(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select (p_at at time zone 'Asia/Ho_Chi_Minh')::date;
$$;

create or replace function private.vn_midnight(p_day date)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select p_day::timestamp at time zone 'Asia/Ho_Chi_Minh';
$$;

-- First day of a range of 7, 30 or 90 days that ends today (both included).
create or replace function private.range_from(p_days integer)
returns date
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_days is null or p_days not in (7, 30, 90) then
    raise exception 'invalid_range' using errcode = '22023';
  end if;
  return private.vn_date(now()) - (p_days - 1);
end;
$$;

-- One row per person and active day between the two dates.
create or replace function private.active_days(p_from date, p_to date)
returns table (user_id uuid, local_date date)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, m.local_date from public.meal_entries m where m.local_date between p_from and p_to
  union
  select h.user_id, h.local_date from public.health_samples h where h.local_date between p_from and p_to
  union
  select w.user_id, w.local_date from public.workout_sessions w
   where w.local_date between p_from and p_to and w.status <> 'cancelled'
  union
  select t.user_id, t.local_date from public.task_logs t where t.local_date between p_from and p_to;
$$;

-- Accounts whose latest choice for usage statistics is "yes".
create or replace function private.analytics_consenting()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from (
    select distinct on (c.user_id) c.granted
      from public.consent_records c
     where c.purpose = 'analytics'
     order by c.user_id, c.created_at desc
  ) latest
  where latest.granted;
$$;

-- One feedback message as the inbox shows it; null when the id is unknown.
create or replace function private.feedback_item(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', f.id, 'kind', f.kind, 'body', f.body, 'dish_name', f.dish_name,
    'has_meal', f.meal_entry_id is not null,
    'app_version', f.app_version, 'platform', f.platform, 'locale', f.locale, 'created_at', f.created_at,
    'status', coalesce(h.status, 'new'), 'note', h.note, 'handled_at', h.handled_at,
    'handled_by', case when h.feedback_id is null then null
                       else coalesce(private.admin_name(h.handled_by), 'Admin') end,
    'user_code', private.user_code(f.user_id),
    'email_masked', private.mask_email(u.email::text))
  from public.feedback f
  left join public.feedback_handling h on h.feedback_id = f.id
  left join auth.users u on u.id = f.user_id
  where f.id = p_id;
$$;

revoke all on function private.user_code(uuid) from public, anon, authenticated;
revoke all on function private.mask_email(text) from public, anon, authenticated;
revoke all on function private.admin_name(uuid) from public, anon, authenticated;
revoke all on function private.vn_date(timestamptz) from public, anon, authenticated;
revoke all on function private.vn_midnight(date) from public, anon, authenticated;
revoke all on function private.range_from(integer) from public, anon, authenticated;
revoke all on function private.active_days(date, date) from public, anon, authenticated;
revoke all on function private.analytics_consenting() from public, anon, authenticated;
revoke all on function private.feedback_item(uuid) from public, anon, authenticated;

-- 3. RPCs -----------------------------------------------------------------------

-- Overview (ADM-02).
create or replace function public.admin_overview(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role        text := private.require_admin(array['owner', 'admin', 'analyst', 'support']);
  v_from        date := private.range_from(p_days);
  v_to          date := private.vn_date(now());
  v_since       timestamptz := private.vn_midnight(v_from);
  v_cron_failed bigint;
  v_out         jsonb;
begin
  if to_regclass('cron.job_run_details') is not null then
    execute $q$select count(*) from cron.job_run_details
               where status = 'failed' and start_time >= now() - interval '24 hours'$q$
      into v_cron_failed;
  end if;

  with active as materialized (
    select a.user_id, a.local_date from private.active_days(v_from, v_to) a
  ), meals as materialized (
    select m.user_id, m.local_date, m.source from public.meal_entries m
     where m.local_date between v_from and v_to
  ), days as (
    select g::date as day from generate_series(v_from::timestamp, v_to::timestamp, interval '1 day') g
  )
  select jsonb_build_object(
    'from', v_from,
    'to', v_to,
    'generated_at', now(),
    'accounts', jsonb_build_object(
      'total', (select count(*) from auth.users),
      'new', (select count(*) from auth.users u where u.created_at >= v_since)),
    'active', jsonb_build_object(
      'today', (select count(distinct a.user_id) from active a where a.local_date = v_to),
      'week', (select count(distinct a.user_id) from active a where a.local_date >= v_to - 6),
      'period', (select count(distinct a.user_id) from active a),
      'by_day', (select jsonb_agg(jsonb_build_object(
                          'date', d.day,
                          'users', (select count(*) from active a where a.local_date = d.day),
                          'meals', (select count(*) from meals m where m.local_date = d.day))
                        order by d.day)
                   from days d)),
    'meals', jsonb_build_object(
      'total', (select count(*) from meals),
      'per_active_day', (select round(count(*)::numeric / nullif(count(distinct (m.user_id, m.local_date)), 0), 2)
                           from meals m),
      'by_source', (select jsonb_build_object(
                             'photo', count(*) filter (where m.source = 'photo'),
                             'text', count(*) filter (where m.source = 'text'),
                             'library', count(*) filter (where m.source = 'library'),
                             'recent', count(*) filter (where m.source = 'recent'),
                             'barcode', count(*) filter (where m.source = 'barcode'))
                      from meals m)),
    'ai', (select jsonb_build_object(
                    'calls', count(*),
                    'errors', count(*) filter (where r.status = 'error'),
                    'cost_usd', coalesce(sum(r.cost_usd), 0))
             from public.ai_requests r where r.created_at >= v_since),
    'usage', jsonb_build_object(
      'consenting', private.analytics_consenting(),
      'screens', coalesce((
        select jsonb_agg(jsonb_build_object('name', s.name, 'opens', s.opens, 'users', s.users)
                         order by s.opens desc, s.name)
          from (select e.name, count(*) as opens, count(distinct e.user_id) as users
                  from public.usage_events e
                 where e.kind = 'screen' and e.created_at >= v_since
                 group by e.name
                 order by count(*) desc, e.name
                 limit 15) s), '[]'::jsonb)),
    'todo', jsonb_build_object(
      'feedback_open', (select count(*) from public.feedback f
                          left join public.feedback_handling h on h.feedback_id = f.id
                         where coalesce(h.status, 'new') <> 'done'),
      'deletions_scheduled', (select count(*) from public.account_deletions d where d.status = 'scheduled'),
      'cron_failed_24h', v_cron_failed,
      'app_errors_7d', (select count(*) from public.usage_events e
                         where e.kind = 'error' and e.created_at >= now() - interval '7 days'))
  ) into v_out;
  return v_out;
end;
$$;

-- AI calls, cost and errors (ADM-12).
create or replace function public.admin_ai_usage(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role  text := private.require_admin(array['owner', 'admin', 'analyst']);
  v_from  date := private.range_from(p_days);
  v_to    date := private.vn_date(now());
  v_since timestamptz := private.vn_midnight(v_from);
  v_month date := date_trunc('month', v_to::timestamp)::date;
  v_out   jsonb;
begin
  with calls as materialized (
    select r.id, r.user_id, r.kind, r.model, r.status, r.error, r.input_tokens, r.output_tokens,
           r.cost_usd, r.latency_ms, r.created_at, private.vn_date(r.created_at) as day
      from public.ai_requests r
     where r.created_at >= v_since
  ), days as (
    select g::date as day from generate_series(v_from::timestamp, v_to::timestamp, interval '1 day') g
  )
  select jsonb_build_object(
    'from', v_from,
    'to', v_to,
    'generated_at', now(),
    'totals', (select jsonb_build_object(
                        'calls', count(*),
                        'ok', count(*) filter (where c.status = 'ok'),
                        'errors', count(*) filter (where c.status = 'error'),
                        'quota_exceeded', count(*) filter (where c.status = 'quota_exceeded'),
                        'users', count(distinct c.user_id),
                        'input_tokens', coalesce(sum(c.input_tokens), 0),
                        'output_tokens', coalesce(sum(c.output_tokens), 0),
                        'cost_usd', coalesce(sum(c.cost_usd), 0),
                        'p50_ms', round((percentile_cont(0.5) within group (order by c.latency_ms)
                                           filter (where c.status = 'ok'))::numeric),
                        'p95_ms', round((percentile_cont(0.95) within group (order by c.latency_ms)
                                           filter (where c.status = 'ok'))::numeric))
                 from calls c),
    'today', (select jsonb_build_object(
                       'calls', count(*),
                       'errors', count(*) filter (where c.status = 'error'),
                       'cost_usd', coalesce(sum(c.cost_usd), 0))
                from calls c where c.day = v_to),
    'month', jsonb_build_object(
      'from', v_month,
      'cost_usd', (select coalesce(sum(r.cost_usd), 0) from public.ai_requests r
                    where r.created_at >= private.vn_midnight(v_month))),
    'by_day', (select jsonb_agg(jsonb_build_object(
                        'date', d.day,
                        'calls', coalesce(t.calls, 0),
                        'errors', coalesce(t.errors, 0),
                        'cost_usd', coalesce(t.cost, 0))
                      order by d.day)
                 from days d
                 left join (select c.day, count(*) as calls,
                                   count(*) filter (where c.status = 'error') as errors,
                                   sum(c.cost_usd) as cost
                              from calls c group by c.day) t on t.day = d.day),
    'by_kind', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', k.kind, 'model', k.model, 'calls', k.calls, 'errors', k.errors,
               'quota_exceeded', k.quota_exceeded, 'input_tokens', k.input_tokens,
               'output_tokens', k.output_tokens, 'cost_usd', k.cost_usd, 'p95_ms', k.p95_ms)
             order by k.calls desc, k.kind, k.model)
        from (select c.kind, c.model, count(*) as calls,
                     count(*) filter (where c.status = 'error') as errors,
                     count(*) filter (where c.status = 'quota_exceeded') as quota_exceeded,
                     coalesce(sum(c.input_tokens), 0) as input_tokens,
                     coalesce(sum(c.output_tokens), 0) as output_tokens,
                     coalesce(sum(c.cost_usd), 0) as cost_usd,
                     round((percentile_cont(0.95) within group (order by c.latency_ms)
                              filter (where c.status = 'ok'))::numeric) as p95_ms
                from calls c group by c.kind, c.model) k), '[]'::jsonb),
    'wrong_reports', (select count(*) from public.feedback f
                       where f.kind = 'ai_wrong' and f.created_at >= v_since),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
               'at', x.created_at, 'kind', x.kind, 'model', x.model, 'status', x.status,
               'error', left(x.error, 120), 'latency_ms', x.latency_ms,
               'user_code', private.user_code(x.user_id))
             order by x.created_at desc, x.id)
        from (select * from calls c where c.status <> 'ok' order by c.created_at desc, c.id limit 20) x),
      '[]'::jsonb)
  ) into v_out;
  return v_out;
end;
$$;

-- Cron, HTTP answers, day closing, push, deletions, size, app errors (ADM-17).
create or replace function public.admin_system_health()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_admin(array['owner', 'admin']);
  v_cron jsonb := '[]'::jsonb;
  v_http jsonb;
  v_out  jsonb;
begin
  if to_regclass('cron.job') is not null and to_regclass('cron.job_run_details') is not null then
    -- One pass over the last 7 days: the run log has no index on start_time and grows by about
    -- 1,500 rows a day.
    execute $q$
      with recent as materialized (
        select d.jobid,
               count(*) filter (where d.start_time >= now() - interval '24 hours') as runs,
               count(*) filter (where d.start_time >= now() - interval '24 hours' and d.status = 'failed') as failed,
               (array_agg(left(d.return_message, 200) order by d.runid desc) filter (where d.status = 'failed'))[1] as error
          from cron.job_run_details d
         where d.start_time >= now() - interval '7 days'
         group by d.jobid
      )
      select coalesce(jsonb_agg(jsonb_build_object(
               'job', coalesce(j.jobname, 'job ' || j.jobid),
               'schedule', j.schedule,
               'active', j.active,
               'last_run_at', last.start_time,
               'last_status', last.status,
               'last_duration_ms', round(extract(epoch from (last.end_time - last.start_time)) * 1000),
               'runs_24h', coalesce(r.runs, 0),
               'failed_24h', coalesce(r.failed, 0),
               'last_error', r.error)
             order by coalesce(j.jobname, 'job ' || j.jobid)), '[]'::jsonb)
        from cron.job j
        left join recent r on r.jobid = j.jobid
        left join lateral (select d.start_time, d.end_time, d.status from cron.job_run_details d
                            where d.jobid = j.jobid order by d.runid desc limit 1) last on true
    $q$ into v_cron;
  end if;

  -- What the Edge Functions answered to cron. The response body is never read.
  if to_regclass('net._http_response') is not null then
    execute $q$
      with r as (
        select created, status_code,
               coalesce(status_code >= 400, false) or coalesce(timed_out, false) or error_msg is not null as bad
          from net._http_response
      )
      select jsonb_build_object(
               'since', min(r.created),
               'ok', count(*) filter (where not r.bad),
               'failed', count(*) filter (where r.bad),
               'last_failed_at', max(r.created) filter (where r.bad),
               'last_failed_status', (select f.status_code from r f where f.bad order by f.created desc limit 1))
        from r
    $q$ into v_http;
  end if;

  select jsonb_build_object(
    'generated_at', now(),
    'cron', v_cron,
    'http', v_http,
    'close_day', (select jsonb_build_object(
                           'accounts', count(*),
                           'behind', count(*) filter (where s.last_closed_date
                             < (now() at time zone coalesce(p.timezone, 'Asia/Ho_Chi_Minh'))::date - 2),
                           'oldest_closed', min(s.last_closed_date))
                    from public.coach_state s
                    left join public.profiles p on p.user_id = s.user_id),
    'push', jsonb_build_object(
      'devices', (select count(*) from public.push_subscriptions),
      'waiting', (select count(*) from public.notifications n where n.push_state = 'pending'),
      'oldest_waiting_at', (select min(n.created_at) from public.notifications n where n.push_state = 'pending'),
      -- A push waits at most 12 h (quiet hours), so 48 h of rows hold every send of the last 24 h.
      'sent_24h', (select count(*) from public.notifications n
                    where n.created_at >= now() - interval '48 hours' and n.push_state = 'sent'
                      and n.pushed_at >= now() - interval '24 hours'),
      'skipped_24h', (select count(*) from public.notifications n
                       where n.created_at >= now() - interval '24 hours' and n.push_state = 'skipped'),
      'scheduled', (select count(*) from public.scheduled_pushes)),
    'deletions', (select jsonb_build_object(
                           'scheduled', count(*),
                           'next_at', min(d.scheduled_for),
                           'with_error', count(*) filter (where d.last_error is not null))
                    from public.account_deletions d where d.status = 'scheduled'),
    'database', jsonb_build_object('size_bytes', pg_database_size(current_database())),
    'storage', (select jsonb_build_object(
                         'size_bytes', coalesce(sum((o.metadata ->> 'size')::bigint), 0),
                         'files', count(*))
                  from storage.objects o),
    'app_errors', jsonb_build_object(
      'consenting', private.analytics_consenting(),
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'screen', x.name, 'detail', x.detail, 'count', x.total, 'users', x.users,
                 'last_at', x.last_at, 'app_version', x.app_version)
               order by x.last_at desc, x.name)
          from (select e.name, e.detail, count(*) as total, count(distinct e.user_id) as users,
                       max(e.created_at) as last_at,
                       (array_agg(e.app_version order by e.created_at desc, e.id desc))[1] as app_version
                  from public.usage_events e
                 where e.kind = 'error' and e.created_at >= now() - interval '7 days'
                 group by e.name, e.detail
                 order by max(e.created_at) desc, e.name
                 limit 20) x), '[]'::jsonb))
  ) into v_out;
  return v_out;
end;
$$;

-- Feedback inbox (ADM-16).
create or replace function public.admin_feedback_list(
  p_status text default 'open',
  p_kind   text default null,
  p_before timestamptz default null,
  p_limit  integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role     text := private.require_admin(array['owner', 'admin', 'support']);
  v_status   text := coalesce(p_status, 'open');
  v_limit    integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_statuses text[];
  v_out      jsonb;
begin
  v_statuses := case v_status
    when 'open' then array['new', 'in_progress']
    when 'new' then array['new']
    when 'in_progress' then array['in_progress']
    when 'done' then array['done']
    when 'all' then array['new', 'in_progress', 'done']
  end;
  if v_statuses is null or (p_kind is not null and p_kind not in ('idea', 'bug', 'ai_wrong')) then
    raise exception 'invalid_filter' using errcode = '22023';
  end if;

  with page as (
    select f.id, f.created_at, row_number() over (order by f.created_at desc, f.id) as n
      from public.feedback f
      left join public.feedback_handling h on h.feedback_id = f.id
     where coalesce(h.status, 'new') = any (v_statuses)
       and (p_kind is null or f.kind = p_kind)
       and (p_before is null or f.created_at < p_before)
     order by f.created_at desc, f.id
     limit v_limit + 1
  )
  select jsonb_build_object(
    'counts', (select jsonb_build_object(
                        'new', count(*) filter (where coalesce(h.status, 'new') = 'new'),
                        'in_progress', count(*) filter (where h.status = 'in_progress'),
                        'done', count(*) filter (where h.status = 'done'))
                 from public.feedback f
                 left join public.feedback_handling h on h.feedback_id = f.id),
    'items', coalesce((select jsonb_agg(private.feedback_item(p.id) order by p.n)
                         from page p where p.n <= v_limit), '[]'::jsonb),
    'has_more', (select count(*) from page) > v_limit
  ) into v_out;
  return v_out;
end;
$$;

create or replace function public.admin_feedback_update(p_id uuid, p_status text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_admin(array['owner', 'admin', 'support']);
  v_note text := nullif(regexp_replace(coalesce(p_note, ''), '^\s+|\s+$', '', 'g'), '');
  v_old  text;
begin
  if p_status is null or p_status not in ('new', 'in_progress', 'done') then
    raise exception 'invalid_filter' using errcode = '22023';
  end if;
  if not exists (select 1 from public.feedback f where f.id = p_id) then
    raise exception 'feedback_not_found' using errcode = 'P0002';
  end if;

  select h.note into v_old from public.feedback_handling h where h.feedback_id = p_id;

  insert into public.feedback_handling (feedback_id, status, note, handled_by, handled_at)
  values (p_id, p_status, v_note, auth.uid(), now())
  on conflict (feedback_id) do update
    set status = excluded.status, note = excluded.note,
        handled_by = excluded.handled_by, handled_at = excluded.handled_at;

  insert into public.admin_audit_log (actor, role, action, target, detail)
  values (auth.uid(), v_role, 'feedback.update', p_id::text,
          jsonb_build_object('status', p_status, 'note_changed', v_old is distinct from v_note));

  return private.feedback_item(p_id);
end;
$$;

-- Accounts (ADM-03, list only). A search matches a whole e-mail, username or id only, so nobody
-- can walk the list, and every search is written to the audit log without the searched text.
create or replace function public.admin_users_list(
  p_query  text default null,
  p_filter text default 'all',
  p_offset integer default 0,
  p_limit  integer default 25
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role   text := private.require_admin(array['owner', 'admin', 'support']);
  v_filter text := coalesce(p_filter, 'all');
  v_query  text := nullif(lower(btrim(coalesce(p_query, ''))), '');
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_limit  integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_today  date := private.vn_date(now());
  v_by     text;
  v_found  uuid;
  v_out    jsonb;
begin
  if v_filter not in ('all', 'active', 'deleting', 'not_onboarded') then
    raise exception 'invalid_filter' using errcode = '22023';
  end if;

  if v_query is not null then
    if v_query ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      v_by := 'id';
      select u.id into v_found from auth.users u where u.id = v_query::uuid;
    elsif position('@' in v_query) > 1 then
      v_by := 'email';
      select u.id into v_found from auth.users u where lower(u.email::text) = v_query
       order by u.created_at limit 1;
    else
      v_by := 'username';
      -- citext: the operator lives in `extensions`, which the empty search_path does not reach.
      select p.user_id into v_found from public.profiles p
       where p.username operator(extensions.=) regexp_replace(v_query, '^@', '')::extensions.citext;
    end if;
    insert into public.admin_audit_log (actor, role, action, target, detail)
    values (auth.uid(), v_role, 'users.search', v_found::text,
            jsonb_build_object('by', v_by, 'found', v_found is not null));
  end if;

  with last_active as (
    -- one day ahead: a user east of Viet Nam can already be on tomorrow
    select a.user_id, max(a.local_date) as day
      from private.active_days('-infinity'::date, v_today + 1) a
     group by a.user_id
  ), people as materialized (
    select u.id, u.email::text as email, u.created_at, u.last_sign_in_at, u.banned_until,
           u.raw_app_meta_data as meta, p.username::text as username,
           p.onboarding_completed_at is not null as onboarded,
           l.day as last_active_on, d.scheduled_for as deletes_at
      from auth.users u
      left join public.profiles p on p.user_id = u.id
      left join last_active l on l.user_id = u.id
      left join public.account_deletions d on d.user_id = u.id and d.status = 'scheduled'
  ), flagged as materialized (
    select x.*,
           coalesce(x.last_active_on >= v_today - 29, false) as is_active,
           x.deletes_at is not null as is_deleting
      from people x
  ), matched as materialized (
    select f.* from flagged f
     where (v_query is null or f.id = v_found)
       and (v_filter = 'all'
            or (v_filter = 'active' and f.is_active)
            or (v_filter = 'deleting' and f.is_deleting)
            or (v_filter = 'not_onboarded' and not f.onboarded))
  ), page as (
    select m.*, row_number() over (order by m.last_active_on desc nulls last, m.created_at desc, m.id) as n
      from matched m
     order by m.last_active_on desc nulls last, m.created_at desc, m.id
     offset v_offset
     limit v_limit
  )
  select jsonb_build_object(
    'counts', (select jsonb_build_object(
                        'all', count(*),
                        'active', count(*) filter (where f.is_active),
                        'deleting', count(*) filter (where f.is_deleting),
                        'not_onboarded', count(*) filter (where not f.onboarded))
                 from flagged f),
    'total', (select count(*) from matched),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id,
               'code', private.user_code(g.id),
               'username', g.username,
               'email_masked', private.mask_email(g.email),
               'providers', case
                              when jsonb_typeof(g.meta -> 'providers') = 'array' then g.meta -> 'providers'
                              when g.meta ->> 'provider' is not null then jsonb_build_array(g.meta ->> 'provider')
                              else '[]'::jsonb
                            end,
               'created_at', g.created_at,
               'last_active_on', g.last_active_on,
               'last_sign_in_at', g.last_sign_in_at,
               'status', case when g.banned_until > now() then 'banned'
                              when g.is_deleting then 'deleting'
                              else 'active' end,
               'deletes_at', g.deletes_at,
               'onboarded', g.onboarded,
               'admin_role', (select a.role from public.admin_users a where a.user_id = g.id),
               'ai_calls_30d', (select count(*) from public.ai_requests r
                                 where r.user_id = g.id
                                   and r.created_at >= private.vn_midnight(v_today - 29)))
             order by g.n)
        from page g), '[]'::jsonb)
  ) into v_out;
  return v_out;
end;
$$;

-- Successful sign-ins (ADM-06), from auth_events (kept 90 days).
create or replace function public.admin_sign_ins(
  p_days   integer default 30,
  p_before timestamptz default null,
  p_limit  integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role  text := private.require_admin(array['owner', 'admin']);
  v_from  date := private.range_from(p_days);
  v_to    date := private.vn_date(now());
  v_since timestamptz := private.vn_midnight(v_from);
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_out   jsonb;
begin
  with events as materialized (
    select e.id, e.user_id, e.method, e.user_agent, e.ip_masked, e.created_at,
           -- new device: the person signed in before, never with this browser
           exists (select 1 from public.auth_events o
                    where o.user_id = e.user_id and o.created_at < e.created_at)
           and not exists (select 1 from public.auth_events o
                            where o.user_id = e.user_id and o.created_at < e.created_at
                              and o.user_agent is not distinct from e.user_agent) as new_device
      from public.auth_events e
     where e.created_at >= v_since
  ), days as (
    select g::date as day from generate_series(v_from::timestamp, v_to::timestamp, interval '1 day') g
  ), page as (
    select x.*, row_number() over (order by x.created_at desc, x.id) as n
      from events x
     where p_before is null or x.created_at < p_before
     order by x.created_at desc, x.id
     limit v_limit + 1
  )
  select jsonb_build_object(
    'from', v_from,
    'to', v_to,
    'generated_at', now(),
    'totals', (select jsonb_build_object(
                        'sign_ins', count(*),
                        'last_24h', count(*) filter (where x.created_at >= now() - interval '24 hours'),
                        'users', count(distinct x.user_id),
                        'new_devices', count(*) filter (where x.new_device))
                 from events x),
    'by_day', (select jsonb_agg(jsonb_build_object('date', d.day, 'sign_ins', coalesce(t.total, 0))
                                order by d.day)
                 from days d
                 left join (select private.vn_date(x.created_at) as day, count(*) as total
                              from events x group by 1) t on t.day = d.day),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'at', g.created_at,
               'user_code', private.user_code(g.user_id),
               'email_masked', private.mask_email(u.email::text),
               'admin_role', a.role,
               'method', g.method,
               'user_agent', g.user_agent,
               'ip_masked', g.ip_masked,
               'new_device', g.new_device)
             order by g.n)
        from page g
        left join auth.users u on u.id = g.user_id
        left join public.admin_users a on a.user_id = g.user_id
       where g.n <= v_limit), '[]'::jsonb),
    'has_more', (select count(*) from page) > v_limit
  ) into v_out;
  return v_out;
end;
$$;

-- What admins did (ADM-07).
create or replace function public.admin_audit_list(
  p_action text default null,
  p_before bigint default null,
  p_limit  integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role  text := private.require_admin(array['owner', 'admin']);
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_out   jsonb;
begin
  if p_action is not null and p_action not in ('config', 'feedback', 'users') then
    raise exception 'invalid_filter' using errcode = '22023';
  end if;

  with matched as not materialized (
    select l.* from public.admin_audit_log l
     where p_action is null or starts_with(l.action, p_action)
  ), page as (
    select m.*, row_number() over (order by m.id desc) as n
      from matched m
     where p_before is null or m.id < p_before
     order by m.id desc
     limit v_limit + 1
  )
  select jsonb_build_object(
    'total', (select count(*) from matched),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'at', g.created_at, 'actor', private.admin_name(g.actor), 'role', g.role,
               'action', g.action, 'target', g.target, 'detail', g.detail)
             order by g.n)
        from page g where g.n <= v_limit), '[]'::jsonb),
    'has_more', (select count(*) from page) > v_limit
  ) into v_out;
  return v_out;
end;
$$;

revoke all on function public.admin_overview(integer) from public, anon;
revoke all on function public.admin_ai_usage(integer) from public, anon;
revoke all on function public.admin_system_health() from public, anon;
revoke all on function public.admin_feedback_list(text, text, timestamptz, integer) from public, anon;
revoke all on function public.admin_feedback_update(uuid, text, text) from public, anon;
revoke all on function public.admin_users_list(text, text, integer, integer) from public, anon;
revoke all on function public.admin_sign_ins(integer, timestamptz, integer) from public, anon;
revoke all on function public.admin_audit_list(text, bigint, integer) from public, anon;
grant execute on function public.admin_overview(integer) to authenticated;
grant execute on function public.admin_ai_usage(integer) to authenticated;
grant execute on function public.admin_system_health() to authenticated;
grant execute on function public.admin_feedback_list(text, text, timestamptz, integer) to authenticated;
grant execute on function public.admin_feedback_update(uuid, text, text) to authenticated;
grant execute on function public.admin_users_list(text, text, integer, integer) to authenticated;
grant execute on function public.admin_sign_ins(integer, timestamptz, integer) to authenticated;
grant execute on function public.admin_audit_list(text, bigint, integer) to authenticated;
