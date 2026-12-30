/**
 * Re-authentication before publishing / rolling back. The server wants a sign-in within the last
 * 15 minutes (`private.recent_sign_in(900)` → `reauth_required`); signing in with Google again
 * creates a fresh session for the same account. On the web that leaves the page, so the screen's
 * unsaved work travels in the return ticket (lib/authReturn) and is read back here.
 */
import { surveyConfigSchema } from '@/features/appConfig/survey';
import { loadAuthReturn, type AuthReturnPath, type AuthReturnTicket } from '@/lib/authReturn';
import { z } from '@/lib/zod';

/** `private.recent_sign_in(900)`. */
export const REAUTH_WINDOW_MINUTES = 15;

const purpose = z.enum(['publish', 'rollback']);
export type ReauthPurpose = z.infer<typeof purpose>;

export const themeReturnSchema = z.object({
  purpose,
  /** The palette on screen; null = nothing changed yet. Typed hex fields may still be invalid. */
  edit: z.object({ choice: z.string(), draft: z.object({ dark: z.string().max(20), light: z.string().max(20) }) }).nullable(),
});

export const surveyReturnSchema = z.object({
  purpose,
  /** Unsaved questions; null = the draft on the server is what is being published. */
  edits: surveyConfigSchema.nullable(),
  note: z.string().max(200),
});

export const trainingReturnSchema = z.object({
  purpose,
  /** Unsaved rules; null = nothing changed. They may still be unpublishable, so no limits here. */
  edits: z.object({ remind: z.boolean(), remindAfterMin: z.number(), autoEndHours: z.number() }).nullable(),
  note: z.string().max(200),
});

export type TrainingReturn = z.infer<typeof trainingReturnSchema>;
export type ThemeReturn = z.infer<typeof themeReturnSchema>;
export type SurveyReturn = z.infer<typeof surveyReturnSchema>;

/** The screen's own work from a ticket, or null when it belongs to another screen / account / shape. */
export function returnedWork<T>(
  ticket: AuthReturnTicket | null,
  path: AuthReturnPath,
  userId: string | null,
  schema: z.ZodType<T>
): { data: T; confirmed: boolean } | null {
  if (!ticket || ticket.path !== path || ticket.userId !== userId) return null;
  const parsed = schema.safeParse(ticket.data);
  return parsed.success ? { data: parsed.data, confirmed: ticket.confirmed } : null;
}

export const loadReturnedWork = <T>(path: AuthReturnPath, userId: string | null, schema: z.ZodType<T>) =>
  returnedWork(loadAuthReturn(), path, userId, schema);
