-- =============================================================================
-- Minimal admin + app config + entry survey answers.
-- Mockups: AdminSurvey.dc.html (A23), AdminTheme.dc.html (A24), OnbMap.dc.html (88).
--
--   1. admin_users           who is an admin and with which role. One account can be a
--                            normal user and an admin: the role only unlocks the admin
--                            screens. No client access; read through admin_whoami().
--   2. app_config_versions   published versions of the "survey" and "theme" configs.
--                            Never edited: rolling back publishes an old body again as
--                            a new version. The newest version per key is live.
--   3. app_config_drafts     one work-in-progress body per key (admins only).
--   4. admin_audit_log       every admin write (save draft, publish, roll back).
--   5. get_client_config()   the live survey + theme for every client, signed in or not
--                            (the survey runs before the account is created).
--   6. admin_* RPCs          security definer, role checked inside. Publishing and
--                            rolling back need a sign-in (Google or email code) within
--                            the last 15 minutes: error `reauth_required`.
--   7. survey_responses      the answers of the entry survey (and of "redo my plan"),
--                            owner insert/select. Derived values still go to profiles,
--                            goals, nutrition_targets, coach_settings, health_samples.
--
-- Granting the first owner is NOT part of this file (it would put an email in git):
--   insert into public.admin_users (user_id, role)
--   select id, 'owner' from auth.users where lower(email) = lower('<email>')
--   on conflict (user_id) do update set role = excluded.role;
-- =============================================================================

-- 1. admin_users ----------------------------------------------------------------
create table public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null check (role in ('owner', 'admin', 'content_editor', 'analyst', 'support')),
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.admin_users is
  'Admin roles (AdminRoles.dc.html). No Data API access: admin_whoami() and the admin_* RPCs read it.';

alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;

create or replace function private.admin_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select a.role from public.admin_users a where a.user_id = auth.uid();
$$;
revoke all on function private.admin_role() from public, anon, authenticated;

-- Raises `not_admin` unless the caller has one of the roles.
create or replace function private.require_admin(p_roles text[])
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text := private.admin_role();
begin
  if v_role is null or not (v_role = any (p_roles)) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  return v_role;
end;
$$;
revoke all on function private.require_admin(text[]) from public, anon, authenticated;

-- True when the session was signed in (any method) within the last p_seconds.
-- `amr` keeps the time of each sign-in of this session; refreshing the token does not
-- change it, so a long-lived session has to sign in again (email code) to publish.
create or replace function private.recent_sign_in(p_seconds integer)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select max((e ->> 'timestamp')::bigint)
       from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) e),
    0) >= extract(epoch from now())::bigint - p_seconds;
$$;
revoke all on function private.recent_sign_in(integer) from public, anon, authenticated;

-- 2. app_config_versions ----------------------------------------------------------
create table public.app_config_versions (
  key          text not null check (key in ('survey', 'theme')),
  version      integer not null check (version > 0),
  body         jsonb not null check (jsonb_typeof(body) = 'object' and pg_column_size(body) < 65536),
  note         text check (char_length(note) <= 200),
  rolled_back_from integer,
  published_by uuid references auth.users (id) on delete set null,
  published_at timestamptz not null default now(),
  primary key (key, version)
);
comment on table public.app_config_versions is
  'Published survey / theme configs. Newest version per key is live (get_client_config).';

alter table public.app_config_versions enable row level security;
revoke all on public.app_config_versions from anon, authenticated;

-- 3. app_config_drafts --------------------------------------------------------------
create table public.app_config_drafts (
  key          text primary key check (key in ('survey', 'theme')),
  body         jsonb not null check (jsonb_typeof(body) = 'object' and pg_column_size(body) < 65536),
  base_version integer not null default 0,
  updated_by   uuid references auth.users (id) on delete set null,
  updated_at   timestamptz not null default now()
);
alter table public.app_config_drafts enable row level security;
revoke all on public.app_config_drafts from anon, authenticated;

-- 4. admin_audit_log -----------------------------------------------------------------
create table public.admin_audit_log (
  id         bigint generated always as identity primary key,
  actor      uuid references auth.users (id) on delete set null,
  role       text,
  action     text not null,
  target     text,
  detail     jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_log_created_at_idx on public.admin_audit_log (created_at desc);
alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;

-- 5. get_client_config ------------------------------------------------------------------
-- { "survey": { "version": 3, "body": {…} } | null, "theme": … | null }
create or replace function public.get_client_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'survey', (select jsonb_build_object('version', v.version, 'body', v.body)
                 from public.app_config_versions v where v.key = 'survey'
                 order by v.version desc limit 1),
    'theme',  (select jsonb_build_object('version', v.version, 'body', v.body)
                 from public.app_config_versions v where v.key = 'theme'
                 order by v.version desc limit 1)
  );
$$;
revoke all on function public.get_client_config() from public;
grant execute on function public.get_client_config() to anon, authenticated, service_role;

-- 6. admin RPCs ---------------------------------------------------------------------------
-- Role of the caller or null. Used by the app to show "Quản trị" in Settings.
create or replace function public.admin_whoami()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.admin_role();
$$;
revoke all on function public.admin_whoami() from public, anon;
grant execute on function public.admin_whoami() to authenticated;

-- Live version, draft and history of one config key.
create or replace function public.admin_get_config(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_out jsonb;
begin
  perform private.require_admin(array['owner', 'admin', 'content_editor']);
  select jsonb_build_object(
    'live', (select jsonb_build_object('version', v.version, 'body', v.body, 'published_at', v.published_at)
               from public.app_config_versions v where v.key = p_key
               order by v.version desc limit 1),
    'draft', (select jsonb_build_object('body', d.body, 'base_version', d.base_version, 'updated_at', d.updated_at,
                                        'updated_by_me', d.updated_by = auth.uid())
                from public.app_config_drafts d where d.key = p_key),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
               'version', h.version, 'note', h.note, 'published_at', h.published_at,
               'rolled_back_from', h.rolled_back_from,
               'by', coalesce(nullif(p.display_name, ''), 'Admin'))
             order by h.version desc)
        from (select * from public.app_config_versions v where v.key = p_key
              order by v.version desc limit 20) h
        left join public.profiles p on p.user_id = h.published_by), '[]'::jsonb)
  ) into v_out;
  return v_out;
end;
$$;
revoke all on function public.admin_get_config(text) from public, anon;
grant execute on function public.admin_get_config(text) to authenticated;

create or replace function public.admin_save_draft(p_key text, p_body jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_admin(array['owner', 'admin', 'content_editor']);
  v_live integer;
begin
  select max(version) into v_live from public.app_config_versions where key = p_key;
  insert into public.app_config_drafts (key, body, base_version, updated_by, updated_at)
  values (p_key, p_body, coalesce(v_live, 0), auth.uid(), now())
  on conflict (key) do update
    set body = excluded.body, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into public.admin_audit_log (actor, role, action, target)
  values (auth.uid(), v_role, 'config.save_draft', p_key);
end;
$$;
revoke all on function public.admin_save_draft(text, jsonb) from public, anon;
grant execute on function public.admin_save_draft(text, jsonb) to authenticated;

create or replace function public.admin_discard_draft(p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_admin(array['owner', 'admin', 'content_editor']);
begin
  delete from public.app_config_drafts where key = p_key;
  insert into public.admin_audit_log (actor, role, action, target)
  values (auth.uid(), v_role, 'config.discard_draft', p_key);
end;
$$;
revoke all on function public.admin_discard_draft(text) from public, anon;
grant execute on function public.admin_discard_draft(text) to authenticated;

-- Publishes p_body as the next version and clears the draft. Returns the new version.
create or replace function public.admin_publish_config(p_key text, p_body jsonb, p_note text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_admin(array['owner', 'admin']);
  v_next integer;
begin
  if not private.recent_sign_in(900) then
    raise exception 'reauth_required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('app_config:' || p_key));
  select coalesce(max(version), 0) + 1 into v_next from public.app_config_versions where key = p_key;
  insert into public.app_config_versions (key, version, body, note, published_by)
  values (p_key, v_next, p_body, nullif(btrim(p_note), ''), auth.uid());
  delete from public.app_config_drafts where key = p_key;
  insert into public.admin_audit_log (actor, role, action, target, detail)
  values (auth.uid(), v_role, 'config.publish', p_key, jsonb_build_object('version', v_next, 'note', p_note));
  return v_next;
end;
$$;
revoke all on function public.admin_publish_config(text, jsonb, text) from public, anon;
grant execute on function public.admin_publish_config(text, jsonb, text) to authenticated;

-- Publishes an older version's body again as a new version. Returns the new version.
create or replace function public.admin_rollback_config(p_key text, p_version integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_admin(array['owner', 'admin']);
  v_body jsonb;
  v_next integer;
begin
  if not private.recent_sign_in(900) then
    raise exception 'reauth_required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('app_config:' || p_key));
  select body into v_body from public.app_config_versions where key = p_key and version = p_version;
  if v_body is null then
    raise exception 'version_not_found' using errcode = 'P0002';
  end if;
  select max(version) + 1 into v_next from public.app_config_versions where key = p_key;
  insert into public.app_config_versions (key, version, body, note, rolled_back_from, published_by)
  values (p_key, v_next, v_body, null, p_version, auth.uid());
  insert into public.admin_audit_log (actor, role, action, target, detail)
  values (auth.uid(), v_role, 'config.rollback', p_key, jsonb_build_object('version', v_next, 'from', p_version));
  return v_next;
end;
$$;
revoke all on function public.admin_rollback_config(text, integer) from public, anon;
grant execute on function public.admin_rollback_config(text, integer) to authenticated;

-- 7. survey_responses ------------------------------------------------------------------------
create table public.survey_responses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode           text not null check (mode in ('onboarding', 'redo')),
  survey_version integer not null default 0,
  answers        jsonb not null check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) < 16384),
  created_at     timestamptz not null default now()
);
comment on table public.survey_responses is
  'Entry survey / redo-plan answers (OnbMap.dc.html). survey_version 0 = built-in default questions.';
create index survey_responses_user_id_created_at_idx on public.survey_responses (user_id, created_at desc);

alter table public.survey_responses enable row level security;
revoke all on public.survey_responses from anon;
revoke update, delete, truncate on public.survey_responses from authenticated;
revoke insert on public.survey_responses from authenticated;
grant insert (mode, survey_version, answers) on public.survey_responses to authenticated;

create policy survey_responses_select_own on public.survey_responses
  for select to authenticated using (user_id = (select auth.uid()));
create policy survey_responses_insert_own on public.survey_responses
  for insert to authenticated with check (user_id = (select auth.uid()));
