/**
 * Data of the admin pages (ADM-02, 03, 06, 07, 12, 16, 17): one RPC per page, role checked on the
 * server (supabase/migrations/20261229130000_admin_pages.sql). Counts and masked accounts only –
 * never health data, food names or full e-mail addresses.
 */
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { z } from '@/lib/zod';

import { adminErrorKind } from './errors';

export const ADMIN_RANGES = [7, 30, 90] as const;
export type AdminRange = (typeof ADMIN_RANGES)[number];

const int = z.number().int();
const dayCount = z.object({ date: z.string() });

export const overviewSchema = z.object({
  from: z.string(),
  to: z.string(),
  generated_at: z.string(),
  accounts: z.object({ total: int, new: int }),
  active: z.object({ today: int, week: int, period: int, by_day: z.array(dayCount.extend({ users: int, meals: int })) }),
  meals: z.object({
    total: int,
    per_active_day: z.number().nullable(),
    by_source: z.object({ photo: int, text: int, library: int, recent: int, barcode: int }),
  }),
  ai: z.object({ calls: int, errors: int, cost_usd: z.number() }),
  usage: z.object({ consenting: int, screens: z.array(z.object({ name: z.string(), opens: int, users: int })) }),
  todo: z.object({ feedback_open: int, deletions_scheduled: int, cron_failed_24h: int.nullable(), app_errors_7d: int }),
});
export type AdminOverview = z.infer<typeof overviewSchema>;

export const aiUsageSchema = z.object({
  from: z.string(),
  to: z.string(),
  generated_at: z.string(),
  totals: z.object({
    calls: int,
    ok: int,
    errors: int,
    quota_exceeded: int,
    users: int,
    input_tokens: int,
    output_tokens: int,
    cost_usd: z.number(),
    p50_ms: z.number().nullable(),
    p95_ms: z.number().nullable(),
  }),
  today: z.object({ calls: int, errors: int, cost_usd: z.number() }),
  month: z.object({ from: z.string(), cost_usd: z.number() }),
  by_day: z.array(dayCount.extend({ calls: int, errors: int, cost_usd: z.number() })),
  by_kind: z.array(
    z.object({
      kind: z.string(),
      model: z.string(),
      calls: int,
      errors: int,
      quota_exceeded: int,
      input_tokens: int,
      output_tokens: int,
      cost_usd: z.number(),
      p95_ms: z.number().nullable(),
    }),
  ),
  wrong_reports: int,
  recent: z.array(
    z.object({
      at: z.string(),
      kind: z.string(),
      model: z.string(),
      status: z.string(),
      error: z.string().nullable(),
      latency_ms: z.number().nullable(),
      user_code: z.string(),
    }),
  ),
});
export type AdminAiUsage = z.infer<typeof aiUsageSchema>;

export const systemHealthSchema = z.object({
  generated_at: z.string(),
  cron: z.array(
    z.object({
      job: z.string(),
      schedule: z.string(),
      active: z.boolean(),
      last_run_at: z.string().nullable(),
      last_status: z.string().nullable(),
      last_duration_ms: z.number().nullable(),
      runs_24h: int,
      failed_24h: int,
      last_error: z.string().nullable(),
    }),
  ),
  http: z
    .object({
      since: z.string().nullable(),
      ok: int,
      failed: int,
      last_failed_at: z.string().nullable(),
      last_failed_status: int.nullable(),
    })
    .nullable(),
  close_day: z.object({ accounts: int, behind: int, oldest_closed: z.string().nullable() }),
  push: z.object({
    devices: int,
    waiting: int,
    oldest_waiting_at: z.string().nullable(),
    sent_24h: int,
    skipped_24h: int,
    scheduled: int,
  }),
  deletions: z.object({ scheduled: int, next_at: z.string().nullable(), with_error: int }),
  database: z.object({ size_bytes: z.number() }),
  storage: z.object({ size_bytes: z.number(), files: int }),
  app_errors: z.object({
    consenting: int,
    items: z.array(
      z.object({
        screen: z.string(),
        detail: z.string().nullable(),
        count: int,
        users: int,
        last_at: z.string(),
        app_version: z.string().nullable(),
      }),
    ),
  }),
});
export type AdminSystemHealth = z.infer<typeof systemHealthSchema>;

export const FEEDBACK_STATUSES = ['new', 'in_progress', 'done'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
export type FeedbackFilter = 'open' | FeedbackStatus | 'all';
export type FeedbackKindFilter = 'idea' | 'bug' | 'ai_wrong' | null;
/** Limit of `feedback_handling.note`. */
export const FEEDBACK_NOTE_MAX = 500;

const feedbackItemSchema = z.object({
  id: z.string(),
  kind: z.enum(['idea', 'bug', 'ai_wrong']),
  body: z.string(),
  dish_name: z.string().nullable(),
  has_meal: z.boolean(),
  app_version: z.string(),
  platform: z.string(),
  locale: z.string().nullable(),
  created_at: z.string(),
  status: z.enum(FEEDBACK_STATUSES),
  note: z.string().nullable(),
  handled_at: z.string().nullable(),
  handled_by: z.string().nullable(),
  user_code: z.string(),
  email_masked: z.string().nullable(),
});
export type AdminFeedback = z.infer<typeof feedbackItemSchema>;

export const feedbackListSchema = z.object({
  counts: z.object({ new: int, in_progress: int, done: int }),
  items: z.array(feedbackItemSchema),
  has_more: z.boolean(),
});

export const USER_FILTERS = ['all', 'active', 'deleting', 'not_onboarded'] as const;
export type UserFilter = (typeof USER_FILTERS)[number];

export const usersListSchema = z.object({
  counts: z.object({ all: int, active: int, deleting: int, not_onboarded: int }),
  total: int,
  items: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      username: z.string().nullable(),
      email_masked: z.string().nullable(),
      providers: z.array(z.string()),
      created_at: z.string(),
      last_active_on: z.string().nullable(),
      last_sign_in_at: z.string().nullable(),
      status: z.enum(['active', 'deleting', 'banned']),
      deletes_at: z.string().nullable(),
      onboarded: z.boolean(),
      admin_role: z.string().nullable(),
      ai_calls_30d: int,
    }),
  ),
});
export type AdminUserRow = z.infer<typeof usersListSchema>['items'][number];

export const signInsSchema = z.object({
  from: z.string(),
  to: z.string(),
  generated_at: z.string(),
  totals: z.object({ sign_ins: int, last_24h: int, users: int, new_devices: int }),
  by_day: z.array(dayCount.extend({ sign_ins: int })),
  items: z.array(
    z.object({
      at: z.string(),
      user_code: z.string(),
      email_masked: z.string().nullable(),
      admin_role: z.string().nullable(),
      method: z.string().nullable(),
      user_agent: z.string().nullable(),
      ip_masked: z.string().nullable(),
      new_device: z.boolean(),
    }),
  ),
  has_more: z.boolean(),
});
export type AdminSignIn = z.infer<typeof signInsSchema>['items'][number];

/** Prefixes of `admin_audit_log.action`. */
export const AUDIT_GROUPS = ['config', 'feedback', 'users'] as const;
export type AuditGroup = (typeof AUDIT_GROUPS)[number];

export const auditListSchema = z.object({
  total: int,
  items: z.array(
    z.object({
      id: int,
      at: z.string(),
      actor: z.string().nullable(),
      role: z.string().nullable(),
      action: z.string(),
      target: z.string().nullable(),
      detail: z.unknown(),
    }),
  ),
  has_more: z.boolean(),
});
export type AdminAuditRow = z.infer<typeof auditListSchema>['items'][number];

// ---------------------------------------------------------------------------------------------
// Hooks

const PAGE_SIZE = 25;

const key = (page: string, userId: string | undefined, ...rest: unknown[]) =>
  ['admin', 'data', page, userId ?? 'anonymous', ...rest] as const;

/** Don't retry what retrying cannot fix (no role, missing RPC, bad argument). */
const retryTransient = (failureCount: number, error: unknown) => {
  const kind = adminErrorKind(error);
  return failureCount < 2 && (kind === 'network' || kind === 'failed');
};

function useAdminBase(enabled: boolean) {
  const { user } = useAuth();
  return { userId: user?.id, base: { enabled: enabled && !!user && isSupabaseConfigured, retry: retryTransient, staleTime: 60_000 } };
}

export function useAdminOverview(days: AdminRange, enabled: boolean) {
  const { userId, base } = useAdminBase(enabled);
  return useQuery({
    ...base,
    queryKey: key('overview', userId, days),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_overview', { p_days: days });
      if (error) throw error;
      return overviewSchema.parse(data);
    },
  });
}

export function useAdminAiUsage(days: AdminRange, enabled: boolean) {
  const { userId, base } = useAdminBase(enabled);
  return useQuery({
    ...base,
    queryKey: key('ai', userId, days),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_ai_usage', { p_days: days });
      if (error) throw error;
      return aiUsageSchema.parse(data);
    },
  });
}

export function useAdminSystemHealth(enabled: boolean) {
  const { userId, base } = useAdminBase(enabled);
  return useQuery({
    ...base,
    queryKey: key('system', userId),
    queryFn: async () => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_system_health');
      if (error) throw error;
      return systemHealthSchema.parse(data);
    },
  });
}

export function useAdminFeedback(filter: FeedbackFilter, kind: FeedbackKindFilter, enabled: boolean) {
  const { userId, base } = useAdminBase(enabled);
  return useInfiniteQuery({
    ...base,
    queryKey: key('feedback', userId, filter, kind),
    placeholderData: keepPreviousData,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_feedback_list', {
        p_status: filter,
        p_kind: kind ?? undefined,
        p_before: pageParam ?? undefined,
        p_limit: PAGE_SIZE,
      });
      if (error) throw error;
      return feedbackListSchema.parse(data);
    },
    getNextPageParam: (last) => (last.has_more ? (last.items.at(-1)?.created_at ?? null) : null),
  });
}

/** Status and internal note of one message (an empty note clears the stored one). The lists and the overview load again afterwards. */
export function useUpdateFeedback() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: { id: string; status: FeedbackStatus; note: string | null }) => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_feedback_update', {
        p_id: input.id,
        p_status: input.status,
        p_note: input.note?.trim() || undefined,
      });
      if (error) throw error;
      return feedbackItemSchema.parse(data);
    },
    onSuccess: () =>
      Promise.all(
        ['feedback', 'overview', 'audit'].map((page) => queryClient.invalidateQueries({ queryKey: key(page, user?.id) })),
      ),
  });
}

/** `query`: a full e-mail, username or user id; '' = the list. Each search is written to the audit log. */
export function useAdminUsers(query: string, filter: UserFilter, enabled: boolean) {
  const { userId, base } = useAdminBase(enabled);
  return useInfiniteQuery({
    ...base,
    queryKey: key('users', userId, query, filter),
    // Every search leaves a line in the audit log: do not repeat it on focus or remount.
    staleTime: query ? Infinity : base.staleTime,
    placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_users_list', {
        p_query: query || undefined,
        p_filter: filter,
        p_offset: pageParam,
        p_limit: PAGE_SIZE,
      });
      if (error) throw error;
      return usersListSchema.parse(data);
    },
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0);
      return last.items.length > 0 && loaded < last.total ? loaded : null;
    },
  });
}

export function useAdminSignIns(days: AdminRange, enabled: boolean) {
  const { userId, base } = useAdminBase(enabled);
  return useInfiniteQuery({
    ...base,
    queryKey: key('signIns', userId, days),
    placeholderData: keepPreviousData,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_sign_ins', {
        p_days: days,
        p_before: pageParam ?? undefined,
        p_limit: PAGE_SIZE,
      });
      if (error) throw error;
      return signInsSchema.parse(data);
    },
    getNextPageParam: (last) => (last.has_more ? (last.items.at(-1)?.at ?? null) : null),
  });
}

export function useAdminAudit(group: AuditGroup | null, enabled: boolean) {
  const { userId, base } = useAdminBase(enabled);
  return useInfiniteQuery({
    ...base,
    queryKey: key('audit', userId, group),
    placeholderData: keepPreviousData,
    initialPageParam: null as number | null,
    queryFn: async ({ pageParam }) => {
      assertSupabase();
      const { data, error } = await supabase.rpc('admin_audit_list', {
        p_action: group ?? undefined,
        p_before: pageParam ?? undefined,
        p_limit: PAGE_SIZE,
      });
      if (error) throw error;
      return auditListSchema.parse(data);
    },
    getNextPageParam: (last) => (last.has_more ? (last.items.at(-1)?.id ?? null) : null),
  });
}
