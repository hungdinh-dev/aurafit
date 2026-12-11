/**
 * Re-authentication before publishing / rolling back (server: `private.recent_sign_in(900)` →
 * `reauth_required`). The app sends a 6-digit code to the account's own email; verifying it
 * signs the same user in again, which refreshes the sign-in time the server checks.
 */
import { OTP_RESEND_SECONDS, OTP_TTL_SECONDS } from '@/lib/auth';

/** `private.recent_sign_in(900)`. */
export const REAUTH_WINDOW_MINUTES = 15;

/** "hung.dev@gmail.com" → "h•••v@gmail.com", "an@x.vn" → "a•••@x.vn". */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return email;
  const local = email.slice(0, at);
  const domain = email.slice(at);
  const first = local.slice(0, 1);
  const last = local.length > 2 ? local.slice(-1) : '';
  return `${first}•••${last}${domain}`;
}

export type SentCode = { email: string; sentAt: number };

/**
 * Last code sent this app session (memory only). Reopening the step within the code lifetime goes
 * straight to the code field instead of sending (and rate-limiting) another email.
 */
let lastSent: SentCode | null = null;

export function rememberSentCode(sent: SentCode | null): void {
  lastSent = sent;
}

/** The code sent to `email` that can still be used, if any. */
export function usableSentCode(email: string, now = Date.now()): SentCode | null {
  if (!lastSent || lastSent.email.toLowerCase() !== email.toLowerCase()) return null;
  return now - lastSent.sentAt < OTP_TTL_SECONDS * 1000 ? lastSent : null;
}

export type CodeState = {
  expired: boolean;
  /** Seconds until "Resend" is allowed. */
  resendIn: number;
  /** The digits typed are the ones the server just refused. */
  wrong: boolean;
};

export function codeState(sent: SentCode | null, code: string, failedCode: string | null, now: number): CodeState {
  if (!sent) return { expired: false, resendIn: 0, wrong: false };
  const expired = now - sent.sentAt >= OTP_TTL_SECONDS * 1000;
  const resendIn = Math.min(OTP_RESEND_SECONDS, Math.max(0, Math.ceil((sent.sentAt + OTP_RESEND_SECONDS * 1000 - now) / 1000)));
  return { expired, resendIn, wrong: !expired && failedCode !== null && code === failedCode };
}
