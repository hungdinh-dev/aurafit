/**
 * Weight of a "1 phần" serving that the source does not state (Viện Dinh dưỡng dishes list
 * nutrients per serving, never its grams). The weight is borrowed from a reference with a known
 * weight – the same food per 100 g, or a built-in AuraFit dish – but only when both describe the
 * same kind of food: the share of energy from protein, carbohydrate and fat must agree within
 * `SHARE_TOLERANCE`. Then grams = serving kcal ÷ (reference kcal per gram).
 *
 * Example: VDD "Chả quế" 108 kcal (P 16 %, C 0 %, F 84 %) vs "Chả quế" 339 kcal / 100 g
 * (P 22 %, C 1 %, F 77 %): largest gap 7 points → ≈ 32 g. VDD "Bánh bèo" Hải Phòng 451 kcal
 * (P 17 %) vs "Bánh bèo" 118 kcal / 100 g (P 6 %): a different dish (with meat), no estimate.
 */

/** Largest allowed gap between energy shares (0.08 = 8 percentage points). */
export const SHARE_TOLERANCE = 0.08;
/** Accepted estimates (grams). Outside this the match is more likely wrong than the portion. */
export const ESTIMATE_MIN_GRAMS = 5;
export const ESTIMATE_MAX_GRAMS = 2000;

export interface MacroProfile {
  kcal: number;
  protein_g: number | null;
  carb_g: number | null;
  fat_g: number | null;
}

export interface WeightedProfile extends MacroProfile {
  /** Weight of this amount in grams (100 for a "per 100 g" food). */
  grams: number;
}

export interface GramEstimate<R> {
  grams: number;
  ref: R;
  /** Largest share gap (0…1). */
  gap: number;
}

/**
 * Energy shares [protein, carb, fat] (0…1), or null when a macro is unknown, the energy is too
 * small to compare, or the macros do not add up to the energy (±25 %: likely bad data).
 */
export function energyShares(p: MacroProfile): [number, number, number] | null {
  const { kcal, protein_g, carb_g, fat_g } = p;
  if (!(kcal >= 20) || protein_g == null || carb_g == null || fat_g == null) return null;
  const shares: [number, number, number] = [(4 * protein_g) / kcal, (4 * carb_g) / kcal, (9 * fat_g) / kcal];
  const sum = shares[0] + shares[1] + shares[2];
  return sum >= 0.75 && sum <= 1.25 ? shares : null;
}

/** Largest share gap between two profiles, or null when either cannot be compared. */
export function shareGap(a: MacroProfile, b: MacroProfile): number | null {
  const sa = energyShares(a);
  const sb = energyShares(b);
  if (!sa || !sb) return null;
  return Math.max(Math.abs(sa[0] - sb[0]), Math.abs(sa[1] - sb[1]), Math.abs(sa[2] - sb[2]));
}

/** Best estimate of the weight of `target` from `refs` (closest energy shares), or null. */
export function estimateServingGrams<R extends WeightedProfile>(target: MacroProfile, refs: readonly R[]): GramEstimate<R> | null {
  let best: GramEstimate<R> | null = null;
  for (const ref of refs) {
    if (!(ref.grams > 0) || !(ref.kcal > 0)) continue;
    const gap = shareGap(target, ref);
    if (gap == null || gap > SHARE_TOLERANCE || (best && gap >= best.gap)) continue;
    const grams = Math.round(target.kcal / (ref.kcal / ref.grams));
    if (grams < ESTIMATE_MIN_GRAMS || grams > ESTIMATE_MAX_GRAMS) continue;
    best = { grams, ref, gap };
  }
  return best;
}
