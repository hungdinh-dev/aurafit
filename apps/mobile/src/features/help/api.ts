import { useMutation } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';

import { useLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { z } from '@/lib/zod';

import { appInfo } from './appInfo';

/** `feedback.kind` (supabase/migrations/20261210070000_feedback.sql). */
export const FEEDBACK_KINDS = ['idea', 'bug', 'ai_wrong'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_BODY_MAX = 1000;
export const FEEDBACK_DISH_MAX = 120;

export const FeedbackDraftSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  body: z.string().trim().min(1).max(FEEDBACK_BODY_MAX),
  dishName: z.string().trim().max(FEEDBACK_DISH_MAX),
});
export type FeedbackDraft = z.input<typeof FeedbackDraftSchema>;

export function isFeedbackKind(value: unknown): value is FeedbackKind {
  return typeof value === 'string' && (FEEDBACK_KINDS as readonly string[]).includes(value);
}

/** Why sending failed – the screen picks the copy and whether to offer share / copy. */
export type FeedbackError = 'not_signed_in' | 'invalid' | 'unavailable' | 'rate_limited' | 'network' | 'unknown';

export class FeedbackSendError extends Error {
  constructor(readonly reason: FeedbackError) {
    super(`feedback_${reason}`);
    this.name = 'FeedbackSendError';
  }
}

/**
 * Maps a PostgREST / fetch error to a reason. `unavailable` = the server is not ready for feedback
 * yet (migration not applied: PGRST205 / 42P01, or grants missing: 42501).
 */
export function classifyFeedbackError(error: unknown): FeedbackError {
  if (error instanceof FeedbackSendError) return error.reason;
  const e = (error ?? {}) as { code?: unknown; message?: unknown; status?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const message = typeof e.message === 'string' ? e.message : '';
  if (message.includes('feedback_rate_limited')) return 'rate_limited';
  if (code === 'PGRST205' || code === '42P01' || code === '42501' || code === 'PGRST204' || e.status === 404) {
    return 'unavailable';
  }
  if (/network|fetch|timed? ?out|offline/i.test(message)) return 'network';
  return 'unknown';
}

/** Short reference shown after sending ("#FB-3F9A1C"), derived from the row id. */
export function feedbackRef(id: string): string {
  return `FB-${id.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

/** Row sent to `public.feedback` – only the client-writable columns (no user_id / created_at). */
type FeedbackInsert = {
  id: string;
  kind: FeedbackKind;
  body: string;
  dish_name: string | null;
  app_version: string;
  platform: 'ios' | 'android' | 'web';
  locale: 'vi' | 'en';
};

/**
 * `feedback` is not in the generated `Database` types until the migration is applied and
 * @aurafit/db is regenerated, so the insert goes through this narrow untyped view of the client.
 */
type UntypedInsert = {
  from(table: 'feedback'): { insert(row: FeedbackInsert): PromiseLike<{ error: unknown }> };
};

/**
 * Sends the feedback form (insert-only RLS; `return=minimal`, so no SELECT is needed). Adds the
 * app version, platform and UI language automatically; the user id is set by the database.
 * Resolves with the row id and a short reference.
 */
export function useSendFeedback() {
  const { user } = useAuth();
  const [language] = useLanguage();
  return useMutation({
    mutationFn: async (draft: FeedbackDraft): Promise<{ id: string; ref: string }> => {
      const parsed = FeedbackDraftSchema.safeParse(draft);
      if (!parsed.success) throw new FeedbackSendError('invalid');
      if (!user) throw new FeedbackSendError('not_signed_in');
      if (!isSupabaseConfigured) throw new FeedbackSendError('unavailable');
      const info = appInfo();
      const id = randomUUID();
      const { error } = await (supabase as unknown as UntypedInsert).from('feedback').insert({
        id,
        kind: parsed.data.kind,
        body: parsed.data.body,
        dish_name: parsed.data.kind === 'ai_wrong' && parsed.data.dishName ? parsed.data.dishName : null,
        app_version: info.version.slice(0, 40),
        platform: info.platform,
        locale: language,
      });
      if (error) throw new FeedbackSendError(classifyFeedbackError(error));
      return { id, ref: feedbackRef(id) };
    },
  });
}
