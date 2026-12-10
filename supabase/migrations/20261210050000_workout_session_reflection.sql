-- =============================================================================
-- workout_sessions: session RPE + note from the workout summary (screen 65,
-- WorkoutSummary mockup: "Cả buổi nặng cỡ nào? RPE 1–10 · không bắt buộc" and
-- "Ghi chú"). `feeling` (1–5 satisfaction) is a different measure and stays.
-- Until this is applied (and @aurafit/db types regenerated) the app keeps both
-- values on the device only (`finished` in the persisted workout store).
-- Access: existing `workout_sessions_owner_all` policy + table-level grants
-- (20261210041000_data_api_grants.sql) already cover the new columns.
-- =============================================================================

alter table public.workout_sessions
  add column if not exists session_rpe smallint check (session_rpe between 1 and 10),
  add column if not exists note        text     check (char_length(note) <= 500);

comment on column public.workout_sessions.session_rpe is
  'Whole-session RPE 1–10 picked on the workout summary (optional).';
comment on column public.workout_sessions.note is
  'Free-text note typed on the workout summary (optional, ≤ 500 characters).';
