/**
 * System pictures of library foods (NUT-23, PO 17/12): one picture per built-in / Viện Dinh dưỡng
 * food, the same for every user, set only by admins (`food_images`, public bucket `food-images`;
 * supabase/migrations/20261217095536_food_images.sql). Users put their own photos only on the
 * foods they made (Món của tôi, `food_photos` key "mine:<id>").
 *
 * Picture of a food, the same on the "Thêm món" card and on the food detail:
 *   own food → the user's photo; library food → the admin's picture → the picture that ships
 *   with the web app (public/food-images/photos/<key>.webp: a copyright-free photo or an AI
 *   illustration, listed with its source in scripts/food-photos.json; one serves every variant of
 *   a dish) → emoji.
 */
import { Platform } from 'react-native';

import { FOOD_PHOTO_FOODS } from './foodPhotoData';

/** Raise when shipped pictures change under the same name, so no cache keeps showing the old ones. */
export const FOOD_PHOTO_VERSION = 2;

let photoKeys: ReadonlyMap<string, string> | null = null;

/** Key of the shipped photo of a library food, or null. The map is built on first use. */
export function foodPhotoKey(foodId: string): string | null {
  photoKeys ??= new Map(
    Object.entries(FOOD_PHOTO_FOODS).flatMap(([key, foods]) =>
      foods.split(' ').map((id) => [id.replace(/^d:/, 'vdd:dish:').replace(/^i:/, 'vdd:ingredient:'), key] as const),
    ),
  );
  return photoKeys.get(foodId) ?? null;
}

/** Library food id → public URL of its admin-set picture. */
export type SystemFoodImageMap = Readonly<Record<string, string>>;

/** URL of the system picture of a library food, or null (none yet: the emoji shows). */
export function systemFoodImage(
  builtinId: string | null | undefined,
  uploaded: SystemFoodImageMap | undefined = undefined,
  platform: string = Platform.OS,
): string | null {
  if (!builtinId) return null;
  const set = uploaded?.[builtinId];
  if (set) return set;
  if (platform !== 'web') return null;
  const key = foodPhotoKey(builtinId);
  return key ? `/food-images/photos/${key}.webp?v=${FOOD_PHOTO_VERSION}` : null;
}

/**
 * Path of a new system picture in the `food-images` bucket. The folder is the food id with ":" as
 * "_" (the server checks it); a new name every time, so no cache ever shows the previous picture.
 */
export function systemFoodImagePath(foodId: string, now: number = Date.now()): string {
  return `${foodId.replace(/:/g, '_')}/${now.toString(36)}.jpg`;
}
