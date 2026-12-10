/**
 * Web build of the Supabase auth storage: plain `localStorage` through `kv` (storage.web.ts), so it
 * is SSR-safe and survives blocked storage / quota errors (memory fallback for the current page).
 * There is no Keychain on the web – an XSS bug could read the session, so keep the CSP strict and
 * never render user HTML (backend-config-plan.md §1.6).
 * Values are not chunked: localStorage has no 2 KB limit.
 */
import { kv } from './storage';

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    return kv.getString(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    kv.setString(key, value);
  },
  async removeItem(key: string): Promise<void> {
    kv.remove(key);
  },
};
