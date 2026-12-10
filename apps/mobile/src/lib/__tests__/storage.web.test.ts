/** The web `kv` (storage.web.ts) against a fake localStorage: blocked storage and a full quota. */

type FakeStorage = Storage & { data: Map<string, string>; full: boolean };

function fakeLocalStorage(): FakeStorage {
  const data = new Map<string, string>();
  const s = {
    data,
    full: false,
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem(k: string, v: string) {
      if (s.full) throw new DOMException('quota', 'QuotaExceededError');
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
  };
  return s as FakeStorage;
}

function loadKv() {
  let kv!: typeof import('../storage.web').kv;
  jest.isolateModules(() => {
    // Fresh module per test (its memory fallback is module state).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    kv =(require('../storage.web') as typeof import('../storage.web')).kv;
  });
  return kv;
}

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else delete (globalThis as { localStorage?: Storage }).localStorage;
  jest.restoreAllMocks();
});

function setLocalStorage(value: unknown) {
  Object.defineProperty(globalThis, 'localStorage', { value, configurable: true, writable: true });
}

describe('web kv', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));

  it('round-trips through localStorage', () => {
    const ls = fakeLocalStorage();
    setLocalStorage(ls);
    const kv = loadKv();
    kv.setString('a', '1');
    expect(ls.data.get('a')).toBe('1');
    expect(kv.getBoolean('a')).toBe(true);
    kv.remove('a');
    expect(kv.getString('a')).toBeNull();
  });

  it('falls back to memory when the quota is full, never returning the stale value', () => {
    const ls = fakeLocalStorage();
    setLocalStorage(ls);
    const kv = loadKv();
    kv.setString('session', 'old');
    ls.full = true;
    kv.setString('session', 'new');
    expect(kv.getString('session')).toBe('new');
    expect(ls.data.has('session')).toBe(false);
    ls.full = false;
    kv.setString('session', 'newer');
    expect(kv.getString('session')).toBe('newer');
    expect(ls.data.get('session')).toBe('newer');
  });

  it('works without a usable localStorage (SSR / Node global without methods / blocked)', () => {
    setLocalStorage({});
    let kv = loadKv();
    kv.setString('k', 'v');
    expect(kv.getString('k')).toBe('v');

    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    kv = loadKv();
    expect(kv.getString('missing')).toBeNull();
    kv.setString('k', 'v');
    expect(kv.getString('k')).toBe('v');
    expect(() => kv.remove('k')).not.toThrow();
  });
});
