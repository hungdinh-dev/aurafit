/**
 * "Có bản cập nhật" (screen 39 · PWA-04), pure decisions shared by the web service-worker client
 * (serviceWorker.web.ts). Rules from the spec: never reload by itself while the user is typing, in
 * a workout or has changes waiting to sync; a lazy chunk that is gone after a deploy reloads once.
 */

/** What would be lost or interrupted by reloading the page right now. */
export type BusyState = {
  /** Focus is in a text field. */
  typing: boolean;
  /** A workout session is running (it survives a reload, but we never interrupt it unasked). */
  workout: boolean;
  /** Changes not yet sent to the server (paused offline or in flight) – a reload drops them. */
  unsent: number;
};

export const IDLE: BusyState = { typing: false, workout: false, unsent: 0 };

export function isBusy(b: BusyState): boolean {
  return b.typing || b.workout || b.unsent > 0;
}

/**
 * A new service worker finished installing. If it belongs to the build this page already runs
 * (the page was loaded from the network after a deploy, then the browser noticed the new worker),
 * activate it silently – there is nothing new to show. Otherwise ask the user.
 */
export function onWaitingWorker(waitingBuild: string | null, pageBuild: string | null): 'activate' | 'prompt' {
  return waitingBuild != null && pageBuild != null && waitingBuild === pageBuild ? 'activate' : 'prompt';
}

/** The "Tải lại" button: only blocked while changes would be lost. */
export function canReloadNow(b: BusyState): boolean {
  return b.unsent === 0;
}

/** Result of re-fetching the chunk that failed to load. */
export type ChunkProbe =
  /** The file is gone (404 or the SPA's index.html) → this page is an older deploy. */
  | 'stale'
  /** The file is there – the failure was a hiccup; nothing to do. */
  | 'present'
  /** Network error – we are offline; the offline banner explains it. */
  | 'unreachable';

/** Don't auto-reload twice within this window (a reload that did not help must not loop). */
export const AUTO_RELOAD_GUARD_MS = 60_000;

export type ChunkErrorInput = {
  probe: ChunkProbe;
  busy: BusyState;
  /** Epoch ms of the last automatic reload of this tab (sessionStorage), or null. */
  lastAutoReloadAt: number | null;
  now: number;
};

/**
 * A lazy chunk (`AsyncRequireError`) failed to load:
 * - stale deploy, idle, no recent auto-reload → reload once;
 * - stale but busy, or we already reloaded a moment ago → show the "reload to continue" banner;
 * - present / unreachable → nothing (a retry or the offline banner covers it).
 */
export function chunkErrorAction(i: ChunkErrorInput): 'reload' | 'prompt' | 'ignore' {
  if (i.probe !== 'stale') return 'ignore';
  const recent = i.lastAutoReloadAt != null && i.now - i.lastAutoReloadAt >= 0 && i.now - i.lastAutoReloadAt < AUTO_RELOAD_GUARD_MS;
  if (recent || isBusy(i.busy)) return 'prompt';
  return 'reload';
}

/** Interpret the probe response for a chunk URL. */
export function classifyChunkResponse(res: { ok: boolean; status: number; contentType: string | null } | null): ChunkProbe {
  if (!res) return 'unreachable';
  if (!res.ok) return res.status >= 500 ? 'unreachable' : 'stale';
  return /text\/html/i.test(res.contentType ?? '') ? 'stale' : 'present';
}

/** Is this error a failed lazy-chunk load (Metro web runtime / webpack-style names)? */
export function isChunkLoadError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { name, message } = error as { name?: unknown; message?: unknown };
  if (name === 'AsyncRequireError' || name === 'ChunkLoadError') return true;
  return typeof message === 'string' && /Loading module .+ failed|Loading chunk .+ failed|did not finish registering its modules/i.test(message);
}

/** URL of the chunk named in an `AsyncRequireError` (`request` field, or parsed from the message). */
export function chunkUrlOf(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const { request, message } = error as { request?: unknown; message?: unknown };
  if (typeof request === 'string' && request) return request;
  if (typeof message === 'string') {
    const m = /Loading module (\S+) failed/.exec(message);
    if (m?.[1]) return m[1];
  }
  return null;
}

/** Background update check while the app stays open. */
export const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;
/**
 * When the app comes back to the screen (an installed PWA is mostly resumed, not reloaded): check
 * again after a minute. sw.js is tiny and served no-cache, so this is cheap, and a deploy shows up
 * the next time the user opens the app instead of up to 30 minutes later.
 */
export const RESUME_CHECK_MIN_MS = 60 * 1000;

export function shouldCheckForUpdate(lastCheckAt: number | null, now: number, minGapMs = UPDATE_CHECK_INTERVAL_MS): boolean {
  return lastCheckAt == null || now - lastCheckAt >= minGapMs || now < lastCheckAt;
}

/** Result of "Kiểm tra cập nhật" in Settings. */
export type ManualCheck = 'available' | 'latest' | 'offline' | 'unsupported';

/** Compares the build of the page with the one the server has now (null = unknown). */
export function manualCheckResult(pageBuild: string | null, serverBuild: string | null, online: boolean): ManualCheck {
  if (!online) return 'offline';
  if (!pageBuild || !serverBuild) return 'unsupported';
  return pageBuild === serverBuild ? 'latest' : 'available';
}
