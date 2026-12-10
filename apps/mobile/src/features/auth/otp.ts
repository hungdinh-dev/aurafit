import { useEffect, useState } from 'react';

import { OTP_TTL_SECONDS } from '@/lib/auth';
import { kv } from '@/lib/storage';

/**
 * The code request in progress. Persisted so a reload – or iOS killing the home-screen app while
 * the user reads the code in Mail – reopens the code step instead of the email form.
 */
export type PendingOtp = { email: string; sentAt: number };

const KEY = 'aurafit.auth.pendingOtp';

export const OTP_LENGTH = 6;

/** Keep digits only, max 6 – accepts pasted "123 456", "123-456" or "Your code: 123456". */
export function sanitizeOtp(input: string): string {
  return input.replace(/\D/g, '').slice(0, OTP_LENGTH);
}

/** Parse a stored request; null when missing, malformed or older than the code lifetime. */
export function parsePendingOtp(raw: string | null, now = Date.now()): PendingOtp | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingOtp> | null;
    if (
      typeof value?.email === 'string' &&
      typeof value.sentAt === 'number' &&
      value.sentAt <= now &&
      now - value.sentAt < OTP_TTL_SECONDS * 1000
    ) {
      return { email: value.email, sentAt: value.sentAt };
    }
  } catch {
    // fall through
  }
  return null;
}

export function loadPendingOtp(): PendingOtp | null {
  const pending = parsePendingOtp(kv.getString(KEY));
  if (!pending) kv.remove(KEY);
  return pending;
}

export function savePendingOtp(pending: PendingOtp): void {
  kv.setString(KEY, JSON.stringify(pending));
}

export function clearPendingOtp(): void {
  kv.remove(KEY);
}

/** Whole seconds left until `from + seconds`, clamped to 0…seconds (a stale `now` never overshoots). */
export function secondsLeft(from: number, seconds: number, now: number): number {
  return Math.min(seconds, Math.max(0, Math.ceil((from + seconds * 1000 - now) / 1000)));
}

/** 42 → "0:42", 75 → "1:15". */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Current time, re-rendering every `intervalMs` while `active`. Timestamps keep it right after the
 * tab was in the background (no drifting decrement). */
export function useNow(active: boolean, intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0); // catch up right away after being inactive
    const id = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [active, intervalMs]);
  return now;
}
