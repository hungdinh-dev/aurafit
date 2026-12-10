/**
 * Web: keeps the screen on with the Screen Wake Lock API while `enabled`.
 *
 * - Unsupported browsers (no `navigator.wakeLock`, insecure context) silently do nothing.
 * - The browser drops the lock whenever the tab is hidden; it is requested again on
 *   `visibilitychange`, and after a failed request (low-power mode, not visible yet).
 * Same signature as the native no-op in `useKeepScreenAwake.ts`.
 */
import { useEffect } from 'react';

export interface WakeLockSentinelLike {
  readonly released?: boolean;
  release(): Promise<void>;
  addEventListener?(type: 'release', listener: () => void): void;
}

export interface WakeLockEnv {
  /** `navigator.wakeLock`, or undefined when unsupported. */
  wakeLock: { request(type: 'screen'): Promise<WakeLockSentinelLike> } | undefined;
  isVisible(): boolean;
  /** Subscribes to visibility changes; returns the unsubscribe function. */
  onVisibilityChange(listener: () => void): () => void;
}

/** Holds a screen wake lock until the returned function is called. */
export function holdScreenAwake(env: WakeLockEnv): () => void {
  const api = env.wakeLock;
  if (!api) return () => {};
  let sentinel: WakeLockSentinelLike | null = null;
  let requesting = false;
  let stopped = false;

  const held = () => sentinel != null && sentinel.released !== true;

  const acquire = async () => {
    if (stopped || requesting || held() || !env.isVisible()) return;
    requesting = true;
    try {
      const next = await api.request('screen');
      if (stopped) {
        void next.release().catch(() => {});
        return;
      }
      sentinel = next;
      next.addEventListener?.('release', () => {
        if (sentinel === next) sentinel = null;
      });
    } catch {
      // NotAllowedError (battery saver, page not visible, permissions policy): retried on the next visibility change.
    } finally {
      requesting = false;
    }
  };

  const unsubscribe = env.onVisibilityChange(() => {
    if (env.isVisible()) void acquire();
  });
  void acquire();

  return () => {
    stopped = true;
    unsubscribe();
    const current = sentinel;
    sentinel = null;
    if (current && current.released !== true) void current.release().catch(() => {});
  };
}

function browserEnv(): WakeLockEnv | null {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return null;
  return {
    wakeLock: 'wakeLock' in navigator && navigator.wakeLock ? navigator.wakeLock : undefined,
    isVisible: () => document.visibilityState === 'visible',
    onVisibilityChange: (listener) => {
      document.addEventListener('visibilitychange', listener);
      return () => document.removeEventListener('visibilitychange', listener);
    },
  };
}

export function useKeepScreenAwake(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const env = browserEnv();
    return env ? holdScreenAwake(env) : undefined;
  }, [enabled]);
}
