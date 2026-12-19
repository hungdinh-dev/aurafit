/**
 * public/sw.js run in a sandbox with fake caches / fetch (it is plain browser JS, not bundled), plus
 * the CSP hash of public/index.html's inline script.
 */

// Node APIs typed locally: the app's tsconfig deliberately leaves out @types/node.
const fs = jest.requireActual<{ readFileSync(file: string, encoding: 'utf8'): string }>('fs');
const path = jest.requireActual<{ resolve(...parts: string[]): string }>('path');
const vm = jest.requireActual<{ runInNewContext(code: string, sandbox: object): unknown }>('vm');
const crypto = jest.requireActual<{
  createHash(algo: 'sha256'): { update(data: string, enc: 'utf8'): { digest(enc: 'base64'): string } };
}>('crypto');
declare const __dirname: string;

const MOBILE_ROOT = path.resolve(__dirname, '../../../..');
const SW_SOURCE = fs.readFileSync(path.resolve(MOBILE_ROOT, 'public/sw.js'), 'utf8');
const ORIGIN = 'https://aurafit.test';

type FakeResponse = {
  body: string;
  status: number;
  ok: boolean;
  type: string;
  redirected: boolean;
  headers: { get(name: string): string | null };
  clone(): FakeResponse;
};

function response(
  body: string,
  { status = 200, type = 'basic', redirected = false, contentType = 'application/javascript' } = {}
): FakeResponse {
  const r: FakeResponse = {
    body,
    status,
    ok: status >= 200 && status < 300,
    type,
    redirected,
    headers: { get: (name) => (name.toLowerCase() === 'content-type' ? contentType : null) },
    clone: () => r,
  };
  return r;
}
const html = (body: string, status = 200) => response(body, { status, contentType: 'text/html; charset=utf-8' });

type FakeWindow = { url: string; focused: boolean; postMessage: jest.Mock; focus: jest.Mock };
const appWindow = (path: string, focused = false, origin = ORIGIN): FakeWindow => ({
  url: `${origin}${path}`,
  focused,
  postMessage: jest.fn(),
  focus: jest.fn(async () => {}),
});

type RequestLike = string | { url: string };
const keyOf = (req: RequestLike) => (typeof req === 'string' ? new URL(req, ORIGIN).href : req.url);

class FakeCache {
  entries = new Map<string, FakeResponse>();
  async match(req: RequestLike) {
    return this.entries.get(keyOf(req));
  }
  async put(req: RequestLike, res: FakeResponse) {
    this.entries.set(keyOf(req), res);
  }
  async keys() {
    return [...this.entries.keys()].map((url) => ({ url }));
  }
  async delete(req: RequestLike) {
    return this.entries.delete(keyOf(req));
  }
}

function load(build = 'unversioned') {
  const named = new Map<string, FakeCache>();
  const caches = {
    open: async (name: string) => {
      if (!named.has(name)) named.set(name, new FakeCache());
      return named.get(name)!;
    },
    keys: async () => [...named.keys()],
    delete: async (name: string) => named.delete(name),
    match: async (req: RequestLike) => {
      for (const cache of named.values()) {
        const hit = await cache.match(req);
        if (hit) return hit;
      }
      return undefined;
    },
  };
  const listeners = new Map<string, (event: unknown) => void>();
  const fetch = jest.fn<Promise<FakeResponse>, [RequestLike, unknown?]>();
  const skipWaiting = jest.fn();
  const claim = jest.fn(async () => {});
  const showNotification = jest.fn(async (_title: string, _options: Record<string, unknown>) => {});
  const setAppBadge = jest.fn(async (_count: number) => {});
  const openWindow = jest.fn(async (_url: string) => null);
  /** Open pages of the app (and of other sites, which the worker must ignore). */
  const windows: FakeWindow[] = [];
  const matchAll = jest.fn(async () => windows);
  class Request {
    url: string;
    method = 'GET';
    cache: string;
    constructor(input: string, init: { cache: string }) {
      this.url = new URL(input, ORIGIN).href;
      this.cache = init.cache;
    }
  }
  const sandbox = {
    self: {
      addEventListener: (type: string, fn: (event: unknown) => void) => listeners.set(type, fn),
      location: { origin: ORIGIN },
      registration: { navigationPreload: null, showNotification },
      clients: { claim, matchAll, openWindow },
      navigator: { setAppBadge },
      skipWaiting,
    },
    caches,
    fetch,
    Request,
    URL,
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  const source = SW_SOURCE.replace("const BUILD = 'unversioned';", `const BUILD = '${build}';`);
  vm.runInNewContext(source, sandbox);

  const dispatch = (type: string, event: unknown) => listeners.get(type)!(event);

  /** Runs a fetch event; resolves to the SW's response, or null when the SW let the browser handle it. */
  async function request(url: string, { method = 'GET', mode = 'cors', range = false } = {}) {
    const out: { responded: Promise<FakeResponse> | null } = { responded: null };
    const waits: Promise<unknown>[] = [];
    dispatch('fetch', {
      request: { url, method, mode, headers: { has: (name: string) => range && name === 'range' } },
      preloadResponse: Promise.resolve(undefined),
      respondWith: (p: Promise<FakeResponse>) => {
        out.responded = Promise.resolve(p);
      },
      waitUntil: (p: Promise<unknown>) => waits.push(p),
    });
    const result = out.responded ? await out.responded : null;
    await Promise.all(waits);
    await flush();
    return result;
  }

  async function lifecycle(type: 'install' | 'activate') {
    const out: { done: Promise<unknown> } = { done: Promise.resolve() };
    dispatch(type, { waitUntil: (p: Promise<unknown>) => (out.done = p) });
    return out.done;
  }

  /** Runs an event that only uses waitUntil (push, notificationclick, pushsubscriptionchange). */
  async function run(type: string, event: Record<string, unknown>) {
    const waits: Promise<unknown>[] = [];
    dispatch(type, { ...event, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  }
  const push = (payload: unknown) =>
    run('push', {
      data:
        payload === undefined
          ? null
          : {
              json: () => {
                if (typeof payload === 'string') throw new SyntaxError('not json');
                return payload;
              },
            },
    });

  return { caches, named, fetch, skipWaiting, claim, dispatch, request, lifecycle, run, push, showNotification, setAppBadge, openWindow, windows };
}

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

describe('sw.js routing', () => {
  it('leaves POST, cross-origin (Supabase) and other files to the browser', async () => {
    const sw = load();
    expect(await sw.request(`${ORIGIN}/_expo/static/js/web/a.js`, { method: 'POST' })).toBeNull();
    expect(await sw.request('https://xyz.supabase.co/rest/v1/meals')).toBeNull();
    expect(await sw.request(`${ORIGIN}/manifest.json`)).toBeNull();
    expect(await sw.request(`${ORIGIN}/_expo/static/js/web/a.js.map`)).toBeNull();
    expect(await sw.request(`${ORIGIN}/assets/video.mp4`, { range: true })).toBeNull();
    expect(sw.fetch).not.toHaveBeenCalled();
  });

  it('serves hashed files cache-first and stores real files only', async () => {
    const sw = load();
    const url = `${ORIGIN}/_expo/static/js/web/settings-abc.js`;
    sw.fetch.mockResolvedValueOnce(response('chunk'));
    expect((await sw.request(url))?.body).toBe('chunk');
    expect(sw.fetch).toHaveBeenCalledTimes(1);
    // Second time from the cache.
    expect((await sw.request(url))?.body).toBe('chunk');
    expect(sw.fetch).toHaveBeenCalledTimes(1);

    // The SPA fallback (index.html for a missing chunk) and errors are passed on, never stored.
    const gone = `${ORIGIN}/_expo/static/js/web/old-123.js`;
    sw.fetch.mockResolvedValueOnce(html('<!doctype html>'));
    expect((await sw.request(gone))?.body).toBe('<!doctype html>');
    sw.fetch.mockResolvedValueOnce(response('nope', { status: 404 }));
    expect((await sw.request(`${ORIGIN}/assets/missing.png`))?.status).toBe(404);
    const stat = sw.named.get('aurafit-static')!;
    expect([...stat.entries.keys()]).toEqual([url]);
  });

  it('navigations: network first, cached shell offline or on 5xx', async () => {
    const sw = load('b1');
    // No shell yet: the network result (or error) passes through.
    sw.fetch.mockResolvedValueOnce(html('fresh'));
    expect((await sw.request(`${ORIGIN}/today`, { mode: 'navigate' }))?.body).toBe('fresh');

    await (await sw.caches.open('aurafit-shell-b1')).put('/', html('shell'));
    sw.fetch.mockResolvedValueOnce(html('fresh 2'));
    expect((await sw.request(`${ORIGIN}/diary`, { mode: 'navigate' }))?.body).toBe('fresh 2');

    sw.fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect((await sw.request(`${ORIGIN}/diary`, { mode: 'navigate' }))?.body).toBe('shell');

    sw.fetch.mockResolvedValueOnce(html('bad gateway', 502));
    expect((await sw.request(`${ORIGIN}/me`, { mode: 'navigate' }))?.body).toBe('shell');
  });
});

describe('sw.js lifecycle', () => {
  it('precaches the shell of its build, all or nothing', async () => {
    const sw = load('b2');
    sw.fetch.mockImplementation(async (req) => (keyOf(req) === `${ORIGIN}/` ? html('index') : response('js')));
    await sw.lifecycle('install');
    expect(sw.named.get('aurafit-shell-b2')?.entries.get(`${ORIGIN}/`)?.body).toBe('index');
    expect(sw.skipWaiting).not.toHaveBeenCalled();

    const broken = load('b3');
    broken.fetch.mockResolvedValue(html('not the index', 503));
    await expect(broken.lifecycle('install')).rejects.toThrow('cannot precache');
  });

  it('activate deletes other builds and keeps the static cache', async () => {
    const sw = load('b5');
    for (const name of ['aurafit-shell-b4', 'aurafit-shell-b5', 'aurafit-static', 'other-app']) await sw.caches.open(name);
    await sw.lifecycle('activate');
    expect([...sw.named.keys()].sort()).toEqual(['aurafit-shell-b5', 'aurafit-static', 'other-app']);
    expect(sw.claim).toHaveBeenCalled();
  });

  it('answers the page: build id, skip waiting', () => {
    const sw = load('b6');
    const port = { postMessage: jest.fn() };
    sw.dispatch('message', { data: { type: 'GET_BUILD' }, ports: [port] });
    expect(port.postMessage).toHaveBeenCalledWith({ build: 'b6' });
    sw.dispatch('message', { data: { type: 'SKIP_WAITING' }, ports: [] });
    expect(sw.skipWaiting).toHaveBeenCalled();
  });
});

describe('sw.js push (NTF-03)', () => {
  const declarative = (notification: Record<string, unknown>) => ({ web_push: 8030, notification });

  it('shows the declarative message, sets the badge and tells open pages', async () => {
    const sw = load();
    const page = appWindow('/today');
    sw.windows.push(page, appWindow('/x', false, 'https://other.test'));
    await sw.push(
      declarative({
        title: 'Bữa trưa đâu rồi?',
        body: 'Chưa thấy bữa trưa hôm nay.',
        navigate: `${ORIGIN}/food/add`,
        lang: 'vi-VN',
        tag: 'n-1',
        app_badge: '3',
      }),
    );
    expect(sw.showNotification).toHaveBeenCalledTimes(1);
    expect(sw.showNotification).toHaveBeenCalledWith('Bữa trưa đâu rồi?', {
      body: 'Chưa thấy bữa trưa hôm nay.',
      icon: '/icons/icon-192.png',
      data: { path: '/food/add' },
      lang: 'vi-VN',
      tag: 'n-1',
    });
    expect(sw.setAppBadge).toHaveBeenCalledWith(3);
    expect(page.postMessage).toHaveBeenCalledWith({ type: 'AF_PUSH' });
    expect(sw.windows[1]!.postMessage).not.toHaveBeenCalled();
  });

  it('always shows a notification, even for an empty or unreadable push', async () => {
    const sw = load();
    await sw.push(undefined);
    await sw.push('garbage');
    await sw.push({ something: 'else' });
    await sw.push(declarative({ title: '', body: 42 }));
    expect(sw.showNotification).toHaveBeenCalledTimes(4);
    for (const call of sw.showNotification.mock.calls) {
      expect(call[0]).toBe('AuraFit');
      expect(call[1]).toMatchObject({ body: '', data: { path: '/' } });
    }
    expect(sw.setAppBadge).not.toHaveBeenCalled();
  });

  it('never keeps a link to another site', async () => {
    const sw = load();
    await sw.push(declarative({ title: 'a', navigate: 'https://evil.test/login' }));
    await sw.push(declarative({ title: 'b', navigate: '//evil.test/login' }));
    await sw.push(declarative({ title: 'c', navigate: '/notifications?x=1' }));
    expect(sw.showNotification.mock.calls.map((c) => (c[1].data as { path: string }).path)).toEqual(['/', '/', '/notifications?x=1']);
  });

  it('a tap focuses the open app and asks it to navigate', async () => {
    const sw = load();
    const background = appWindow('/me');
    const front = appWindow('/workout/abc', true);
    sw.windows.push(background, front);
    const close = jest.fn();
    await sw.run('notificationclick', { notification: { close, data: { path: '/coach/quests' } } });
    expect(close).toHaveBeenCalled();
    expect(front.postMessage).toHaveBeenCalledWith({ type: 'AF_NAVIGATE', path: '/coach/quests' });
    expect(front.focus).toHaveBeenCalled();
    expect(background.postMessage).not.toHaveBeenCalled();
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it('a tap opens the app when no page is open or it cannot be focused', async () => {
    const sw = load();
    await sw.run('notificationclick', { notification: { close: jest.fn(), data: { path: '/friends' } } });
    expect(sw.openWindow).toHaveBeenCalledWith('/friends');

    const stuck = appWindow('/today');
    stuck.focus.mockRejectedValueOnce(new Error('not allowed'));
    sw.windows.push(stuck);
    await sw.run('notificationclick', { notification: { close: jest.fn(), data: { path: 'https://evil.test/' } } });
    expect(sw.openWindow).toHaveBeenLastCalledWith('/');
  });

  it('asks open pages to register again when the browser replaces the subscription', async () => {
    const sw = load();
    const page = appWindow('/today');
    sw.windows.push(page);
    await sw.run('pushsubscriptionchange', {});
    expect(page.postMessage).toHaveBeenCalledWith({ type: 'AF_PUSH_RESUBSCRIBE' });
  });
});

describe('public/index.html', () => {
  it('lists the hash of every inline script in the CSP of public/_headers', () => {
    const page = fs.readFileSync(path.resolve(MOBILE_ROOT, 'public/index.html'), 'utf8');
    const headers = fs.readFileSync(path.resolve(MOBILE_ROOT, 'public/_headers'), 'utf8');
    const inline = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
    expect(inline.length).toBeGreaterThan(0);
    for (const script of inline) {
      const hash = crypto.createHash('sha256').update(script, 'utf8').digest('base64');
      expect(headers).toContain(`'sha256-${hash}'`);
    }
  });
});
