/**
 * Admin RPCs (supabase/migrations/20261211020000_admin_config_survey.sql). Every call is checked
 * on the server (role + a recent sign-in for publish / roll back); the app only hides what the
 * role cannot use. Bodies are validated with the appConfig Zod schemas before they are sent.
 */
import type { Json } from '@aurafit/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { clientConfigQueryKey } from '@/features/appConfig/api';
import { surveyConfigSchema, type SurveyConfig } from '@/features/appConfig/survey';
import { themeConfigSchema, type ThemeConfig } from '@/features/appConfig/theme';
import { trainingConfigSchema, type TrainingRules } from '@/features/appConfig/training';
import { useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { z } from '@/lib/zod';

import { adminErrorKind } from './errors';
import { parseAdminRole, type AdminRole } from './roles';
import { parseTrainingGaps } from './trainingEditor';

export { adminErrorKey, adminErrorKind, isNotAdmin, isReauthRequired, type AdminErrorKind } from './errors';
export { canEditConfig, canPublishConfig, type AdminRole } from './roles';

export type ConfigKey = 'survey' | 'theme' | 'training';
type ConfigBody = { survey: SurveyConfig; theme: ThemeConfig; training: TrainingRules };

const SCHEMAS = { survey: surveyConfigSchema, theme: themeConfigSchema, training: trainingConfigSchema } as const;

export const adminKeys = {
  all: ['admin'] as const,
  role: (userId: string) => ['admin', 'role', userId] as const,
  config: (key: ConfigKey, userId: string) => ['admin', 'config', key, userId] as const,
  trainingGaps: (userId: string) => ['admin', 'trainingGaps', userId] as const,
};

/** Don't retry what retrying cannot fix (no role, missing RPC, bad body). */
const retryTransient = (failureCount: number, error: unknown) =>
  failureCount < 2 && (adminErrorKind(error) === 'network' || adminErrorKind(error) === 'failed');

// ---------------------------------------------------------------------------------------------
// Role

/** The signed-in account's admin role, or null (normal user). Drives the "Quản trị" Settings row. */
export function useAdminRole() {
  const { user } = useAuth();
  return useQuery({
    queryKey: adminKeys.role(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    retry: retryTransient,
    queryFn: async (): Promise<AdminRole | null> => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_whoami');
      if (error) {
        // Server without the admin migration: nobody is an admin.
        if (adminErrorKind(error) === 'unavailable') return null;
        throw error;
      }
      return parseAdminRole(data);
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Config: live version, draft, history

const historySchema = z.object({
  version: z.number().int(),
  note: z.string().nullable().optional(),
  published_at: z.string(),
  rolled_back_from: z.number().int().nullable().optional(),
  by: z.string().nullable().optional(),
});

const rawConfigSchema = z.object({
  live: z.object({ version: z.number().int(), body: z.unknown(), published_at: z.string() }).nullable().optional(),
  draft: z
    .object({
      body: z.unknown(),
      base_version: z.number().int(),
      updated_at: z.string(),
      updated_by_me: z.boolean().nullable().optional(),
    })
    .nullable()
    .optional(),
  history: z.array(historySchema).optional(),
});

export type ConfigHistoryEntry = {
  version: number;
  note: string | null;
  publishedAt: string;
  rolledBackFrom: number | null;
  by: string;
};

export type AdminConfig<T> = {
  /** Newest published version (null = never published: the app uses its built-in defaults). */
  live: { version: number; body: T | null; publishedAt: string } | null;
  draft: { body: T | null; baseVersion: number; updatedAt: string; updatedByMe: boolean } | null;
  history: ConfigHistoryEntry[];
};

/** `admin_get_config()` → typed. A body that fails its schema becomes `null` (never edited blindly). */
export function parseAdminConfig<K extends ConfigKey>(key: K, raw: unknown): AdminConfig<ConfigBody[K]> {
  const parsed = rawConfigSchema.parse(raw ?? {});
  const body = (value: unknown): ConfigBody[K] | null => {
    const r = SCHEMAS[key].safeParse(value);
    return r.success ? (r.data as ConfigBody[K]) : null;
  };
  return {
    live: parsed.live
      ? { version: parsed.live.version, body: body(parsed.live.body), publishedAt: parsed.live.published_at }
      : null,
    draft: parsed.draft
      ? {
          body: body(parsed.draft.body),
          baseVersion: parsed.draft.base_version,
          updatedAt: parsed.draft.updated_at,
          updatedByMe: parsed.draft.updated_by_me !== false,
        }
      : null,
    history: (parsed.history ?? []).map((h) => ({
      version: h.version,
      note: h.note?.trim() ? h.note.trim() : null,
      publishedAt: h.published_at,
      rolledBackFrom: h.rolled_back_from ?? null,
      by: h.by?.trim() || 'Admin',
    })),
  };
}

export function useAdminConfig<K extends ConfigKey>(key: K, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: adminKeys.config(key, user?.id ?? 'anonymous'),
    enabled: enabled && !!user && isSupabaseConfigured,
    retry: retryTransient,
    queryFn: async (): Promise<AdminConfig<ConfigBody[K]>> => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_get_config', { p_key: key });
      if (error) throw error;
      return parseAdminConfig(key, data);
    },
  });
}

/** Validated JSON body for the RPCs (throws a ZodError → `invalidBody`). */
function toBody<K extends ConfigKey>(key: K, body: ConfigBody[K]): Json {
  return SCHEMAS[key].parse(body) as unknown as Json;
}

export function useSaveDraft<K extends ConfigKey>(key: K) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: ConfigBody[K]) => {
      assertSupabase();
      const { error } = await supabase.rpc('admin_save_draft', { p_key: key, p_body: toBody(key, body) });
      if (error) throw error;
    },
    // Resolves after the refetch, so the screen never shows the old draft for a moment.
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'config', key] }),
  });
}

export function useDiscardDraft(key: ConfigKey) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      assertSupabase();
      const { error } = await supabase.rpc('admin_discard_draft', { p_key: key });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'config', key] }),
  });
}

/** How many recent sessions each threshold would have asked (ADM-22, counts only). */
export function useTrainingGaps(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: adminKeys.trainingGaps(user?.id ?? 'anonymous'),
    enabled: enabled && !!user && isSupabaseConfigured,
    retry: retryTransient,
    queryFn: async () => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_training_gaps');
      if (error) throw error;
      return parseTrainingGaps(data);
    },
  });
}

/** After a publish / roll back: admin screens and the live client config. */
function invalidatePublished(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: adminKeys.all }),
    qc.invalidateQueries({ queryKey: clientConfigQueryKey }),
  ]);
}

/** Publishes `body` as the next version (clears the draft). Resolves the new version number. */
export function usePublishConfig<K extends ConfigKey>(key: K) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, note }: { body: ConfigBody[K]; note?: string }): Promise<number> => {
      assertSupabase();
      const args: { p_key: string; p_body: Json; p_note?: string } = { p_key: key, p_body: toBody(key, body) };
      const trimmed = note?.trim().slice(0, 200);
      if (trimmed) args.p_note = trimmed;
      const { data, error } = await supabase.rpc('admin_publish_config', args);
      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidatePublished(qc),
  });
}

/** Publishes an older version's body again as a new version. Resolves the new version number. */
export function useRollbackConfig(key: ConfigKey) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (version: number): Promise<number> => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_rollback_config', { p_key: key, p_version: version });
      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidatePublished(qc),
  });
}
