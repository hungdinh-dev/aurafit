import type { nutrition } from '@aurafit/core';

/**
 * "Bữa ăn" card on Today (PRG-05): the selected day's meals grouped by slot – the compact
 * overview (4 tiles + kcal share bar) and the "Chi tiết" list. Pure, unit tested.
 */

export type MealSlot = nutrition.MealSlot;

export const MEAL_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'] as const;

/** The fields of a logged meal this card reads (a `meal_entries` row with its items). */
export interface MealLike {
  id: string;
  meal_slot: string;
  eaten_at: string;
  meal_items: readonly {
    id: string;
    name: string;
    portion_text: string | null;
    kcal: number | null;
    protein_g: number | null;
  }[];
}

export interface SlotItem {
  id: string;
  /** The meal entry the item belongs to (opens its detail). */
  mealId: string;
  name: string;
  portion: string | null;
  kcal: number;
  proteinG: number;
}

export interface SlotSummary {
  slot: MealSlot;
  items: SlotItem[];
  kcal: number;
  proteinG: number;
  /** Earliest `eaten_at` of the slot's entries, null when nothing is logged. */
  firstAt: string | null;
  /** Share of the day's kcal, 0–1 (0 when the day has no kcal). */
  share: number;
}

export interface DayMeals {
  slots: SlotSummary[];
  /** Slots with at least one item. */
  loggedSlots: number;
  kcal: number;
}

const n = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const isSlot = (s: string): s is MealSlot => (MEAL_SLOTS as readonly string[]).includes(s);

/** Groups a day's meals by slot (unknown slots count as snack), in eating order inside a slot. */
export function groupDayMeals(meals: readonly MealLike[] | null | undefined): DayMeals {
  const sorted = [...(meals ?? [])].sort((a, b) => Date.parse(a.eaten_at) - Date.parse(b.eaten_at));
  const slots = MEAL_SLOTS.map((slot) => {
    const entries = sorted.filter((m) => (isSlot(m.meal_slot) ? m.meal_slot : 'snack') === slot);
    const items = entries.flatMap((m) =>
      m.meal_items.map((it) => ({
        id: it.id,
        mealId: m.id,
        name: it.name,
        portion: it.portion_text,
        kcal: Math.round(n(it.kcal)),
        proteinG: Math.round(n(it.protein_g)),
      }))
    );
    return {
      slot,
      items,
      kcal: items.reduce((t, i) => t + i.kcal, 0),
      proteinG: items.reduce((t, i) => t + i.proteinG, 0),
      firstAt: items.length ? (entries.find((m) => m.meal_items.length > 0)?.eaten_at ?? null) : null,
      share: 0,
    };
  });
  const kcal = slots.reduce((t, s) => t + s.kcal, 0);
  return {
    slots: slots.map((s) => ({ ...s, share: kcal > 0 ? s.kcal / kcal : 0 })),
    loggedSlots: slots.filter((s) => s.items.length > 0).length,
    kcal,
  };
}

/**
 * The slot whose box holds `y` while a dish is dragged (boxes in list coordinates, top to bottom).
 * Above the first box → the first slot, below the last → the last, in a gap → the nearer box.
 */
export function slotAtY(boxes: readonly { slot: MealSlot; y: number; h: number }[], y: number): MealSlot | null {
  const real = boxes.filter((b) => b.h > 0);
  if (!real.length) return null;
  let best = real[0]!;
  let bestDist = Infinity;
  for (const b of real) {
    if (y >= b.y && y < b.y + b.h) return b.slot;
    const dist = y < b.y ? b.y - y : y - (b.y + b.h);
    if (dist < bestDist) {
      bestDist = dist;
      best = b;
    }
  }
  return best.slot;
}
