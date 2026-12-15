import { create } from 'zustand';

import { kv } from '@/lib/storage';

/**
 * Saved ("bookmarked") recipes – device-level, persisted with `kv` (localStorage on web).
 * Recipes are static app data, so a list of ids is enough; no database table.
 */
export const SAVED_RECIPES_KEY = 'aurafit.recipes.saved';

export function parseSavedRecipes(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 200) : [];
  } catch {
    return [];
  }
}

type SavedStore = {
  ids: string[];
  toggle: (id: string) => void;
};

export const useSavedRecipes = create<SavedStore>((set, get) => ({
  ids: parseSavedRecipes(kv.getString(SAVED_RECIPES_KEY)),
  toggle: (id) => {
    const ids = get().ids.includes(id) ? get().ids.filter((x) => x !== id) : [...get().ids, id];
    kv.setString(SAVED_RECIPES_KEY, JSON.stringify(ids));
    set({ ids });
  },
}));
