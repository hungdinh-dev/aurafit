import { kv } from './storage';
import { z } from './zod';

/**
 * "Come back here" ticket for a Google confirmation started by someone who is already signed in
 * (admin publish / roll back). On the web Google takes over the whole page, so everything in memory
 * is lost: the screen leaves its unsaved work here and /auth/callback opens that screen again.
 * Written only by `signInWithGoogle({ returnTicket })`; every other sign-in, linking an account and
 * signing out clear it. Valid for as long as the server accepts the sign-in as recent.
 */
const KEY = 'aurafit.auth.return';
export const AUTH_RETURN_TTL_MS = 15 * 60 * 1000;

const ticketSchema = z.object({
  /** Only these screens can be returned to. */
  path: z.enum(['/admin/theme', '/admin/survey', '/admin/training']),
  /** The account that has to confirm. */
  userId: z.string().min(1),
  savedAt: z.number(),
  /** Set by /auth/callback once the same account has signed in again. */
  confirmed: z.boolean(),
  /** The screen's own unsaved work; the screen validates it. */
  data: z.unknown(),
});
export type AuthReturnTicket = z.infer<typeof ticketSchema>;
export type AuthReturnPath = AuthReturnTicket['path'];
export type AuthReturnRequest = Pick<AuthReturnTicket, 'path' | 'userId' | 'data'>;

export function parseAuthReturn(raw: string | null, now: number): AuthReturnTicket | null {
  if (!raw) return null;
  try {
    const parsed = ticketSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const age = now - parsed.data.savedAt;
    return age >= 0 && age < AUTH_RETURN_TTL_MS ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveAuthReturn(request: AuthReturnRequest): void {
  const ticket: AuthReturnTicket = { ...request, savedAt: Date.now(), confirmed: false };
  kv.setString(KEY, JSON.stringify(ticket));
}

export const loadAuthReturn = (): AuthReturnTicket | null => parseAuthReturn(kv.getString(KEY), Date.now());

export function confirmAuthReturn(ticket: AuthReturnTicket): void {
  kv.setString(KEY, JSON.stringify({ ...ticket, confirmed: true }));
}

export const clearAuthReturn = (): void => kv.remove(KEY);

/**
 * What /auth/callback does with the ticket: nothing to resume, go back to the screen, or a
 * different Google account was picked (that sign-in replaced the session of the one confirming).
 */
export function authReturnOutcome(ticket: AuthReturnTicket | null, userId: string | null): 'none' | 'resume' | 'wrongAccount' {
  if (!ticket || !userId) return 'none';
  return ticket.userId === userId ? 'resume' : 'wrongAccount';
}
