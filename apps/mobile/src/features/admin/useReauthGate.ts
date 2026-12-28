import { useEffect, useState } from 'react';

import { clearAuthReturn } from '@/lib/authReturn';

import { isReauthRequired } from './errors';
import type { ReauthPurpose } from './reauth';

type Pending = { purpose: ReauthPurpose; action: () => Promise<void> };

/**
 * Publish / roll back with the server's "signed in within 15 minutes" rule: `run()` calls the
 * action; on `reauth_required` it keeps the action and the screen shows `<ReauthStep>`.
 * - Web: Google takes over the page; the screen opens again with its work restored and
 *   `confirmed` set, and the admin taps publish once more.
 * - Native: the page stays, `retry()` calls the action again.
 * Other errors go to `onError`. `returned` = what `loadReturnedWork()` found when the screen opened.
 */
export function useReauthGate(
  onError: (error: unknown) => void,
  returned: { data: { purpose: ReauthPurpose }; confirmed: boolean } | null
) {
  const [pending, setPending] = useState<Pending | null>(null);
  /** On the way to Google: the "unsaved changes" prompt must not stop it, the work is in the ticket. */
  const [leaving, setLeaving] = useState(false);
  const [confirmed, setConfirmed] = useState<ReauthPurpose | null>(returned?.confirmed ? returned.data.purpose : null);

  // The ticket is used once: the screen already holds its content.
  useEffect(() => clearAuthReturn(), []);

  const run = async (purpose: ReauthPurpose, action: () => Promise<void>) => {
    try {
      await action();
      setConfirmed(null);
    } catch (error) {
      if (isReauthRequired(error)) {
        setConfirmed(null);
        setPending({ purpose, action });
      } else onError(error);
    }
  };

  /** Confirmed without leaving the page: one more try (a second `reauth_required` is reported, not looped). */
  const retry = async () => {
    if (!pending) return;
    try {
      await pending.action();
    } catch (error) {
      onError(error);
    } finally {
      setPending(null);
      setLeaving(false);
    }
  };

  const cancel = () => {
    setPending(null);
    setLeaving(false);
  };

  return { pending, leaving, setLeaving, confirmed, run, retry, cancel };
}

export type ReauthGate = ReturnType<typeof useReauthGate>;
