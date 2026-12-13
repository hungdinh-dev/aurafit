-- =============================================================================
-- workout_sessions.logged_later (WRK-26 · ghi bù buổi tập đã qua, sửa ngày giờ)
--
-- True for a session the user logged after the fact ("Ghi buổi đã tập": chosen date, start time
-- and duration; sets spread inside that window) or whose time was later moved by more than
-- 15 minutes ("Sửa thời gian"). Such a session still counts for sets, volume, recovery, PRs,
-- activity kcal and the streak like any other; only real-time statistics (rest between sets)
-- should skip it. Days already closed by close-day are not re-scored (no server change).
--
-- Access: the existing `workout_sessions_owner_all` policy and the table-level grants
-- (20261210041000_data_api_grants.sql) already cover a new column. export_my_data() copies rows
-- with to_jsonb (every column) and account deletion cascades from auth.users, so neither needs
-- a change. Every existing row becomes `false`. Re-running is safe ("if not exists").
-- =============================================================================

alter table public.workout_sessions
  add column if not exists logged_later boolean not null default false;

comment on column public.workout_sessions.logged_later is
  'WRK-26: session logged after the fact or with its time edited by more than 15 minutes ("Ghi bù"). Counts like any session; real-time stats (rest between sets) skip it.';
