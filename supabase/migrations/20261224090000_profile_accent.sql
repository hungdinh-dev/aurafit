-- UI-05: each account picks its own accent colour.
--
-- NULL    = follow the app default (admin theme, ADM-20, else the built-in mint).
-- a word  = a built-in palette key of apps/mobile/src/features/appConfig/theme.ts ('violet').
-- #RRGGBB = a colour the user picked; the app derives readable light / dark shades from it.
-- The key list lives in the app, so a new palette needs no migration; the app shows the default
-- for a key it does not know.
--
-- Rows stay owner-only (profiles_owner_select / profiles_owner_update). UPDATE on profiles is
-- granted per column, so the new column needs its own grant. Friends read public_profiles, which
-- does not expose it.

alter table public.profiles
  add column if not exists accent text
    constraint profiles_accent_format check (accent ~ '^(#[0-9A-F]{6}|[a-z]{2,20})$');

comment on column public.profiles.accent is
  'Own accent colour: palette key or #RRGGBB (upper case). NULL = follow the app default.';

grant update (accent) on public.profiles to authenticated;
