import { useState } from 'react';

import { isReauthRequired } from './errors';

export type ReauthPurpose = 'publish' | 'rollback';

type Pending = { purpose: ReauthPurpose; action: () => Promise<void> };

/**
 * Publish / roll back with the server's "signed in within 15 minutes" rule: `run()` calls the
 * action; on `reauth_required` it keeps the action, the screen shows `<ReauthStep>`, and once the
 * email code is verified `retry()` calls it once more. Other errors go to `onError`.
 */
export function useReauthGate(onError: (error: unknown) => void) {
  const [pending, setPending] = useState<Pending | null>(null);

  const run = async (purpose: ReauthPurpose, action: () => Promise<void>) => {
    try {
      await action();
    } catch (error) {
      if (isReauthRequired(error)) setPending({ purpose, action });
      else onError(error);
    }
  };

  /** After verifying the code: one more try (a second `reauth_required` is reported, not looped). */
  const retry = async () => {
    if (!pending) return;
    try {
      await pending.action();
    } catch (error) {
      onError(error);
    } finally {
      setPending(null);
    }
  };

  return { pending, run, retry, cancel: () => setPending(null) };
}

export type ReauthGate = ReturnType<typeof useReauthGate>;
