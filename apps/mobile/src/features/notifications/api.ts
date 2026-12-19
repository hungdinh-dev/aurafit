import type { Json, Tables, TablesInsert } from '@aurafit/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import {
  isNotificationKind,
  isPushMutable,
  NOTIFICATION_TOPICS,
  type NotificationKind,
  type NotificationTopic,
  type PushMutable,
} from './kinds';
import type { DueReminder } from './reminders';

export type NotificationRow = Tables<'notifications'>;
export type NotificationPrefsRow = Tables<'notification_preferences'>;

/** A row whose kind this build knows (unknown kinds from a newer server are skipped). */
export type AppNotification = Omit<NotificationRow, 'kind' | 'params'> & {
  kind: NotificationKind;
  params: Record<string, unknown>;
};

export type PushPermission = 'default' | 'granted' | 'denied' | 'unsupported';

export type NotificationPrefs = {
  /** Types that are off: nothing is created. */
  mutedTopics: NotificationTopic[];
  /** Types kept in the inbox but not pushed, plus the timer pushes that are off. */
  pushMutedTopics: PushMutable[];
  maxRemindersPerDay: number;
  pushPermission: PushPermission | null;
  pushPermissionAt: string | null;
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  mutedTopics: [],
  pushMutedTopics: [],
  maxRemindersPerDay: 3,
  pushPermission: null,
  pushPermissionAt: null,
};
export const MAX_REMINDERS_MIN = 1;
export const MAX_REMINDERS_MAX = 6;
/** The server deletes older rows (close-day); the list never shows more. */
export const NOTIFICATION_TTL_DAYS = 30;

export const notificationKeys = {
  all: ['notifications'] as const,
  list: (uid: string) => ['notifications', 'list', uid] as const,
  prefs: (uid: string) => ['notifications', 'prefs', uid] as const,
};

function toAppNotification(row: NotificationRow): AppNotification | null {
  if (!isNotificationKind(row.kind)) return null;
  const params = row.params !== null && typeof row.params === 'object' && !Array.isArray(row.params) ? row.params : {};
  return { ...row, kind: row.kind, params: params as Record<string, unknown> };
}

/** In-app notifications of the last 30 days, newest first (NTF-01). Empty without an account. */
export function useNotifications() {
  const { user } = useAuth();
  return useQuery({
    queryKey: notificationKeys.list(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    // Server-written rows (close-day at 03:00, friend requests) show up on focus / remount.
    staleTime: 60_000,
    queryFn: async (): Promise<AppNotification[]> => {
      assertSupabase();
      const since = new Date(Date.now() - NOTIFICATION_TTL_DAYS * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user!.id)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []).map(toAppNotification).filter((n): n is AppNotification => n !== null);
    },
  });
}

/** Unread count for the bell badge. 0 while loading or signed out. */
export function useUnreadNotificationCount(): number {
  const list = useNotifications();
  return (list.data ?? []).filter((n) => n.read_at === null).length;
}

/** Marks one notification read / unread (tap on a row toggles, Notifications.dc.html). */
export function useSetNotificationRead() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = notificationKeys.list(user?.id ?? 'anonymous');
  return useMutation({
    mutationFn: async ({ id, read }: { id: string; read: boolean }) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const { error } = await supabase
        .from('notifications')
        .update({ read_at: read ? new Date().toISOString() : null })
        .eq('id', id)
        .eq('user_id', user.id);
      if (error) throw error;
    },
    onMutate: async ({ id, read }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<AppNotification[]>(key);
      qc.setQueryData<AppNotification[]>(key, (old) =>
        old?.map((n) => (n.id === id ? { ...n, read_at: read ? new Date().toISOString() : null } : n)),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = notificationKeys.list(user?.id ?? 'anonymous');
  return useMutation({
    mutationFn: async () => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const { error } = await supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .is('read_at', null);
      if (error) throw error;
    },
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<AppNotification[]>(key);
      const now = new Date().toISOString();
      qc.setQueryData<AppNotification[]>(key, (old) => old?.map((n) => (n.read_at ? n : { ...n, read_at: now })));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

/** Inserts the app's own reminders (RLS allows only the three reminder kinds). Duplicates are ignored. */
export function useInsertReminders() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (items: DueReminder[]) => {
      assertSupabase();
      if (!user || items.length === 0) return;
      const rows: TablesInsert<'notifications'>[] = items.map((r) => ({
        user_id: user.id,
        kind: r.kind,
        params: r.params as Json,
        link: r.link,
        dedupe_key: r.dedupeKey,
      }));
      const { error } = await supabase
        .from('notifications')
        .upsert(rows, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

function toPrefs(row: NotificationPrefsRow | null): NotificationPrefs {
  if (!row) return DEFAULT_NOTIFICATION_PREFS;
  const topics = new Set<string>(NOTIFICATION_TOPICS);
  const perm = row.push_permission;
  return {
    mutedTopics: row.muted_topics.filter((t): t is NotificationTopic => topics.has(t)),
    pushMutedTopics: row.push_muted_topics.filter(isPushMutable),
    maxRemindersPerDay: row.max_reminders_per_day,
    pushPermission: perm === 'default' || perm === 'granted' || perm === 'denied' || perm === 'unsupported' ? perm : null,
    pushPermissionAt: row.push_permission_at,
  };
}

/** NTF-02 settings (defaults when the user never changed them). */
export function useNotificationPrefs() {
  const { user } = useAuth();
  return useQuery({
    queryKey: notificationKeys.prefs(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<NotificationPrefs> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', user!.id)
        .maybeSingle();
      if (error) throw error;
      return toPrefs(data);
    },
  });
}

export type NotificationPrefsPatch = Partial<NotificationPrefs>;

/** Saves a change (upsert: the row is created on the first change). Optimistic. */
export function useUpdateNotificationPrefs() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = notificationKeys.prefs(user?.id ?? 'anonymous');
  return useMutation({
    // One save at a time, in tap order (quick switch / stepper taps).
    scope: { id: 'notification-prefs' },
    mutationFn: async (patch: NotificationPrefsPatch) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const row: TablesInsert<'notification_preferences'> = { user_id: user.id };
      if (patch.mutedTopics) row.muted_topics = patch.mutedTopics;
      if (patch.pushMutedTopics) row.push_muted_topics = patch.pushMutedTopics;
      if (patch.maxRemindersPerDay !== undefined) row.max_reminders_per_day = patch.maxRemindersPerDay;
      if (patch.pushPermission !== undefined) row.push_permission = patch.pushPermission;
      if (patch.pushPermissionAt !== undefined) row.push_permission_at = patch.pushPermissionAt;
      const { error } = await supabase.from('notification_preferences').upsert(row, { onConflict: 'user_id' });
      if (error) throw error;
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<NotificationPrefs>(key);
      qc.setQueryData<NotificationPrefs>(key, { ...(prev ?? DEFAULT_NOTIFICATION_PREFS), ...patch });
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}
