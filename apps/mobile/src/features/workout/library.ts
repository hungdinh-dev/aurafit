/**
 * Exercise library filtering (WRK-01 / WRK-09, library v2): one page, two rows of filters –
 * muscle group (or favourites / all) first, then equipment within that group – plus search.
 */
import { workout } from '@aurafit/core';

export const MUSCLE_GROUPS: readonly workout.MuscleGroupCode[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'glutes',
  'legs',
];

/**
 * First filter row: a muscle group (strength moves only), stretches of every group, the user's
 * favourites, or every exercise.
 */
export type GroupFilter = workout.MuscleGroupCode | 'stretch' | 'favorites' | 'all';

/** Equipment chips of the library, in display order (the gym profile keeps EQUIPMENT_CODES). */
export const LIBRARY_EQUIPMENT: readonly workout.EquipmentCode[] = [
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'smith_machine',
  'bodyweight',
  'pullup_bar',
  'band',
  'kettlebell',
  'medicine_ball',
  'stability_ball',
  'foam_roller',
  'other',
];

/** Rows rendered at first and per "show more" (~900 exercises would slow the web list). */
export const LIBRARY_PAGE = 60;
/** Second filter row: one equipment type or any. */
export type EquipmentFilter = workout.EquipmentCode | 'all';

/** Lower-case, accent-free text for Vietnamese-friendly search ("day nguc" finds "Đẩy ngực"). */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export interface LibraryFilter {
  group: GroupFilter;
  equipment: EquipmentFilter;
  query: string;
  /** Favourite slugs, newest first. */
  favorites: readonly string[];
}

function inGroup(e: workout.Exercise, group: GroupFilter, favorites: ReadonlySet<string>): boolean {
  if (group === 'all') return true;
  if (group === 'favorites') return favorites.has(e.slug);
  if (group === 'stretch') return e.category === 'mobility';
  return e.groupCode === group && e.category === 'strength';
}

/** Exercises in the group filter only (the equipment row counts within these). */
export function exercisesInGroup(
  group: GroupFilter,
  favorites: readonly string[],
  catalog: readonly workout.Exercise[] = workout.EXERCISES,
): workout.Exercise[] {
  const fav = new Set(favorites);
  const list = catalog.filter((e) => inGroup(e, group, fav));
  if (group !== 'favorites') return list;
  // Favourites keep the user's order (newest first).
  const order = new Map(favorites.map((s, i) => [s, i] as const));
  return list.sort((a, b) => (order.get(a.slug) ?? 0) - (order.get(b.slug) ?? 0));
}

/**
 * Exercises matching the filter. A search query searches the whole library (names in both
 * languages + slug) and ignores the group, but keeps the equipment filter.
 */
export function filterExercises(
  filter: LibraryFilter,
  nameOf: (slug: string) => string,
  catalog: readonly workout.Exercise[] = workout.EXERCISES,
): workout.Exercise[] {
  const q = normalizeSearch(filter.query);
  const base = q
    ? catalog.filter((e) => normalizeSearch(`${nameOf(e.slug)} ${e.slug.replace(/_/g, ' ')}`).includes(q))
    : exercisesInGroup(filter.group, filter.favorites, catalog);
  return filter.equipment === 'all' ? base : base.filter((e) => e.equipment === filter.equipment);
}

/** Exercises per key: by group tile (stretches under `stretch`) or by equipment. */
export function countBy(
  key: 'group' | 'equipment',
  catalog: readonly workout.Exercise[] = workout.EXERCISES,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of catalog) {
    const k = key === 'equipment' ? e.equipment : e.category === 'mobility' ? 'stretch' : e.groupCode;
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/** Muscles of a group, for the group's body-figure icon. */
export function musclesOfGroup(group: workout.MuscleGroupCode): workout.MuscleCode[] {
  return workout.MUSCLE_CODES.filter((m) => workout.MUSCLES[m].groupCode === group);
}

/** Figure side that shows these muscles best: front unless most of them are back-only. */
export function viewForMuscles(muscles: readonly workout.MuscleCode[]): 'front' | 'back' {
  let front = 0;
  let back = 0;
  for (const m of muscles) {
    const v = workout.MUSCLES[m].view;
    if (v === 'front') front += 1;
    else if (v === 'back') back += 1;
  }
  return back > front ? 'back' : 'front';
}
