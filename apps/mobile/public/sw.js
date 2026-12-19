/*
 * AuraFit service worker (screens 37, 39 · PWA-01/02/04). Plain ES2019, no dependencies.
 * Docs: docs/03-design/web-deploy-cloudflare.md §10.
 *
 * - Versioned per deploy: `npm run build:web` runs scripts/build-sw.mjs after `expo export`, which
 *   replaces the block between the inject markers in dist/sw.js with this build's id and app shell
 *   (index.html + the scripts, styles and icon fonts it loads first). A new deploy = a new sw.js →
 *   the browser installs it next to the running one and the app shows "Có bản cập nhật mới".
 * - install: precache the shell into `aurafit-shell-<build>` (all or nothing). No skipWaiting –
 *   the page sends SKIP_WAITING when the user taps "Tải lại".
 * - activate: delete other builds' shells, trim the shared static cache, take control.
 * - fetch, same-origin GET only (Supabase, other hosts, POST… go straight to the network):
 *   · navigations → network first (navigation preload); offline, failing (5xx) or slower than 4 s
 *     with a cached shell → this build's cached index.html (Expo Router renders the route).
 *   · /_expo/static/*, /assets/*, /zxing/* (content-hashed, immutable) → cache first, cached on the
 *     way (never an HTML fallback or an error) into `aurafit-static`, max 300 files, oldest out.
 *   · anything else (manifest, icons, /sw.js) → browser default.
 * - push (NTF-03): the server sends Declarative Web Push JSON ({ web_push: 8030, notification }).
 *   iOS 18.4+ shows it by itself; everywhere else this worker shows it. EVERY push shows a
 *   notification – a silent push makes Safari revoke the subscription. Then the app icon badge is
 *   set and open pages are told to refresh their inbox (AF_PUSH).
 * - notificationclick: focus the open app and ask it to go to the notification's route
 *   (AF_NAVIGATE, same-origin paths only), or open the app there.
 * - pushsubscriptionchange: open pages re-register the device (AF_PUSH_RESUBSCRIBE).
 */

// @inject:start – replaced by scripts/build-sw.mjs; these defaults only apply to unprocessed builds.
const BUILD = 'unversioned';
const SHELL = ['/'];
// @inject:end

const SHELL_PREFIX = 'aurafit-shell-';
const SHELL_CACHE = SHELL_PREFIX + BUILD;
const STATIC_CACHE = 'aurafit-static';
const STATIC_MAX = 300;
const IMMUTABLE = /^\/(?:_expo\/static|assets|zxing)\//;
const NAV_TIMEOUT_MS = 4000;
/** Title of a push whose payload could not be read (it must still be shown). */
const APP_NAME = 'AuraFit';
const NOTIFICATION_ICON = '/icons/icon-192.png';

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith(SHELL_PREFIX) && k !== SHELL_CACHE).map((k) => caches.delete(k)));
      await trimStatic();
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable();
        } catch {
          // not supported in this browser version
        }
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'GET_BUILD') {
    if (event.ports && event.ports[0]) event.ports[0].postMessage({ build: BUILD });
  } else if (data.type === 'CACHE_URLS' && Array.isArray(data.urls)) {
    event.waitUntil(cacheUrls(data.urls.slice(0, STATIC_MAX)));
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    const network = (async () => (await event.preloadResponse) || fetch(request))();
    // Keeps the request (and the navigation preload) alive even when the cache answers first.
    event.waitUntil(network.then(noop, noop));
    event.respondWith(navigate(network));
    return;
  }
  if (IMMUTABLE.test(url.pathname) && !url.pathname.endsWith('.map') && !request.headers.has('range')) {
    event.respondWith(cacheFirst(request));
  }
});

self.addEventListener('push', (event) => {
  event.waitUntil(showPush(event.data));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openFromNotification(event.notification.data));
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(tellPages({ type: 'AF_PUSH_RESUBSCRIBE' }));
});

/** Path + query of a same-origin URL; anything else (other sites, bad input) becomes "/". */
function appPath(raw) {
  if (typeof raw !== 'string' || raw === '') return '/';
  try {
    const url = new URL(raw, self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search : '/';
  } catch {
    return '/';
  }
}

async function showPush(data) {
  let notification = {};
  try {
    const message = data ? data.json() : null;
    if (message && message.web_push === 8030 && message.notification && typeof message.notification === 'object') {
      notification = message.notification;
    }
  } catch {
    // not JSON – still show something below
  }
  const title = typeof notification.title === 'string' && notification.title !== '' ? notification.title : APP_NAME;
  const options = {
    body: typeof notification.body === 'string' ? notification.body : '',
    icon: NOTIFICATION_ICON,
    data: { path: appPath(notification.navigate) },
  };
  if (typeof notification.lang === 'string') options.lang = notification.lang;
  if (typeof notification.tag === 'string' && notification.tag !== '') options.tag = notification.tag;
  await self.registration.showNotification(title, options);

  const badge = Number(notification.app_badge);
  if (Number.isFinite(badge) && badge > 0 && self.navigator && typeof self.navigator.setAppBadge === 'function') {
    try {
      await self.navigator.setAppBadge(badge);
    } catch {
      // Badging needs the notification permission and an installed app – best effort
    }
  }
  await tellPages({ type: 'AF_PUSH' });
}

async function appWindows() {
  try {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    return all.filter((client) => {
      try {
        return new URL(client.url).origin === self.location.origin;
      } catch {
        return false;
      }
    });
  } catch {
    return [];
  }
}

async function tellPages(message) {
  for (const client of await appWindows()) {
    try {
      client.postMessage(message);
    } catch {
      // page is going away
    }
  }
}

async function openFromNotification(data) {
  const path = appPath(data && data.path);
  const windows = await appWindows();
  const client = windows.find((c) => c.focused) || windows[0];
  if (client) {
    try {
      client.postMessage({ type: 'AF_NAVIGATE', path });
      await client.focus();
      return;
    } catch {
      // could not focus (page closed meanwhile) – open a window instead
    }
  }
  await self.clients.openWindow(path);
}

async function precacheShell() {
  const cache = await caches.open(SHELL_CACHE);
  await Promise.all(
    SHELL.map(async (path) => {
      // The HTML must be this deploy's (skip the HTTP cache); hashed files may come from it.
      const response = await fetch(new Request(path, { cache: path === '/' ? 'reload' : 'default', credentials: 'same-origin' }));
      const wantHtml = path === '/';
      if (!response.ok || response.redirected || isHtml(response) !== wantHtml) {
        throw new Error('sw: cannot precache ' + path + ' (' + response.status + ')');
      }
      await cache.put(path, response);
    })
  );
}

async function navigate(network) {
  const shell = await caches.open(SHELL_CACHE);
  const cached = await shell.match('/');
  try {
    const response = cached ? await withTimeout(network, NAV_TIMEOUT_MS) : await network;
    if (cached && response.status >= 500) return cached;
    return response;
  } catch (e) {
    if (cached) return cached;
    throw e;
  }
}

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (cacheable(response)) {
    const copy = response.clone();
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.put(request, copy))
      .then(scheduleTrim)
      .catch(() => {});
  }
  return response;
}

async function cacheUrls(urls) {
  const cache = await caches.open(STATIC_CACHE);
  for (const raw of urls) {
    let url;
    try {
      url = new URL(raw, self.location.origin);
    } catch {
      continue;
    }
    if (url.origin !== self.location.origin || !IMMUTABLE.test(url.pathname) || url.pathname.endsWith('.map')) continue;
    if (await caches.match(url.href)) continue;
    try {
      const response = await fetch(url.href, { credentials: 'same-origin' });
      if (cacheable(response)) await cache.put(url.href, response);
    } catch {
      // offline or gone – skip
    }
  }
  await trimStatic();
}

/** Hashed paths only hold real files: never keep the SPA's index.html fallback or an error. */
function cacheable(response) {
  return response.ok && response.type === 'basic' && !response.redirected && !isHtml(response);
}

function isHtml(response) {
  return (response.headers.get('content-type') || '').indexOf('text/html') !== -1;
}

let trimTimer = null;
function scheduleTrim() {
  if (trimTimer) return;
  trimTimer = setTimeout(() => {
    trimTimer = null;
    trimStatic().catch(() => {});
  }, 5000);
}

/** Oldest entries out first (Cache keys keep insertion order). */
async function trimStatic() {
  const cache = await caches.open(STATIC_CACHE);
  const keys = await cache.keys();
  const extra = keys.length - STATIC_MAX;
  for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
}

function noop() {}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}
