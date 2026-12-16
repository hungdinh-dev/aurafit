/**
 * Dish score 0–100 (NUT-20, plan docs/05-tracking/features/NUT-19-20-anh-mon-diem-mon.md §3).
 *
 * AuraFit's own formula, NOT a validated research score: the thresholds come from public
 * guidance (WHO saturated fat < 10 % of energy 2023, free sugars < 10 % 2015, sodium < 2 000
 * mg/day 2012; fiber 14 g / 1 000 kcal from the Dietary Guidelines for Americans; the NOVA
 * processing scale; energy-density bands from satiety research), the way they add up is ours.
 *
 *   Nutrition (max 60): base 30, protein share +6/+12, fiber density +5/+10, saturated fat
 *     share −5/−10, sugar share −4/−10 (the catalog has total sugar, so the cut is mild),
 *     sodium density −4/−10. Clamped to 0–60.
 *   Processing (max 20): whole 20 · home-cooked 16 · processed 10 · ultra-processed 0.
 *   Cooking (max 10): raw / boiled / steamed 10 · stir-fried, braised, grilled 6 · deep-fried 0 ·
 *     unknown 5.
 *   Satiety (max 10): energy density < 1.5 kcal/g 10 · ≤ 4 kcal/g 5 · above 0 · unknown 5.
 *
 * Unknown values are never treated as zero: a missing nutrient scores 0 for its criterion and is
 * listed, so the card can say what was not counted. Protein and sodium must be known, or there is
 * no score at all: Viện Dinh dưỡng dishes list both but never sugar or saturated fat, and often no
 * fiber. The score is the same for everyone; fit with the user's plan is separate.
 */
import type { FoodCategory } from './foodDb';
import { foldText } from './foodSearch';
import type { Nutrients } from './types';

export type Processing = 'whole' | 'homeCooked' | 'processed' | 'ultra';
export type Cooking = 'raw' | 'boiled' | 'oily' | 'deepFried';

export interface FoodProfile {
  processing: Processing;
  /** null = can't tell from the name. */
  cooking: Cooking | null;
}

export const PROCESSING_POINTS: Readonly<Record<Processing, number>> = { whole: 20, homeCooked: 16, processed: 10, ultra: 0 };
export const COOKING_POINTS: Readonly<Record<Cooking, number>> = { raw: 10, boiled: 10, oily: 6, deepFried: 0 };
export const UNKNOWN_COOKING_POINTS = 5;
export const UNKNOWN_SATIETY_POINTS = 5;

/** Whole words on the accent-free, lower-case name. Checked in this order. */
const ULTRA = [
  'mi tom', 'mi goi', 'mi an lien', 'mien an lien', 'pho an lien', 'chao an lien', 'chao goi',
  'xuc xich', 'jambon', 'giam bong', 'thit xong khoi', 'bacon', 'ham burger', 'hamburger', 'burger', 'pizza',
  'nuoc ngot', 'coca', 'coca cola', 'cola', 'pepsi', 'sting', 'red bull', 'nuoc tang luc', 'tra sua', 'soda',
  'banh quy', 'cookie', 'banh ngot', 'banh kem', 'banh bong lan', 'kem', 'socola', 'chocolate', 'keo', 'snack', 'bim bim',
  'ngu coc', 'sua dac', 'whey', 'mayonnaise', 'ruou manh', 'ruou trang', 'ruou de', 'whisky', 'vodka', 'soju',
];
const PROCESSED = [
  'gio', 'cha lua', 'cha que', 'cha bo', 'cha ca', 'nem chua', 'pate', 'ruoc', 'lap xuong', 'thit hop', 'ca hop', 'do hop',
  'dua muoi', 'dua chua', 'dua cai chua', 'kim chi', 'ca muoi', 'trung muoi', 'mam', 'nuoc mam', 'tuong', 'xi dau', 'nuoc tuong', 'tuong ot', 'tuong ca',
  'pho mai', 'sua chua', 'banh mi', 'banh trang', 'bia', 'ruou vang', 'ruou', 'dau an', 'mo nuoc', 'duong', 'muoi',
  'bot ngot', 'hat nem', 'mat ong', 'bo thuc vat',
];
const DEEP_FRIED = ['chien', 'ran', 'tam bot', 'chien gion', 'khoai tay chien', 'nem ran', 'cha gio', 'banh ran', 'quay chien', 'banh cong', 'banh tieu'];
const OILY = ['xao', 'kho', 'rang', 'nuong', 'om', 'rim', 'sot', 'ap chao', 'bbq', 'quay', 'chien trung'];
const BOILED = [
  'luoc', 'hap', 'nau', 'ham', 'tiem', 'canh', 'chao', 'sup', 'soup', 'lau', 'pho', 'bun bo', 'bun rieu', 'bun ca', 'hu tieu',
  'mien', 'banh canh', 'luoc chin', 'tran', 'nhung', 'dam',
];
const RAW = ['song', 'tuoi', 'nom', 'salad', 'sinh to', 'nuoc ep', 'nuoc loc', 'tra', 'ca phe'];
/** "gỏi" (salad) and "gói" (packet) fold to the same word: salad only as the first word. */
/** Simple whole foods cooked plainly: "trứng vịt luộc", "rau muống luộc", "gà hấp". */
const PLAIN = ['luoc', 'hap', 'song', 'tuoi'];

const has = (padded: string, words: readonly string[]) => words.some((w) => padded.includes(` ${w} `));

export interface FoodProfileInput {
  name: string;
  /** Built-in category, when known. */
  category?: FoodCategory | null;
  /** Catalog kind: a single ingredient per 100 g, or a dish. */
  kind?: 'ingredient' | 'dish' | null;
}

/**
 * Processing level and cooking method guessed from the name (both are AuraFit guesses; the UI
 * says so). " · Hải Phòng" region suffixes and ", luộc" style qualifiers are part of the name.
 */
export function guessFoodProfile({ name, category = null, kind = null }: FoodProfileInput): FoodProfile {
  const base = foldText(name.split(' · ')[0] ?? name).replace(/[(),.;:/+-]/g, ' ').replace(/\s+/g, ' ').trim();
  const p = ` ${base} `;
  const words = base.split(' ').length;

  const cooking: Cooking | null = has(p, DEEP_FRIED)
    ? 'deepFried'
    : has(p, OILY)
      ? 'oily'
      : has(p, BOILED)
        ? 'boiled'
        : has(p, RAW) || base.startsWith('goi ') || category === 'fruit' || category === 'drink'
          ? 'raw'
          : category === 'vegetable'
            ? 'raw'
            : null;

  let processing: Processing;
  if (has(p, ULTRA)) processing = 'ultra';
  else if (has(p, PROCESSED)) processing = 'processed';
  else if (category === 'fruit' || category === 'vegetable') processing = cooking === 'deepFried' || cooking === 'oily' ? 'homeCooked' : 'whole';
  else if (kind === 'ingredient') processing = 'whole';
  else if (has(p, PLAIN) && words <= 5) processing = 'whole';
  else if (category === 'drink' && has(p, ['nuoc loc', 'nuoc', 'tra', 'sua tuoi', 'nuoc dua'])) processing = 'whole';
  else processing = 'homeCooked';
  return { processing, cooking };
}

export type ScoreReasonKey =
  | 'proteinHigh'
  | 'proteinMid'
  | 'fiberHigh'
  | 'fiberMid'
  | 'satFatHigh'
  | 'satFatMid'
  | 'sugarHigh'
  | 'sugarMid'
  | 'sodiumHigh'
  | 'sodiumMid';

export interface ScoreReason {
  key: ScoreReasonKey;
  points: number;
  /** Share of energy (%) or amount per 100 kcal (g / mg) that triggered it. */
  value: number;
}

export type ScoreNutrient = 'protein_g' | 'fiber_g' | 'sat_fat_g' | 'sugar_g' | 'sodium_mg';
export type ScoreBand = 'good' | 'fair' | 'average' | 'limit';

export interface FoodScore {
  total: number;
  band: ScoreBand;
  nutrition: number;
  processing: number;
  cooking: number;
  satiety: number;
  /** kcal per gram, null when the weight is unknown. */
  density: number | null;
  reasons: ScoreReason[];
  /** Nutrients that were unknown (their criterion scored 0). */
  missing: ScoreNutrient[];
  profile: FoodProfile;
}

export interface FoodScoreInput {
  /** Nutrients of any portion (the score does not depend on the amount). */
  n: Nutrients;
  satFat_g: number | null;
  /** Keys of `n` that are unknown (`TrayFood.missing`). */
  missing?: readonly string[];
  /** Weight of that portion, for energy density; null when unknown. */
  grams: number | null;
  profile: FoodProfile;
}

/** Foods below this many kcal (water, tea, spices) get no protein / fiber / fat / sugar ratios. */
export const SCORE_MIN_KCAL = 20;

export function scoreBand(total: number): ScoreBand {
  return total >= 80 ? 'good' : total >= 60 ? 'fair' : total >= 40 ? 'average' : 'limit';
}

/** Dish score, or null when protein or sodium is unknown. */
export function scoreFood({ n, satFat_g, missing = [], grams, profile }: FoodScoreInput): FoodScore | null {
  const unknown = new Set<ScoreNutrient>();
  for (const key of ['protein_g', 'fiber_g', 'sugar_g', 'sodium_mg'] as const) if (missing.includes(key)) unknown.add(key);
  if (satFat_g == null) unknown.add('sat_fat_g');
  if (unknown.has('protein_g') || unknown.has('sodium_mg')) return null;

  const kcal = Math.max(0, n.kcal);
  const reasons: ScoreReason[] = [];
  const add = (key: ScoreReasonKey, points: number, value: number) => reasons.push({ key, points, value: Math.round(value * 10) / 10 });

  if (kcal >= SCORE_MIN_KCAL) {
    const share = (g: number, factor: number) => (factor * g * 100) / kcal;
    if (!unknown.has('protein_g')) {
      const v = share(n.protein_g, 4);
      if (v >= 25) add('proteinHigh', 12, v);
      else if (v >= 15) add('proteinMid', 6, v);
    }
    if (!unknown.has('fiber_g')) {
      const v = (n.fiber_g * 100) / kcal;
      if (v >= 3) add('fiberHigh', 10, v);
      else if (v >= 1.5) add('fiberMid', 5, v);
    }
    if (satFat_g != null) {
      const v = share(satFat_g, 9);
      if (v > 15) add('satFatHigh', -10, v);
      else if (v >= 10) add('satFatMid', -5, v);
    }
    if (!unknown.has('sugar_g')) {
      const v = share(n.sugar_g, 4);
      if (v > 25) add('sugarHigh', -10, v);
      else if (v > 10) add('sugarMid', -4, v);
    }
    if (!unknown.has('sodium_mg')) {
      const v = (n.sodium_mg * 100) / kcal;
      if (v > 300) add('sodiumHigh', -10, v);
      else if (v > 150) add('sodiumMid', -4, v);
    }
  } else if (!unknown.has('sodium_mg')) {
    // Almost no energy: only salt matters (soy sauce, fish sauce, pickles).
    if (n.sodium_mg > 400) add('sodiumHigh', -10, n.sodium_mg);
    else if (n.sodium_mg > 200) add('sodiumMid', -4, n.sodium_mg);
  }

  const nutrition = Math.min(60, Math.max(0, 30 + reasons.reduce((s, r) => s + r.points, 0)));
  const processing = PROCESSING_POINTS[profile.processing];
  const cooking = profile.cooking ? COOKING_POINTS[profile.cooking] : UNKNOWN_COOKING_POINTS;
  const density = grams && grams > 0 ? kcal / grams : null;
  const satiety = density == null ? UNKNOWN_SATIETY_POINTS : density < 1.5 ? 10 : density <= 4 ? 5 : 0;
  const total = nutrition + processing + cooking + satiety;
  return {
    total,
    band: scoreBand(total),
    nutrition,
    processing,
    cooking,
    satiety,
    density: density == null ? null : Math.round(density * 100) / 100,
    reasons,
    missing: [...unknown],
    profile,
  };
}

// ---------------------------------------------------------------------------------------------
// Fit with the user's plan (separate from the score: it changes with the goal, the score doesn't).

/** Share of the day's kcal per meal (same defaults as the meal plan). */
export const SLOT_SHARE = { breakfast: 0.25, lunch: 0.35, dinner: 0.3, snack: 0.1 } as const;
export type FitSlot = keyof typeof SLOT_SHARE;
export type FitLevel = 'fits' | 'consider' | 'over';

export interface GoalFitInput {
  /** This portion. */
  kcal: number;
  protein_g: number;
  /** Day target. */
  targetKcal: number;
  targetProtein_g: number | null;
  slot: FitSlot;
  /** Already logged in this meal today (plus what is in the tray). */
  slotKcal: number;
  slotProtein_g: number;
  /** Goal wants protein emphasised (fat loss, recomposition, muscle gain). */
  proteinFocus: boolean;
}

export interface GoalFit {
  level: FitLevel;
  /** kcal this meal is meant to have. */
  mealKcal: number;
  /** kcal left in the meal after this portion (negative = over). */
  leftKcal: number;
  /** Protein still missing for this meal after this portion (0 when covered); null without a target. */
  proteinShort_g: number | null;
}

export function goalFit(i: GoalFitInput): GoalFit {
  const share = SLOT_SHARE[i.slot];
  const mealKcal = Math.round(i.targetKcal * share);
  const after = i.slotKcal + i.kcal;
  const level: FitLevel = after <= mealKcal ? 'fits' : after <= mealKcal * 1.15 ? 'consider' : 'over';
  const mealProtein = i.targetProtein_g != null ? i.targetProtein_g * share : null;
  const proteinShort_g =
    mealProtein != null && i.proteinFocus ? Math.max(0, Math.round(mealProtein - i.slotProtein_g - i.protein_g)) : null;
  return { level, mealKcal, leftKcal: Math.round(mealKcal - after), proteinShort_g };
}
