/**
 * Account & security (55), sessions & sign-in history (56), data & privacy (58).
 * Server: supabase/migrations/20261210060000_account_privacy.sql + Edge Functions export-data and
 * delete-account. Until those are applied the calls fail with "not found" → `isMissingBackend()`.
 */
import type { SupabaseClient, User, UserIdentity } from '@supabase/supabase-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { LEAVES_PAGE, linkGoogle, requestEmailChange, signOutOtherDevices, unlinkIdentity, useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { z } from '@/lib/zod';

import { CONSENT_VERSIONS, consentInsert, type ConsentPurpose, type ConsentRecord } from './consents';
import { isMissingBackend } from './errors';
import { ExportSchema, exportFileContents, exportFileName, summarizeExport, type ExportSummary } from './exportData';
import { saveJsonFile, type SaveResult } from './saveFile';

/** The account_privacy tables / RPCs are newer than the generated @aurafit/db types. */
const db = supabase as unknown as SupabaseClient;

/** Days before an account requested for deletion is erased (delete-account ACCOUNT_DELETION_GRACE_DAYS). */
export const DELETION_GRACE_DAYS = 30;

export const accountKeys = {
  all: ['account'] as const,
  user: (userId: string) => ['account', 'user', userId] as const,
  sessions: (userId: string) => ['account', 'sessions', userId] as const,
  history: (userId: string, days: number) => ['account', 'history', userId, days] as const,
  consents: (userId: string) => ['account', 'consents', userId] as const,
};

/** Don't retry a feature the server doesn't have yet. */
const retryUnlessMissing = (failureCount: number, error: unknown) => !isMissingBackend(error) && failureCount < 2;

// ---------------------------------------------------------------------------------------------
// Account (screen 55)

/** The signed-in user fresh from Supabase Auth (email, pending `new_email`, identities). */
export function useAccountUser() {
  const { user } = useAuth();
  return useQuery({
    queryKey: accountKeys.user(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    placeholderData: user ?? undefined,
    queryFn: async (): Promise<User> => {
      assertSupabase();
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      return data.user;
    },
  });
}

export function useUpdateDisplayName() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (name: string) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const value = name.trim().slice(0, 60);
      const { error } = await supabase
        .from('profiles')
        .update({ display_name: value === '' ? null : value })
        .eq('user_id', user.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  });
}

export function useRequestEmailChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => requestEmailChange(email),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['account', 'user'] }),
  });
}

export function useLinkGoogle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: linkGoogle,
    meta: LEAVES_PAGE,
    onSuccess: (result) => {
      if (result === 'success') void qc.invalidateQueries({ queryKey: ['account', 'user'] });
    },
  });
}

export function useUnlinkIdentity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (identity: UserIdentity) => unlinkIdentity(identity),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['account', 'user'] }),
  });
}

// ---------------------------------------------------------------------------------------------
// Sessions & sign-in history (screen 56)

const SessionRowSchema = z.object({
  id: z.string(),
  created_at: z.string().nullable(),
  last_active_at: z.string().nullable(),
  user_agent: z.string().nullable(),
  ip_masked: z.string().nullable(),
  method: z.string().nullable(),
  is_current: z.boolean(),
});
export type SessionRow = z.infer<typeof SessionRowSchema>;

const HistoryRowSchema = z.object({
  id: z.string(),
  session_id: z.string(),
  signed_in_at: z.string(),
  method: z.string().nullable(),
  user_agent: z.string().nullable(),
  ip_masked: z.string().nullable(),
  is_current: z.boolean(),
  is_active: z.boolean(),
});
export type HistoryRow = z.infer<typeof HistoryRowSchema>;

/** Devices signed in to the account (public.my_sessions). */
export function useMySessions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: accountKeys.sessions(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    retry: retryUnlessMissing,
    queryFn: async (): Promise<SessionRow[]> => {
      assertSupabase();
      const { data, error } = await db.rpc('my_sessions');
      if (error) throw error;
      return z.array(SessionRowSchema).parse(data ?? []);
    },
  });
}

/** Sign-ins of the last `days` days (public.my_sign_in_history). */
export function useSignInHistory(days = 30) {
  const { user } = useAuth();
  return useQuery({
    queryKey: accountKeys.history(user?.id ?? 'anonymous', days),
    enabled: !!user && isSupabaseConfigured,
    retry: retryUnlessMissing,
    queryFn: async (): Promise<HistoryRow[]> => {
      assertSupabase();
      const { data, error } = await db.rpc('my_sign_in_history', { p_days: days });
      if (error) throw error;
      return z.array(HistoryRowSchema).parse(data ?? []);
    },
  });
}

/** Signs one other device out (public.revoke_my_session). */
export function useRevokeSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (sessionId: string): Promise<boolean> => {
      assertSupabase();
      const { data, error } = await db.rpc('revoke_my_session', { p_session_id: sessionId });
      if (error) throw error;
      return data === true;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: accountKeys.all }),
  });
}

/** Signs every other device out (built into Supabase Auth – works without the migration). */
export function useSignOutOtherDevices() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: signOutOtherDevices,
    onSettled: () => qc.invalidateQueries({ queryKey: accountKeys.all }),
  });
}

// ---------------------------------------------------------------------------------------------
// Consents (screen 58, ACC-07)

const ConsentRowSchema = z.object({
  purpose: z.string(),
  granted: z.boolean(),
  policy_version: z.string(),
  created_at: z.string(),
});

export function useConsents() {
  const { user } = useAuth();
  return useQuery({
    queryKey: accountKeys.consents(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    retry: retryUnlessMissing,
    queryFn: async (): Promise<ConsentRecord[]> => {
      assertSupabase();
      const { data, error } = await db
        .from('consent_records')
        .select('purpose, granted, policy_version, created_at')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      return z.array(ConsentRowSchema).parse(data ?? []);
    },
  });
}

/** Records a new choice (append-only log); the screen updates at once and rolls back on error. */
export function useSetConsent() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = accountKeys.consents(user?.id ?? 'anonymous');
  return useMutation({
    mutationFn: async ({ purpose, granted }: { purpose: ConsentPurpose; granted: boolean }) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const { data, error } = await db
        .from('consent_records')
        .insert(consentInsert(purpose, granted))
        .select('purpose, granted, policy_version, created_at')
        .single();
      if (error) throw error;
      return ConsentRowSchema.parse(data);
    },
    onMutate: async ({ purpose, granted }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<ConsentRecord[]>(key);
      const optimistic: ConsentRecord = {
        purpose,
        granted,
        policy_version: CONSENT_VERSIONS[purpose],
        created_at: new Date().toISOString(),
      };
      qc.setQueryData<ConsentRecord[]>(key, (rows) => [optimistic, ...(rows ?? [])]);
      return { previous };
    },
    onError: (_error, _vars, context) => qc.setQueryData(key, context?.previous),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

// ---------------------------------------------------------------------------------------------
// Download my data (ACC-05) · delete account (ACC-06)

export type ExportOutcome = ExportSummary & { fileName: string; result: SaveResult };

/** Edge Function export-data → JSON file (web: download · iOS: share sheet). */
export function useExportData() {
  return useMutation({
    mutationFn: async (): Promise<ExportOutcome> => {
      assertSupabase();
      const { data, error } = await supabase.functions.invoke('export-data', { body: {} });
      if (error) throw error;
      const parsed = ExportSchema.safeParse(data);
      if (!parsed.success) throw new Error('invalid_export');
      const fileName = exportFileName(new Date());
      const result = await saveJsonFile(fileName, exportFileContents(parsed.data));
      return { ...summarizeExport(parsed.data), fileName, result };
    },
  });
}

const DeletionSchema = z.object({
  status: z.literal('scheduled'),
  scheduled_for: z.string(),
  grace_days: z.number(),
});
export type ScheduledDeletion = z.infer<typeof DeletionSchema>;

/**
 * Edge Function delete-account: schedules the erasure after the grace period and signs the user
 * out on every device on the server. The caller then signs out locally.
 */
export function useRequestAccountDeletion() {
  return useMutation({
    mutationFn: async (): Promise<ScheduledDeletion> => {
      assertSupabase();
      const { data, error } = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
      if (error) throw error;
      return DeletionSchema.parse(data);
    },
  });
}
