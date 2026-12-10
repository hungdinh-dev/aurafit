/**
 * Web build of `kv` (SecureStore has no web implementation): small synchronous key-value store
 * backed by `localStorage`. Same contract as storage.ts – never throws.
 *
 * - SSR / Node safe: `localStorage` is looked up lazily and only used when it really is a Storage
 *   (Node 25 exposes a `localStorage` global that is unusable without `--localstorage-file`).
 * - Blocked storage (Safari "Block all cookies", sandboxed iframes) or a full quota
 *   (`QuotaExceededError`) fall back to an in-memory map, so the current page keeps working –
 *   values just don't survive a reload. The stale stored value is removed so reads never return an
 *   older value than the last write.
 */
const memory = new Map<string, string>();
let warned = false;

function local(): Storage | null {
  try {
    const s = (globalThis as { localStorage?: Storage }).localStorage;
    return s && typeof s.getItem === 'function' && typeof s.setItem === 'function' ? s : null;
  } catch {
    // SecurityError when storage is blocked
    return null;
  }
}

function warnOnce(error: unknown) {
  if (warned || !__DEV__) return;
  warned = true;
  console.warn('[AuraFit] localStorage is unavailable or full – using memory storage for this page.', error);
}

export const kv = {
  getString(key: string): string | null {
    if (memory.has(key)) return memory.get(key) ?? null;
    try {
      return local()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setString(key: string, value: string): void {
    const s = local();
    try {
      if (!s) throw new Error('localStorage unavailable');
      s.setItem(key, value);
      memory.delete(key);
    } catch (error) {
      memory.set(key, value);
      try {
        s?.removeItem(key);
      } catch {
        // ignore
      }
      warnOnce(error);
    }
  },
  getBoolean(key: string): boolean {
    return kv.getString(key) === '1';
  },
  setBoolean(key: string, value: boolean): void {
    kv.setString(key, value ? '1' : '0');
  },
  remove(key: string): void {
    memory.delete(key);
    try {
      local()?.removeItem(key);
    } catch {
      // ignore
    }
  },
};
