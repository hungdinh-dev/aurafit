import { nutrition } from '@aurafit/core';

import { z } from '@/lib/zod';

export type MealSlot = nutrition.MealSlot;
export type Nutrients = nutrition.Nutrients;
export type ExtraNutrients = nutrition.ExtraNutrients;

export const MEAL_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export function asMealSlot(value: string | null | undefined): MealSlot {
  return (MEAL_SLOTS as readonly string[]).includes(value ?? '') ? (value as MealSlot) : 'snack';
}

/**
 * Default slot for "now" (minutes after local midnight): 04:00–10:29 breakfast,
 * 10:30–14:29 lunch, 17:00–21:59 dinner, otherwise snack.
 */
export function slotForTime(minutes: number): MealSlot {
  if (minutes >= 4 * 60 && minutes < 10 * 60 + 30) return 'breakfast';
  if (minutes >= 10 * 60 + 30 && minutes < 14 * 60 + 30) return 'lunch';
  if (minutes >= 17 * 60 && minutes < 22 * 60) return 'dinner';
  return 'snack';
}

// ---------------------------------------------------------------------------------------------
// analyze-meal / analyze-text response (supabase/functions/_shared/ai/types.ts)

const nonNeg = z.preprocess((v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0), z.number());
/** Optional extra nutrient (v2): missing / invalid → null = unknown. */
const optNonNeg = z.preprocess(
  (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : null),
  z.number().nullable(),
);
const delta = z.number().refine(Number.isFinite);

const AdjustmentSchema = z
  .object({ kcal: delta, protein_g: delta, carb_g: delta, fat_g: delta, sugar_g: delta })
  .partial();

const OptionSchema = z.object({
  label: z.string().min(1),
  is_default: z.boolean().optional().default(false),
  adjustment: AdjustmentSchema.optional().default({}),
});

const QuestionSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  item_index: z.number().int().nullable().optional(),
  options: z.array(OptionSchema).min(2),
});

const ItemSchema = z.object({
  name: z.string().min(1),
  portion_text: z.string().nullable().optional(),
  /** Estimated weight of the portion (drinks: ml ≈ g). */
  grams: z.number().positive().nullable().optional().catch(null),
  kcal: nonNeg,
  protein_g: nonNeg,
  carb_g: nonNeg,
  fat_g: nonNeg,
  sugar_g: nonNeg,
  fiber_g: nonNeg.optional(),
  sodium_mg: nonNeg.optional(),
  sat_fat_g: optNonNeg.optional(),
  cholesterol_mg: optNonNeg.optional(),
  caffeine_mg: optNonNeg.optional(),
  alcohol_g: optNonNeg.optional(),
  confidence: z.number().min(0).max(1).nullable().optional(),
});

export const AnalyzeResponseSchema = z.object({
  ai_request_id: z.string().nullable().optional(),
  analysis: z.object({
    is_food: z.boolean(),
    items: z.array(ItemSchema),
    overall_confidence: z.number().min(0).max(1).optional(),
    clarifying_questions: z.array(QuestionSchema).optional().default([]),
    notes: z.string().nullable().optional(),
  }),
  low_confidence: z.boolean().optional().default(false),
  quota: z.object({ used: z.number(), limit: z.number() }).nullable().optional(),
});
export type AnalyzeResponse = z.output<typeof AnalyzeResponseSchema>;

// ---------------------------------------------------------------------------------------------
// Draft = what the confirm screen edits before saving

export interface DraftItem {
  name: string;
  portionText: string | null;
  /** Base nutrients (quantity 1), before clarifying answers. */
  nutrients: Nutrients;
  /** Saturated fat, cholesterol, caffeine, alcohol of the same portion (null = unknown). */
  extras?: ExtraNutrients;
  confidence: number | null;
  barcode?: string | null;
  savedFoodId?: string | null;
  /** AI weight of `portionText` (portion units, NUT-13). */
  grams?: number | null;
  /** Portion factor relative to the reference of `portionText` (set by the item editor). */
  quantity?: number;
  /**
   * Set once the user edited the item (screen 62): `nutrients` are final, no question applies any
   * more, and these records (AI answers + edit marks) are stored in `meal_items.clarifications`.
   */
  edits?: nutrition.AppliedClarification[];
}

export interface DraftOption {
  id: string;
  label: string;
  kcalDelta: number;
}

export interface DraftQuestion extends nutrition.ClarificationQuestion {
  question: string;
  labels: DraftOption[];
}

export interface MealDraft {
  source: 'photo' | 'text' | 'barcode';
  slot: MealSlot;
  items: DraftItem[];
  questions: DraftQuestion[];
  aiRequestId: string | null;
  photoPath: string | null;
  confidence: number | null;
  lowConfidence: boolean;
  isFood: boolean;
  notes: string | null;
}

/** Converts a validated AI response into an editable draft (≤ 3 questions, option ids = index). */
export function draftFromAnalysis(
  res: AnalyzeResponse,
  ctx: { source: 'photo' | 'text'; slot: MealSlot; photoPath?: string | null },
): MealDraft {
  const questions: DraftQuestion[] = res.analysis.clarifying_questions
    .slice(0, nutrition.MAX_CLARIFYING_QUESTIONS)
    .map((q) => {
      const def = q.options.findIndex((o) => o.is_default);
      return {
        id: q.id,
        question: q.question,
        itemIndex: q.item_index ?? null,
        options: q.options.map((o, i) => ({ id: String(i), delta: { ...o.adjustment } })),
        defaultOptionId: def >= 0 ? String(def) : null,
        labels: q.options.map((o, i) => ({
          id: String(i),
          label: o.label,
          kcalDelta: Math.round(o.adjustment.kcal ?? 0),
        })),
      };
    });
  return {
    source: ctx.source,
    slot: ctx.slot,
    items: res.analysis.items.map((it) => ({
      name: it.name.slice(0, 120),
      portionText: it.portion_text ?? null,
      nutrients: nutrition.roundNutrients(it),
      extras: nutrition.toExtras(it),
      confidence: it.confidence ?? null,
      grams: it.grams ?? null,
    })),
    questions,
    aiRequestId: res.ai_request_id ?? null,
    photoPath: ctx.photoPath ?? null,
    confidence: res.analysis.overall_confidence ?? null,
    lowConfidence: res.low_confidence,
    isFood: res.analysis.is_food,
    notes: res.analysis.notes ?? null,
  };
}

/** Initial answers: each question's default option. */
export function defaultAnswers(questions: readonly DraftQuestion[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const q of questions) if (q.defaultOptionId) out[q.id] = q.defaultOptionId;
  return out;
}

export interface ComputedItem extends DraftItem {
  /** Final nutrients after answers × portion (what is stored in meal_items). */
  final: Nutrients;
  /** Final extras (null = unknown); see `finalExtrasOf`. */
  finalExtras: ExtraNutrients;
  /** Applied answers + the item editor's records (`meal_items.clarifications`). */
  clarifications: nutrition.AppliedClarification[];
  /** `meal_items.quantity`. */
  quantity: number;
}

/**
 * Applies the clarifying answers on device (no second AI call, D-014) and then the portion
 * multiplier – the order prescribed by `nutrition.applyClarifications`.
 */
export function computeDraft(
  draft: Pick<MealDraft, 'items' | 'questions'>,
  answers: Readonly<Record<string, string>>,
  portion = 1,
): { items: ComputedItem[]; totals: Nutrients } {
  const applied = nutrition.applyClarifications(
    draft.items.map((i) => i.nutrients),
    draft.questions,
    answers,
  );
  const items = draft.items.map((item, idx) => ({
    ...item,
    final: nutrition.scaleNutrients(applied.items[idx] ?? item.nutrients, portion),
    finalExtras: finalExtrasOf(item, applied.items[idx], portion),
    clarifications: [...nutrition.clarificationsForItem(applied.applied, idx), ...(item.edits ?? [])],
    quantity: Math.round((item.quantity ?? 1) * portion * 100) / 100,
  }));
  return { items, totals: nutrition.sumNutrients(items.map((i) => i.final)) };
}

/**
 * Extras follow the item: × portion, and × the kcal change of the clarifying answers ("ít dầu"
 * lowers both) – an estimate, clamped to ¼–4×, since answers only carry kcal / macro deltas.
 */
export function finalExtrasOf(
  item: Pick<DraftItem, 'nutrients' | 'extras'>,
  answered: Nutrients | undefined,
  portion: number,
): ExtraNutrients {
  const base = item.extras ?? nutrition.unknownExtras();
  const ratio = answered && item.nutrients.kcal > 0 ? Math.min(4, Math.max(0.25, answered.kcal / item.nutrients.kcal)) : 1;
  return nutrition.scaleExtras(base, ratio * portion);
}

// ---------------------------------------------------------------------------------------------
// Editing one draft item (screen 62)

/** Questions with `itemIndex` null target the item with the most kcal – pin that before items change. */
function pinQuestions(draft: Pick<MealDraft, 'items' | 'questions'>): DraftQuestion[] {
  const main = nutrition.mainItemIndex(draft.items.map((i) => i.nutrients));
  return draft.questions.map((q) => (q.itemIndex == null ? { ...q, itemIndex: main } : q));
}

function pruneAnswers(
  answers: Readonly<Record<string, string>>,
  questions: readonly DraftQuestion[],
): Record<string, string> {
  const ids = new Set(questions.map((q) => q.id));
  return Object.fromEntries(Object.entries(answers).filter(([id]) => ids.has(id)));
}

/** A draft item in `meal_items` shape (what the item editor reads). */
export type DraftItemRow = Nutrients &
  ExtraNutrients & {
    name: string;
    portion_text: string | null;
    quantity: number;
    clarifications: nutrition.AppliedClarification[];
    confidence: number | null;
    saved_food_id: string | null;
    grams: number | null;
  };

/** Item `index` as the item editor sees it: answers applied, records for `meal_items.clarifications`. */
export function draftItemRow(
  draft: Pick<MealDraft, 'items' | 'questions'>,
  answers: Readonly<Record<string, string>>,
  index: number,
): DraftItemRow | null {
  const item = draft.items[index];
  if (!item) return null;
  const computed = computeDraft(draft, answers).items[index]!;
  return {
    ...computed.final,
    ...computed.finalExtras,
    name: item.name,
    portion_text: item.portionText,
    quantity: item.quantity ?? 1,
    clarifications: computed.clarifications,
    confidence: item.confidence,
    saved_food_id: item.savedFoodId ?? null,
    grams: item.grams ?? null,
  };
}

/**
 * Replaces item `index` with the editor's result. Its clarifying questions are dropped (the user has
 * now set the item explicitly) together with their answers.
 */
export function replaceDraftItem<D extends Pick<MealDraft, 'items' | 'questions'>>(
  draft: D,
  answers: Readonly<Record<string, string>>,
  index: number,
  item: DraftItem,
): { draft: D; answers: Record<string, string> } {
  if (!draft.items[index]) return { draft, answers: { ...answers } };
  const questions = pinQuestions(draft).filter((q) => q.itemIndex !== index);
  const items = draft.items.map((it, i) => (i === index ? item : it));
  return { draft: { ...draft, items, questions }, answers: pruneAnswers(answers, questions) };
}

/** Removes item `index` and its questions; later questions keep pointing at their items. */
export function removeDraftItem<D extends Pick<MealDraft, 'items' | 'questions'>>(
  draft: D,
  answers: Readonly<Record<string, string>>,
  index: number,
): { draft: D; answers: Record<string, string> } {
  if (!draft.items[index]) return { draft, answers: { ...answers } };
  const questions = pinQuestions(draft)
    .filter((q) => q.itemIndex !== index)
    .map((q) => (q.itemIndex != null && q.itemIndex > index ? { ...q, itemIndex: q.itemIndex - 1 } : q));
  const items = draft.items.filter((_, i) => i !== index);
  return { draft: { ...draft, items, questions }, answers: pruneAnswers(answers, questions) };
}

export interface BarcodeRowLike {
  kcal_100g: number | null;
  protein_g_100g: number | null;
  carb_g_100g: number | null;
  fat_g_100g: number | null;
  sugar_g_100g: number | null;
  fiber_g_100g: number | null;
  sodium_mg_100g: number | null;
  sat_fat_g_100g?: number | null;
  cholesterol_mg_100g?: number | null;
  caffeine_mg_100g?: number | null;
  alcohol_g_100g?: number | null;
}

/** Per-100 g barcode row → nutrients for `grams` grams. */
export function barcodeNutrients(p: BarcodeRowLike, grams: number): Nutrients {
  return nutrition.scaleNutrients(
    {
      kcal: p.kcal_100g,
      protein_g: p.protein_g_100g,
      carb_g: p.carb_g_100g,
      fat_g: p.fat_g_100g,
      sugar_g: p.sugar_g_100g,
      fiber_g: p.fiber_g_100g,
      sodium_mg: p.sodium_mg_100g,
    },
    Math.max(0, grams) / 100,
  );
}

/** Per-100 g barcode extras → extras for `grams` grams (unknown stays unknown). */
export function barcodeExtras(p: BarcodeRowLike, grams: number): ExtraNutrients {
  return nutrition.scaleExtras(
    {
      sat_fat_g: p.sat_fat_g_100g,
      cholesterol_mg: p.cholesterol_mg_100g,
      caffeine_mg: p.caffeine_mg_100g,
      alcohol_g: p.alcohol_g_100g,
    },
    Math.max(0, grams) / 100,
  );
}
