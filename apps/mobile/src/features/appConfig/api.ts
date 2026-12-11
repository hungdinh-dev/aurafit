import { useQuery } from '@tanstack/react-query';

import { kv } from '@/lib/storage';
import { queryClient } from '@/lib/queryClient';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { setAccentOverride } from '@/ui/accent';

import { resolveSurvey, surveyConfigSchema, type ResolvedQuestion, type SurveyConfig } from './survey';
import { accentTokens, isDefaultTheme, themeConfigSchema, type ThemeConfig } from './theme';

/**
 * Live survey + theme for every client, signed in or not (`get_client_config()`, see
 * supabase/migrations/20261211020000_admin_config_survey.sql). A body that fails to parse is
 * ignored (built-in defaults), so a bad publish can never lock users out of the survey.
 */
export type ClientConfig = {
  survey: { version: number; body: SurveyConfig } | null;
  theme: { version: number; body: ThemeConfig } | null;
};

export const clientConfigQueryKey = ['appConfig', 'client'] as const;

const EMPTY: ClientConfig = { survey: null, theme: null };
const THEME_CACHE_KEY = 'aurafit.theme.v1';

function parseEntry<T>(raw: unknown, schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } }) {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { version?: unknown; body?: unknown };
  if (typeof r.version !== 'number') return null;
  const parsed = schema.safeParse(r.body);
  if (!parsed.success) {
    if (__DEV__) console.warn('[appConfig] ignoring invalid published config', r.version);
    return null;
  }
  return { version: r.version, body: parsed.data };
}

export function parseClientConfig(raw: unknown): ClientConfig {
  if (!raw || typeof raw !== 'object') return EMPTY;
  const r = raw as { survey?: unknown; theme?: unknown };
  return {
    survey: parseEntry<SurveyConfig>(r.survey, surveyConfigSchema),
    theme: parseEntry<ThemeConfig>(r.theme, themeConfigSchema),
  };
}

export async function fetchClientConfig(): Promise<ClientConfig> {
  if (!isSupabaseConfigured) return EMPTY;
  assertSupabase();
  const { data, error } = await supabase.rpc('get_client_config');
  if (error) throw error;
  const config = parseClientConfig(data);
  cacheTheme(config.theme?.body ?? null);
  return config;
}

/** Live config (stale after 5 minutes). Works signed out. */
export function useClientConfig() {
  return useQuery({
    queryKey: clientConfigQueryKey,
    queryFn: fetchClientConfig,
    staleTime: 5 * 60 * 1000,
    enabled: isSupabaseConfigured,
  });
}

/**
 * Survey questions (all, including disabled ones) with the live override applied.
 * While loading / offline / on error: the built-in survey, so the first screen never waits.
 */
export function useSurveyQuestions(): { questions: ResolvedQuestion[]; version: number; loading: boolean } {
  const q = useClientConfig();
  const survey = q.data?.survey ?? null;
  return { questions: resolveSurvey(survey?.body), version: survey?.version ?? 0, loading: q.isLoading };
}

// --- Theme: cached so the next start paints the published accent immediately ---------------

function applyTheme(config: ThemeConfig | null) {
  setAccentOverride(
    config && !isDefaultTheme(config) ? { dark: accentTokens(config, 'dark'), light: accentTokens(config, 'light') } : null,
  );
}

function cacheTheme(config: ThemeConfig | null) {
  if (config && !isDefaultTheme(config)) kv.setString(THEME_CACHE_KEY, JSON.stringify(config));
  else kv.remove(THEME_CACHE_KEY);
}

function cachedTheme(): ThemeConfig | null {
  const raw = kv.getString(THEME_CACHE_KEY);
  if (!raw) return null;
  try {
    const parsed = themeConfigSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

let started = false;

/**
 * Call once at startup (app/_layout.tsx): paints the cached accent, then fetches the live
 * config in the background. A newly published accent shows from the next start ("áp dụng ở lần
 * mở app sau", A24); `previewTheme` applies one immediately (admin preview / after publishing).
 */
export function startClientConfig() {
  if (started) return;
  started = true;
  applyTheme(cachedTheme());
  if (!isSupabaseConfigured) return;
  void queryClient.prefetchQuery({ queryKey: clientConfigQueryKey, queryFn: fetchClientConfig, staleTime: 5 * 60 * 1000 });
}

/** Apply an accent right now for this device (admin "apply here" after publishing). */
export function applyThemeNow(config: ThemeConfig | null) {
  cacheTheme(config);
  applyTheme(config);
}
