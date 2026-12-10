/**
 * Web connection state for TanStack Query (screen 39 · PWA-02).
 *
 * - Starts from `navigator.onLine` (TanStack assumes online at startup).
 * - `offline` event → offline at once: queries stop refetching, new mutations pause (the sync queue).
 * - `online` event → confirmed with a tiny same-origin request before resuming, so paused changes
 *   are not sent into a connection that is still dead (they would fail instead of waiting).
 * - A request that fails with a network error while we think we are online (captive portal, weak
 *   signal that still reports "online") triggers the same check; when it fails we switch to offline
 *   and re-check every 15 s.
 */
import { onlineManager } from '@tanstack/react-query';

import { isNetworkError } from './connectivity';

const PROBE_URL = '/manifest.json';
const PROBE_TIMEOUT_MS = 5000;
const RETRY_MS = 15_000;

let setOnline: ((online: boolean) => void) | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let probe: Promise<boolean> | null = null;
let started = false;

function browserOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

/** Any HTTP answer from our own origin means the network works (the SW does not handle this URL). */
function reachable(): Promise<boolean> {
  probe ??= (async () => {
    const controller = typeof AbortController === 'undefined' ? null : new AbortController();
    const timer = setTimeout(() => controller?.abort(), PROBE_TIMEOUT_MS);
    try {
      await fetch(PROBE_URL, { method: 'HEAD', cache: 'no-store', signal: controller?.signal });
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
      probe = null;
    }
  })();
  return probe;
}

function clearRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

async function verify(): Promise<void> {
  clearRetry();
  if (!browserOnline()) {
    setOnline?.(false);
    return;
  }
  const ok = await reachable();
  // The browser may have gone offline while we were probing.
  setOnline?.(ok && browserOnline());
  if (!ok && browserOnline()) retryTimer = setTimeout(() => void verify(), RETRY_MS);
}

export function startNetworkWatch(): void {
  if (started || typeof window === 'undefined' || !window.addEventListener) return;
  started = true;
  onlineManager.setEventListener((set) => {
    setOnline = set;
    set(browserOnline());
    const onOnline = () => void verify();
    const onOffline = () => {
      clearRetry();
      set(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      clearRetry();
      setOnline = null;
    };
  });
}

/** Wired into the QueryCache / MutationCache `onError` (src/lib/queryClient.ts). */
export function reportNetworkError(error: unknown): void {
  if (!started || !onlineManager.isOnline() || !isNetworkError(error)) return;
  void verify();
}
