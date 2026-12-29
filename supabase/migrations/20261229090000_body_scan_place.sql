-- =============================================================================
-- Where a body-composition sheet was measured (HLT-15 · PRG-09)
--
--   body_scans.place – free text typed by the user ("Phòng chính"), optional.
--
-- Two gyms can own the same device model. The sheets stay in one series, but the app warns when
-- the places differ. Null means the user did not say. Re-running is safe.
-- =============================================================================

alter table public.body_scans
  add column if not exists place text
  constraint body_scans_place_check check (char_length(btrim(place)) between 1 and 60);

comment on column public.body_scans.place is
  'Where the sheet was measured, as typed by the user. Null: not noted. Different places mean different machines, even of one model.';
comment on column public.body_scans.height_cm is
  'Height printed on the sheet. BMI of the sheet uses it; null falls back to the profile height.';
comment on column public.body_scans.conditions is
  '{ "meal", "training", "creatine": true | "no" }. A missing key was not noted. "creatine": false comes from the old switch, which saved it without asking, and is read as not noted.';
