import { useSyncExternalStore } from 'react';

import { kv } from '@/lib/storage';

/** Saved Cẩm nang articles (K1–K3 bookmark), kept on this device only. */
const KEY = 'aurafit.handbook.saved';
const listeners = new Set<() => void>();
let cache: readonly string[] | null = null;

function read(): readonly string[] {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(kv.getString(KEY) ?? '[]');
    cache = Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: readonly string[]) {
  cache = next;
  kv.setString(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Saved slugs, newest first, plus a toggle. */
export function useSavedArticles() {
  const saved = useSyncExternalStore(subscribe, read, read);
  const toggle = (slug: string) => write(saved.includes(slug) ? saved.filter((s) => s !== slug) : [slug, ...saved]);
  return { saved, isSaved: (slug: string) => saved.includes(slug), toggle };
}
