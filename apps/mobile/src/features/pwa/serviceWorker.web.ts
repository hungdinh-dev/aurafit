/**
 * Service worker client (screen 39 · PWA-04). Production web builds only.
 *
 * - Registers /sw.js (public/sw.js, versioned per deploy by scripts/build-sw.mjs) after load. In
 *   development it never registers and removes a worker left over from a production test.
 * - A new worker that finished installing → "Có bản cập nhật mới" banner, unless the page already
 *   runs that build (then it is activated silently). "Tải lại" → SKIP_WAITING, and this tab reloads
 *   once on `controllerchange`. Other tabs are never reloaded behind the user's back.
 * - Looks for a new deploy when the app becomes visible again (at most every 30 min) – installed
 *   PWAs are resumed, not re-navigated, so the browser's own check would rarely run.
 * - A lazy chunk that fails to load (`AsyncRequireError`) is re-fetched: if the file is gone (old
 *   deploy), the page reloads once – unless the user is typing, in a workout or has unsent
 *   changes, or we reloaded a minute ago; then the banner asks instead (updateLogic.ts).
 * - Warns before closing the page while changes still wait to sync (they live in memory).
 */
import { getBusyState, unsentChangeCount } from './busy';
import { usePwaStore } from './store';
import {
  RESUME_CHECK_MIN_MS,
  UPDATE_CHECK_INTERVAL_MS,
  chunkErrorAction,
  chunkUrlOf,
  classifyChunkResponse,
  isChunkLoadError,
  manualCheckResult,
  onWaitingWorker,
  shouldCheckForUpdate,
  type ChunkProbe,
  type ManualCheck,
} from './updateLogic';

const SW_URL = '/sw.js';
const AUTO_RELOAD_KEY = 'aurafit.pwa.autoReloadAt';
/** Immutable, content-hashed files the worker may cache (same rule as public/sw.js). */
const CACHEABLE_PATH = /^\/(?:_expo\/static|assets|zxing)\//;

let started = false;
let registration: ServiceWorkerRegistration | null = null;
let waiting: ServiceWorker | null = null;
let reloadRequested = false;
let reloading = false;
let lastCheckAt: number | null = null;
let handlingChunkError = false;

export function startServiceWorker(): void {
  if (started || typeof window === 'undefined' || typeof navigator === 'undefined') return;
  started = true;
  // The app's code runs: from now on a failed script is a lazy chunk, handled below – not a startup
  // script, which the inline script of public/index.html (4.) re-fetches and reloads for.
  (window as unknown as { __afStarted?: boolean }).__afStarted = true;
  window.addEventListener('beforeunload', onBeforeUnload);
  if (__DEV__) {
    void unregisterAll();
    return;
  }
  installChunkErrorRecovery();
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  if (document.readyState === 'complete') void register();
  else window.addEventListener('load', () => void register(), { once: true });
}

export function applyUpdate(): void {
  const worker = waiting ?? registration?.waiting ?? null;
  if (!worker) {
    reload();
    return;
  }
  reloadRequested = true;
  worker.postMessage({ type: 'SKIP_WAITING' });
  // If the worker never takes control (very old browser, worker already gone), reload anyway.
  setTimeout(reload, 4000);
}

function reload() {
  if (reloading) return;
  reloading = true;
  window.location.reload();
}

// ---------------------------------------------------------------------------------------------
// Registration and updates
// ---------------------------------------------------------------------------------------------

async function register() {
  let reg: ServiceWorkerRegistration;
  try {
    reg = await navigator.serviceWorker.register(SW_URL, { scope: '/', updateViaCache: 'none' });
  } catch {
    return; // e.g. private mode with storage disabled – the app works without a worker
  }
  // Some privacy settings and embedded browsers stub registration without a result.
  if (!reg) return;
  registration = reg;
  lastCheckAt = Date.now();

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadRequested) reload();
  });
  if (reg.waiting && navigator.serviceWorker.controller) void onWaiting(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      // No controller = first install: nothing to update, the worker just activates.
      if (worker.state === 'installed' && navigator.serviceWorker.controller) void onWaiting(worker);
    });
  });

  // Files this page loaded before the worker controlled it (first visit) – cache them too, so the
  // next offline start has the root layout's chunks, not only the shell.
  void navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: 'CACHE_URLS', urls: loadedAssetUrls() }));

  const onResume = () => checkForUpdate(RESUME_CHECK_MIN_MS);
  document.addEventListener('visibilitychange', onResume);
  window.addEventListener('online', onResume);
  window.addEventListener('pageshow', onResume);
  setInterval(() => checkForUpdate(UPDATE_CHECK_INTERVAL_MS), UPDATE_CHECK_INTERVAL_MS);
}

function checkForUpdate(minGapMs: number) {
  const reg = registration;
  if (!reg || document.visibilityState !== 'visible' || navigator.onLine === false) return;
  const now = Date.now();
  if (!shouldCheckForUpdate(lastCheckAt, now, minGapMs)) return;
  lastCheckAt = now;
  reg.update().catch(() => {});
}

/** Short id of the build this page runs ("Phiên bản" in Settings), or null in dev. */
export function currentBuild(): string | null {
  return pageBuild();
}

/**
 * "Kiểm tra cập nhật" in Settings: asks the server which build it serves now. When it differs, the
 * worker is told to fetch it too, so "Tải lại" (applyUpdate) lands on the new build.
 */
export async function checkForUpdateNow(): Promise<ManualCheck> {
  const online = navigator.onLine !== false;
  let server: string | null = null;
  if (online) {
    try {
      const html = await (await fetch('/', { cache: 'no-store' })).text();
      server = /<meta name="aurafit-build" content="([^"]+)"/.exec(html)?.[1] ?? null;
    } catch {
      return 'offline';
    }
  }
  const result = manualCheckResult(pageBuild(), server, online);
  if (result === 'available' && registration) {
    lastCheckAt = Date.now();
    await registration.update().catch(() => {});
  }
  return result;
}

async function onWaiting(worker: ServiceWorker) {
  waiting = worker;
  const build = await askBuild(worker);
  if (waiting !== worker) return; // replaced by an even newer worker meanwhile
  if (onWaitingWorker(build, pageBuild()) === 'activate') {
    waiting = null;
    worker.postMessage({ type: 'SKIP_WAITING' });
    return;
  }
  usePwaStore.getState().setUpdate('available');
}

/** Build id baked into dist/index.html by scripts/build-sw.mjs (null in dev / unprocessed builds). */
function pageBuild(): string | null {
  return document.querySelector('meta[name="aurafit-build"]')?.getAttribute('content') || null;
}

function askBuild(worker: ServiceWorker): Promise<string | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 3000);
    channel.port1.onmessage = (event: MessageEvent<{ build?: unknown }>) => {
      clearTimeout(timer);
      resolve(typeof event.data?.build === 'string' ? event.data.build : null);
    };
    try {
      worker.postMessage({ type: 'GET_BUILD' }, [channel.port2]);
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

function loadedAssetUrls(): string[] {
  const urls = new Set<string>();
  try {
    for (const entry of performance.getEntriesByType('resource')) urls.add(entry.name);
  } catch {
    // no Resource Timing
  }
  document.querySelectorAll('script[src]').forEach((s) => urls.add((s as HTMLScriptElement).src));
  document.querySelectorAll('link[rel="stylesheet"][href]').forEach((l) => urls.add((l as HTMLLinkElement).href));
  return [...urls]
    .filter((raw) => {
      try {
        const url = new URL(raw);
        return url.origin === window.location.origin && CACHEABLE_PATH.test(url.pathname) && !url.pathname.endsWith('.map');
      } catch {
        return false;
      }
    })
    .slice(0, 300);
}

async function unregisterAll() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------------------------
// Lazy chunk missing after a deploy
// ---------------------------------------------------------------------------------------------

type LoadBundle = ((path: string | readonly string[]) => Promise<void>) & {
  isReady?: (paths: readonly string[]) => boolean;
  __aurafit?: true;
};

/**
 * Wraps Metro's web chunk loader (`__loadBundleAsync`, installed by expo/async-require before app
 * code runs and read on every `import()`), so a failed chunk is noticed even when an error
 * boundary catches the error. Unhandled rejections are a second net.
 */
function installChunkErrorRecovery() {
  const g = globalThis as unknown as Record<string, unknown> & { __METRO_GLOBAL_PREFIX__?: string };
  const key = `${g.__METRO_GLOBAL_PREFIX__ ?? ''}__loadBundleAsync`;
  const original = g[key] as LoadBundle | undefined;
  if (typeof original === 'function' && !original.__aurafit) {
    const wrapped: LoadBundle = (path) =>
      original(path).catch((error: unknown) => {
        void handleChunkError(error);
        throw error;
      });
    if (original.isReady) wrapped.isReady = original.isReady;
    wrapped.__aurafit = true;
    g[key] = wrapped;
  }
  window.addEventListener('unhandledrejection', (event) => {
    if (isChunkLoadError(event.reason)) void handleChunkError(event.reason);
  });
}

async function handleChunkError(error: unknown) {
  if (handlingChunkError || reloading || !isChunkLoadError(error)) return;
  handlingChunkError = true;
  try {
    const probe = await probeDeploy(chunkUrlOf(error));
    const action = chunkErrorAction({
      probe,
      busy: getBusyState(),
      lastAutoReloadAt: readAutoReloadAt(),
      now: Date.now(),
    });
    if (action === 'reload') {
      writeAutoReloadAt(Date.now());
      reload();
    } else if (action === 'prompt') {
      usePwaStore.getState().setUpdate('required');
    }
  } finally {
    handlingChunkError = false;
  }
}

/** Is the failed chunk gone from the server (= this page is an older deploy)? */
async function probeDeploy(url: string | null): Promise<ChunkProbe> {
  try {
    if (url) {
      // "reload" also replaces the browser's cached copy: right after a deploy that copy can be the
      // index.html Pages served before the file reached this location (see public/index.html, 4.),
      // so the next try of a "present" chunk loads the real file.
      const res = await fetch(url, { cache: 'reload' });
      return classifyChunkResponse({ ok: res.ok, status: res.status, contentType: res.headers.get('content-type') });
    }
    // No URL in the error: compare our build with the one the server hands out now.
    const mine = pageBuild();
    if (!mine) return 'present';
    const html = await (await fetch('/', { cache: 'no-store' })).text();
    const theirs = /<meta name="aurafit-build" content="([^"]+)"/.exec(html)?.[1] ?? null;
    return theirs && theirs !== mine ? 'stale' : 'present';
  } catch {
    return 'unreachable';
  }
}

function readAutoReloadAt(): number | null {
  try {
    const value = Number(sessionStorage.getItem(AUTO_RELOAD_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeAutoReloadAt(now: number) {
  try {
    sessionStorage.setItem(AUTO_RELOAD_KEY, String(now));
  } catch {
    // storage blocked: the reload still happens; the guard just cannot remember it
  }
}

// ---------------------------------------------------------------------------------------------
// Closing the tab with unsent changes
// ---------------------------------------------------------------------------------------------

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (reloading || unsentChangeCount() === 0) return;
  event.preventDefault();
  // Older Chrome / Edge need returnValue set to show the "Leave site?" dialog.
  event.returnValue = '';
}
