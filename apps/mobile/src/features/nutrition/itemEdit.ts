/**
 * Editing one food item (screen 62 – NUT-02/03/13/16): dish, Vietnamese portion, cooking method and
 * hidden extras, computed on device (no AI call).
 *
 * Stored shape (meal_items / draft items):
 *   nutrients = base × factor + cooking fat × factor + Σ extras        (rounded once)
 *   quantity  = factor (portion relative to the reference portion of `portion_text`)
 *   clarifications = AI answers (kept as they are) + this editor's marks `edit.*`, each with the
 *   exact delta it added, so a later edit can take them out again and recover `base`.
 */
import { nutrition } from '@aurafit/core';

import { z } from '@/lib/zod';

import {
  amountFor,
  foldText,
  portionRef,
  portionTextFor,
  storableFactor,
  type PortionRef,
  type PortionUnit,
} from './portion';

export type Nutrients = nutrition.Nutrients;
export type EditMark = nutrition.AppliedClarification;

export const MARK_COOKING = 'edit.cooking';
export const MARK_EXTRA = 'edit.extra';
/** The user reviewed / changed the item (shows "Bạn đã sửa" instead of the AI confidence). */
export const MARK_USER = 'edit.user';
const OWN_PREFIX = 'edit.';
const NUTRIENT_KEYS = nutrition.NUTRIENT_KEYS;

// ---------------------------------------------------------------------------------------------
// Cooking method & hidden extras (NUT-16: AI often misses oil and dipping sauces)

export const COOKING_METHODS = ['asEstimated', 'boiled', 'stirFried', 'deepFried'] as const;
export type CookingMethod = (typeof COOKING_METHODS)[number];

/** Extra fat (g) per reference portion; scales with the portion. Boiled/steamed keeps the AI value. */
export const COOKING_FAT_G: Record<CookingMethod, number> = { asEstimated: 0, boiled: 0, stirFried: 5, deepFried: 10 };

type Delta = Partial<Nutrients>;

/** Hidden extras (mockup 62). Fixed amounts, not scaled by the portion. */
export const EXTRAS = [
  { id: 'oil', delta: { kcal: 45, fat_g: 5 } },
  { id: 'scallionOil', delta: { kcal: 40, carb_g: 1, fat_g: 4 } },
  { id: 'fishSauce', delta: { kcal: 25, carb_g: 6, sugar_g: 5, sodium_mg: 400 } },
  { id: 'friedEgg', delta: { kcal: 90, protein_g: 6, fat_g: 7, sodium_mg: 70 } },
  { id: 'pickles', delta: { kcal: 10, carb_g: 2, sugar_g: 2, sodium_mg: 150 } },
] as const satisfies readonly { id: string; delta: Delta }[];
export type ExtraId = (typeof EXTRAS)[number]['id'];

const EXTRA_IDS = EXTRAS.map((e) => e.id) as readonly string[];
const isExtraId = (v: string): v is ExtraId => EXTRA_IDS.includes(v);
const isCooking = (v: string): v is CookingMethod => (COOKING_METHODS as readonly string[]).includes(v);

export function cookingDelta(method: CookingMethod, factor: number): Delta {
  const fat = COOKING_FAT_G[method] * factor;
  return fat > 0 ? { kcal: Math.round(fat * 9), fat_g: Math.round(fat * 10) / 10 } : {};
}

export function extraDelta(id: ExtraId): Delta {
  return { ...(EXTRAS.find((e) => e.id === id)?.delta ?? {}) };
}

// ---------------------------------------------------------------------------------------------
// Marks in `clarifications`

const MarkSchema = z.object({
  questionId: z.string(),
  optionId: z.string(),
  itemIndex: z.number().optional().default(0),
  delta: z.record(z.string(), z.number()).optional().default({}),
  isDefault: z.boolean().optional().default(false),
});

/** Valid clarification records from a jsonb value (invalid entries are dropped). */
export function parseMarks(value: unknown): EditMark[] {
  if (!Array.isArray(value)) return [];
  const out: EditMark[] = [];
  for (const v of value) {
    const r = MarkSchema.safeParse(v);
    if (r.success) out.push(r.data as EditMark);
  }
  return out;
}

export const isOwnMark = (m: EditMark): boolean => m.questionId.startsWith(OWN_PREFIX);

/** True when the user has edited / confirmed the item in screen 62. */
export function isUserEdited(clarifications: unknown): boolean {
  return parseMarks(clarifications).some((m) => m.questionId === MARK_USER);
}

/**
 * Item logged from the built-in food database (manual add): `optionId` = the food's id. Kept
 * through later edits (not an `edit.*` mark), no nutrient delta. Rows show "Ước tính".
 */
export const MARK_BUILTIN = 'food.db';

export function builtinMark(foodId: string): EditMark {
  return { questionId: MARK_BUILTIN, optionId: foodId, itemIndex: 0, delta: {}, isDefault: true };
}

/** Built-in food id of an item, if it was logged from the database. */
export function builtinFoodIdOf(clarifications: unknown): string | null {
  return parseMarks(clarifications).find((m) => m.questionId === MARK_BUILTIN)?.optionId ?? null;
}

// ---------------------------------------------------------------------------------------------
// Nutrient arithmetic without intermediate rounding (rounding happens once, on save)

const zero = (): Nutrients => nutrition.zeroNutrients();

function add(a: Nutrients, d: Delta, sign = 1): Nutrients {
  const out = { ...a };
  for (const k of NUTRIENT_KEYS) out[k] += sign * (d[k] ?? 0);
  return out;
}

function times(a: Nutrients, f: number): Nutrients {
  const out = zero();
  for (const k of NUTRIENT_KEYS) out[k] = a[k] * f;
  return out;
}

function clampZero(a: Nutrients): Nutrients {
  const out = { ...a };
  for (const k of NUTRIENT_KEYS) out[k] = Math.max(0, out[k]);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Editor state

/** Row-like input: a `meal_items` row or a draft item in the same shape. */
export interface ItemRowLike extends nutrition.NutrientLike {
  name: string;
  portion_text: string | null;
  quantity: number | null;
  clarifications: unknown;
  confidence?: number | null;
  saved_food_id?: string | null;
}

export interface ItemEditState {
  name: string;
  /** Nutrients of the reference portion, before cooking / extras (unrounded). */
  base: Nutrients;
  ref: PortionRef;
  unit: PortionUnit;
  factor: number;
  cooking: CookingMethod;
  extras: ExtraId[];
  savedFoodId: string | null;
  /** AI answers etc. – persisted unchanged. */
  keptMarks: EditMark[];
}

/** Recovers the editor state from a stored item (inverse of `itemPatch`). */
export function editStateFromRow(row: ItemRowLike, options: { aiGrams?: number | null } = {}): ItemEditState {
  const q = row.quantity != null && Number(row.quantity) > 0 ? Number(row.quantity) : 1;
  const marks = parseMarks(row.clarifications);
  let rest = nutrition.toNutrients(row);
  for (const m of marks) if (isOwnMark(m)) rest = add(rest, m.delta, -1);
  const cooking = marks.find((m) => m.questionId === MARK_COOKING)?.optionId ?? 'asEstimated';
  const extras = marks
    .filter((m) => m.questionId === MARK_EXTRA)
    .map((m) => m.optionId)
    .filter(isExtraId);
  const ref = portionRef(row.portion_text, { quantity: q, aiGrams: options.aiGrams });
  return {
    name: row.name,
    base: times(clampZero(rest), 1 / q),
    ref,
    unit: ref.unit,
    factor: q,
    cooking: isCooking(cooking) ? cooking : 'asEstimated',
    extras: [...new Set(extras)],
    savedFoodId: row.saved_food_id ?? null,
    keptMarks: marks.filter((m) => !isOwnMark(m)),
  };
}

/** Nutrients for the current editor state (rounded to storage precision). */
export function computeEdited(state: Pick<ItemEditState, 'base' | 'factor' | 'cooking' | 'extras'>): Nutrients {
  let out = times(state.base, state.factor);
  out = add(out, cookingDelta(state.cooking, state.factor));
  for (const id of state.extras) out = add(out, extraDelta(id));
  return nutrition.roundNutrients(clampZero(out));
}

/** The marks this editor writes (cooking, extras, "user edited"). */
export function ownMarks(state: Pick<ItemEditState, 'factor' | 'cooking' | 'extras'>): EditMark[] {
  const marks: EditMark[] = [];
  if (state.cooking !== 'asEstimated') {
    marks.push({
      questionId: MARK_COOKING,
      optionId: state.cooking,
      itemIndex: 0,
      delta: cookingDelta(state.cooking, state.factor),
      isDefault: false,
    });
  }
  for (const id of state.extras) {
    marks.push({ questionId: MARK_EXTRA, optionId: id, itemIndex: 0, delta: extraDelta(id), isDefault: false });
  }
  marks.push({ questionId: MARK_USER, optionId: 'confirmed', itemIndex: 0, delta: {}, isDefault: false });
  return marks;
}

export interface ItemPatch extends Nutrients {
  name: string;
  portion_text: string | null;
  quantity: number;
  clarifications: EditMark[];
  saved_food_id: string | null;
}

/**
 * Values to store for the edited item. The original portion text is kept when the portion did not
 * change (no rewording of the AI's "1 tô vừa (~550 g)").
 */
export function itemPatch(
  state: ItemEditState,
  options: {
    unitLabel: (unit: PortionUnit, amount: number) => string;
    decimal?: string;
    original?: { portionText: string | null; factor: number; unit: PortionUnit };
  },
): ItemPatch {
  const factor = storableFactor(state.factor);
  const o = options.original;
  const unchanged = !!o && Math.abs(o.factor - state.factor) < 1e-6 && o.unit === state.unit;
  const amount = amountFor(state.unit, state.factor, state.ref);
  const portionText = unchanged
    ? o.portionText
    : portionTextFor(state.unit, amount, state.ref, options.unitLabel, options.decimal);
  return {
    name: state.name.trim().slice(0, 120) || state.name,
    portion_text: portionText,
    quantity: factor,
    ...computeEdited({ ...state, factor }),
    clarifications: [...state.keptMarks, ...ownMarks({ ...state, factor })],
    saved_food_id: state.savedFoodId,
  };
}

// ---------------------------------------------------------------------------------------------
// Changing the dish: My foods / recent items (NUT-05/06) or free text

export interface FoodCandidate {
  key: string;
  name: string;
  source: 'mine' | 'recent';
  /** Nutrients of `portionText` × … as stored (`quantity` = factor of that text). */
  row: ItemRowLike;
}

/**
 * Candidates whose name contains the query, accent-insensitive ("com tam" finds "Cơm tấm").
 * Names starting with the query first, My foods before recent, one entry per name.
 */
export function searchCandidates(query: string, candidates: readonly FoodCandidate[], limit = 6): FoodCandidate[] {
  const q = foldText(query.trim());
  if (!q) return [];
  const seen = new Set<string>();
  const hits: { c: FoodCandidate; score: number }[] = [];
  for (const c of candidates) {
    const name = foldText(c.name);
    if (seen.has(name)) continue;
    const at = name.indexOf(q);
    if (at < 0) continue;
    seen.add(name);
    hits.push({ c, score: (at === 0 ? 0 : 2) + (c.source === 'mine' ? 0 : 1) });
  }
  return hits
    .sort((a, b) => a.score - b.score || a.c.name.length - b.c.name.length)
    .slice(0, limit)
    .map((h) => h.c);
}

/** Editor state after picking another dish: its own portion (1 reference), extras kept. */
export function pickCandidate(state: ItemEditState, candidate: FoodCandidate): ItemEditState {
  const next = editStateFromRow(candidate.row);
  return {
    ...state,
    name: candidate.name,
    base: next.base,
    ref: next.ref,
    unit: next.ref.unit,
    factor: 1,
    cooking: 'asEstimated',
    savedFoodId: candidate.row.saved_food_id ?? null,
  };
}

/** Free-text rename: keeps the numbers, drops the link to a saved food. */
export function renameTo(state: ItemEditState, name: string): ItemEditState {
  return { ...state, name, savedFoodId: null };
}

/** Manual numbers for the reference portion (kcal / P / C / F); other nutrients are kept. */
export function withManualBase(
  state: ItemEditState,
  values: Partial<Pick<Nutrients, 'kcal' | 'protein_g' | 'carb_g' | 'fat_g'>>,
): ItemEditState {
  const base = { ...state.base };
  for (const [k, v] of Object.entries(values) as [keyof Nutrients, number | undefined][]) {
    if (v != null && Number.isFinite(v) && v >= 0) base[k] = v;
  }
  return { ...state, base };
}

/** AI confidence bucket shown on rows and in the editor. */
export function confidenceLevel(confidence: number | null | undefined): 'high' | 'mid' | 'low' | null {
  if (confidence == null) return null;
  if (confidence >= 0.8) return 'high';
  if (confidence >= 0.5) return 'mid';
  return 'low';
}
