import { workout } from '@aurafit/core';
import { useQuery } from '@tanstack/react-query';

import { kv } from '@/lib/storage';
import { queryClient } from '@/lib/queryClient';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import { paintCachedAccent, setPublishedAccent } from './accentLayers';
import { resolveSurvey, surveyConfigSchema, type ResolvedQuestion, type SurveyConfig } from './survey';
import { isDefaultTheme, themeConfigSchema, type ThemeConfig } from './theme';
import { trainingConfigSchema, type TrainingRules } from './training';

/**
 * Live survey, theme and training rules for every client, signed in or not (`get_client_config()`, see
 * supabase/migrations/20261230090000_training_rules.sql). A body that fails to parse is
 * ignored (built-in defaults), so a bad publish can never lock users out of the survey.
 */
export type ClientConfig = {
  survey: { version: number; body: SurveyConfig } | null;
  theme: { version: number; body: ThemeConfig } | null;
  training: { version: number; body: TrainingRules } | null;
};

export const clientConfigQueryKey = ['appConfig', 'client'] as const;

const EMPTY: ClientConfig = { survey: null, theme: null, training: null };
const THEME_CACHE_KEY = 'aurafit.theme.v1';
const TRAINING_CACHE_KEY = 'aurafit.training.v1';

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
  const r = raw as { survey?: unknown; theme?: unknown; training?: unknown };
  return {
    survey: parseEntry<SurveyConfig>(r.survey, surveyConfigSchema),
    theme: parseEntry<ThemeConfig>(r.theme, themeConfigSchema),
    training: parseEntry<TrainingRules>(r.training, trainingConfigSchema),
  };
}

export async function fetchClientConfig(): Promise<ClientConfig> {
  if (!isSupabaseConfigured) return EMPTY;
  assertSupabase();
  const { data, error } = await supabase.rpc('get_client_config');
  if (error) throw error;
  const config = parseClientConfig(data);
  cacheTheme(config.theme?.body ?? null);
  cacheTraining(config.training?.body ?? null);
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

// --- Training rules: the last ones loaded also count offline --------------------------------

function cacheTraining(rules: TrainingRules | null) {
  if (rules) kv.setString(TRAINING_CACHE_KEY, JSON.stringify(rules));
  else kv.remove(TRAINING_CACHE_KEY);
}

/** The rules in force on this device (ADM-22): the last published ones it loaded, else the built-in ones. */
export function currentTrainingRules(): TrainingRules {
  const raw = kv.getString(TRAINING_CACHE_KEY);
  if (!raw) return workout.DEFAULT_TRAINING_RULES;
  try {
    return workout.parseTrainingRules(JSON.parse(raw)) ?? workout.DEFAULT_TRAINING_RULES;
  } catch {
    return workout.DEFAULT_TRAINING_RULES;
  }
}

let started = false;

/**
 * Call once at startup (app/_layout.tsx): paints the cached accents (default + own), then fetches the live
 * config in the background. A newly published accent shows from the next start ("áp dụng ở lần
 * mở app sau", A24b); `applyThemeNow` applies one immediately (after publishing).
 */
export function startClientConfig() {
  if (started) return;
  started = true;
  setPublishedAccent(cachedTheme());
  paintCachedAccent();
  if (!isSupabaseConfigured) return;
  void queryClient.prefetchQuery({ queryKey: clientConfigQueryKey, queryFn: fetchClientConfig, staleTime: 5 * 60 * 1000 });
}

/**
 * Apply a default right now for this device (admin "apply here" after publishing). An account with
 * its own colour keeps it.
 */
export function applyThemeNow(config: ThemeConfig | null) {
  cacheTheme(config);
  setPublishedAccent(config);
}
