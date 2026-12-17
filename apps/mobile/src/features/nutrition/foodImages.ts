/**
 * System pictures of library foods (NUT-23, PO 17/12): one picture per built-in / Viện Dinh dưỡng
 * food, the same for every user, set only by admins (`food_images`, public bucket `food-images`;
 * supabase/migrations/20261217095536_food_images.sql). Users put their own photos only on the
 * foods they made (Món của tôi, `food_photos` key "mine:<id>").
 *
 * Picture of a food, the same on the "Thêm món" card and on the food detail:
 *   own food → the user's photo; library food → the admin's picture → the drawn placeholder that
 *   ships with the web app (public/food-images/<id>.svg, `node scripts/food-art.mjs`) → emoji.
 */
import { Platform } from 'react-native';

/** Drawn placeholders shipped with the web app until admins upload real pictures. */
export const SYSTEM_FOOD_IMAGE_IDS: ReadonlySet<string> = new Set([
  'pho-bo',
  'com-tam-suon',
  'banh-mi-op-la-dia',
  'uc-ga',
  'trung-luoc',
  'com-trang',
  'bun-cha',
  'goi-cuon',
  'khoai-lang',
  'chuoi',
]);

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
  if (platform !== 'web' || !SYSTEM_FOOD_IMAGE_IDS.has(builtinId)) return null;
  return `/food-images/${builtinId}.svg`;
}

/**
 * Path of a new system picture in the `food-images` bucket. The folder is the food id with ":" as
 * "_" (the server checks it); a new name every time, so no cache ever shows the previous picture.
 */
export function systemFoodImagePath(foodId: string, now: number = Date.now()): string {
  return `${foodId.replace(/:/g, '_')}/${now.toString(36)}.jpg`;
}
