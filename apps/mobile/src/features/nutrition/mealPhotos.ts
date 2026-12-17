/**
 * Photos of a meal (NUT-24, canvas 61c): up to 3. The cover stays in `meal_entries.photo_path`
 * (Diary row, AI analysis, friends); up to two more in `extra_photo_paths`. Every new photo is a
 * ≤ 1024 px JPEG (~150 KB) with a 320 px thumbnail next to it (`<name>.thumb.jpg`, ~20 KB) for
 * the photo strip; older covers have no thumbnail and the strip falls back to the photo.
 *
 * Pure helpers: each returns the meal patch to save, or null when nothing changes.
 */
import type { Tables } from '@aurafit/db';

export const MAX_MEAL_PHOTOS = 3;
/** Longest edge of a meal photo's thumbnail. */
export const MEAL_THUMB_EDGE = 320;

type MealPhotoFields = Pick<Tables<'meal_entries'>, 'photo_path' | 'extra_photo_paths'>;
export type MealPhotoPatch = { photo_path: string | null; extra_photo_paths: string[] };

/** Cover first, then the extra photos. */
export function mealPhotoPaths(meal: MealPhotoFields): string[] {
  const extras = meal.extra_photo_paths ?? [];
  return meal.photo_path ? [meal.photo_path, ...extras] : [...extras];
}

/** Room for one more photo? */
export function canAddMealPhoto(meal: MealPhotoFields): boolean {
  return mealPhotoPaths(meal).length < MAX_MEAL_PHOTOS;
}

const patchOf = (paths: readonly string[]): MealPhotoPatch => ({
  photo_path: paths[0] ?? null,
  extra_photo_paths: paths.slice(1, MAX_MEAL_PHOTOS),
});

/** Adds a photo at the end (the cover when the meal has none). Null when the meal is full. */
export function addMealPhotoPatch(meal: MealPhotoFields, path: string): MealPhotoPatch | null {
  const paths = mealPhotoPaths(meal);
  if (paths.length >= MAX_MEAL_PHOTOS || paths.includes(path)) return null;
  return patchOf([...paths, path]);
}

/** Removes a photo; removing the cover makes the next photo the cover. */
export function removeMealPhotoPatch(meal: MealPhotoFields, path: string): MealPhotoPatch | null {
  const paths = mealPhotoPaths(meal);
  if (!paths.includes(path)) return null;
  return patchOf(paths.filter((p) => p !== path));
}

/** Makes a photo the cover; the others keep their order. */
export function coverMealPhotoPatch(meal: MealPhotoFields, path: string): MealPhotoPatch | null {
  const paths = mealPhotoPaths(meal);
  if (!paths.includes(path) || paths[0] === path) return null;
  return patchOf([path, ...paths.filter((p) => p !== path)]);
}

/** Path of a new meal photo in the owner's folder, and of its thumbnail. */
export function newMealPhotoPaths(userId: string, now: number = Date.now(), rand: string = Math.random().toString(36).slice(2, 8)) {
  const path = `${userId}/${now}-${rand}.jpg`;
  return { path, thumb: mealThumbPathOf(path) };
}

/** `<uid>/x.jpg` → `<uid>/x.thumb.jpg` (may not exist for photos taken before NUT-24). */
export function mealThumbPathOf(path: string): string {
  return /\.jpe?g$/i.test(path) ? path.replace(/\.jpe?g$/i, '.thumb.jpg') : `${path}.thumb.jpg`;
}
