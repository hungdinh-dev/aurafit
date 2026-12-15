/**
 * Weekly meal plan (PLN-01…03): builds breakfast / lunch / dinner / snacks for 7 days from the
 * built-in food database and the starter recipes so each day lands near the user's kcal and protein
 * targets, honours simple preferences (meals per day, diet style, foods to avoid, eating lunch out,
 * cooking time, budget, household size, batch cooking), varies dishes across the week, keeps locked
 * and eaten items when a day is regenerated, and finds equivalent swaps for one dish.
 *
 * Rule-based and on device (no AI), deterministic for a given seed (mulberry32 PRNG).
 *
 * How a day is built: each meal has a template of roles (dinner = rice + món mặn + canh + rau, the
 * Vietnamese "mâm cơm"; lunch out = one dish; breakfast = one dish + an optional side; snacks = one
 * item each). For every day we try `ATTEMPTS` random picks (unused dishes are more likely), tune the
 * portions of each pick by local search (rice in ½ bowls, mains ×1 / ×1½ / ×2…) against the score
 * below, and keep the best pick. Kept items (locked / eaten) are fixed and their roles not refilled.
 *
 * Tolerances (our choice; FEATURES.md PLN-01 asks for ±5 %): kcal within ±5 % of the target and
 * protein at least 95 % of it (up to +20 % is fine) – the two numbers that drive weight change and
 * muscle retention (targets.ts). The carb / fat split is a preference, so it is shown but only
 * scored lightly and has a wider band (±15 %).
 */
import { builtinFoodById, type BuiltinFood } from './foodDb';
import { foldText } from './foodSearch';
import {
  RECIPES,
  recipeById,
  recipeCostVnd,
  recipeIngredientById,
  recipeNutrition,
  recipeTags,
  recipeTotalMin,
  type FoodTag,
  type Recipe,
} from './recipes';
import type { MealSlot, Nutrients } from './types';
import { addDays, type LocalDate } from '../time';

// ---------------------------------------------------------------------------------------------
// Settings (PLN-01 "Tạo thực đơn")

export const PLAN_STYLES = ['viet', 'clean', 'protein', 'vegetarian', 'lowcarb'] as const;
export type PlanStyle = (typeof PLAN_STYLES)[number];

/** "Không ăn và dị ứng" chips → the tags they exclude. */
export const AVOID_OPTIONS = [
  'seafood',
  'shellfish',
  'fish',
  'dairy',
  'egg',
  'peanut',
  'soy',
  'gluten',
  'beef',
  'pork',
  'offal',
  'cilantro',
] as const;
export type AvoidOption = (typeof AVOID_OPTIONS)[number];

/** "Hải sản" is read conservatively (allergies): fish and shellfish. */
const AVOID_TAGS: Readonly<Record<AvoidOption, readonly FoodTag[]>> = {
  seafood: ['fish', 'shellfish'],
  shellfish: ['shellfish'],
  fish: ['fish'],
  dairy: ['dairy'],
  egg: ['egg'],
  peanut: ['peanut'],
  soy: ['soy'],
  gluten: ['gluten'],
  beef: ['beef'],
  pork: ['pork'],
  offal: ['offal'],
  cilantro: ['cilantro'],
};

export const COOK_TIME_OPTIONS = [15, 30, 45, 60] as const;
export type CookTimeOption = (typeof COOK_TIME_OPTIONS)[number];

export interface MealPlanSettings {
  /** Main meals per day: 2 = lunch + dinner, 3 = breakfast + lunch + dinner. */
  mains: 2 | 3;
  snacks: 0 | 1 | 2;
  style: PlanStyle;
  avoid: AvoidOption[];
  /** Free text "Món hoặc nguyên liệu không thích", comma separated. */
  avoidText: string;
  /** Weekday lunch at a stall / canteen (no cooking). */
  eatOutLunch: boolean;
  /** Longest cooking time per dish, minutes; 60 = no limit. */
  maxCookMin: CookTimeOption;
  /** Household grocery budget per day, VND (0 = no budget). */
  budgetVnd: number;
  /** People eating the shared dinner (mâm cơm). */
  people: number;
  /** Cook a braise / stew once and eat it again on the following day(s). */
  batch: boolean;
  /** How many more days a batch-cooked dish is eaten. */
  reuse: 1 | 2 | 3;
}

export const DEFAULT_MEAL_PLAN_SETTINGS: MealPlanSettings = {
  mains: 3,
  snacks: 1,
  style: 'viet',
  avoid: [],
  avoidText: '',
  eatOutLunch: true,
  maxCookMin: 30,
  budgetVnd: 150_000,
  people: 1,
  batch: false,
  reuse: 1,
};

export const BUDGET_MIN_VND = 50_000;
export const BUDGET_MAX_VND = 500_000;
export const PEOPLE_MAX = 8;

const oneOf = <T>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const intIn = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

/** Settings from `meal_plans.settings` (jsonb): unknown / invalid fields fall back to the defaults. */
export function normalizeMealPlanSettings(raw: unknown): MealPlanSettings {
  const d = DEFAULT_MEAL_PLAN_SETTINGS;
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof MealPlanSettings, unknown>>;
  const avoid = Array.isArray(r.avoid) ? AVOID_OPTIONS.filter((a) => (r.avoid as unknown[]).includes(a)) : d.avoid;
  return {
    mains: oneOf([2, 3] as const, r.mains, d.mains),
    snacks: oneOf([0, 1, 2] as const, r.snacks, d.snacks),
    style: oneOf(PLAN_STYLES, r.style, d.style),
    avoid,
    avoidText: typeof r.avoidText === 'string' ? r.avoidText.slice(0, 200) : d.avoidText,
    eatOutLunch: typeof r.eatOutLunch === 'boolean' ? r.eatOutLunch : d.eatOutLunch,
    maxCookMin: oneOf(COOK_TIME_OPTIONS, r.maxCookMin, d.maxCookMin),
    budgetVnd: r.budgetVnd === 0 ? 0 : intIn(r.budgetVnd, BUDGET_MIN_VND, BUDGET_MAX_VND, d.budgetVnd),
    people: intIn(r.people, 1, PEOPLE_MAX, d.people),
    batch: typeof r.batch === 'boolean' ? r.batch : d.batch,
    reuse: oneOf([1, 2, 3] as const, r.reuse, d.reuse),
  };
}

// ---------------------------------------------------------------------------------------------
// Meal structure

/** Kcal share of each meal (MealPlanSetup design, "Chia kcal theo bữa"). Snacks: total of all snacks. */
export function mealSplit(settings: Pick<MealPlanSettings, 'mains' | 'snacks'>): Partial<Record<MealSlot, number>> {
  const key = `${settings.mains}-${settings.snacks}`;
  const SPLITS: Record<string, Partial<Record<MealSlot, number>>> = {
    '2-0': { lunch: 0.5, dinner: 0.5 },
    '2-1': { lunch: 0.45, dinner: 0.45, snack: 0.1 },
    '2-2': { lunch: 0.4, dinner: 0.4, snack: 0.2 },
    '3-0': { breakfast: 0.25, lunch: 0.4, dinner: 0.35 },
    '3-1': { breakfast: 0.25, lunch: 0.35, dinner: 0.3, snack: 0.1 },
    '3-2': { breakfast: 0.2, lunch: 0.35, dinner: 0.25, snack: 0.2 },
  };
  return SPLITS[key] ?? SPLITS['3-1']!;
}

export const PLAN_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export type PlanRole = 'breakfast' | 'side' | 'dish' | 'staple' | 'main' | 'soup' | 'veg' | 'snack';

/** Roles that can appear in a slot (swap candidates share the item's role). */
const SLOT_ROLES: Readonly<Record<MealSlot, readonly PlanRole[]>> = {
  breakfast: ['breakfast', 'side'],
  lunch: ['dish', 'staple', 'main', 'veg', 'soup'],
  dinner: ['staple', 'main', 'soup', 'veg'],
  snack: ['snack'],
};

/** Shared with the household (cooked for `people`): the evening mâm cơm. */
export const SHARED_SLOTS: readonly MealSlot[] = ['dinner'];

// ---------------------------------------------------------------------------------------------
// Dishes the planner can use

export interface DishRef {
  kind: 'food' | 'recipe';
  id: string;
}

export const dishKey = (ref: DishRef): string => `${ref.kind}:${ref.id}`;

export interface PlanDish {
  key: string;
  ref: DishRef;
  name: string;
  nameEn: string;
  roles: readonly PlanRole[];
  /** Nutrients of one serving. */
  per: Nutrients;
  /** Allowed serving multiples, smallest first. */
  portions: readonly number[];
  tags: readonly FoodTag[];
  /** Cooking time, minutes (0 = ready to eat or bought). */
  totalMin: number;
  /** Bought at a stall / restaurant: no cooking, no grocery, not in the budget. */
  eatOut: boolean;
  /** Estimated cost of one serving cooked at home, VND (null = unknown). */
  costVnd: number | null;
  keepsDays: number;
  fried: boolean;
  /** Folded names (+ ingredient names) for the free-text "không thích" filter. */
  searchText: string;
}

type FoodEntry = {
  id: string;
  roles: readonly PlanRole[];
  tags?: readonly FoodTag[];
  eatOut?: boolean;
  portions?: readonly number[];
  fried?: boolean;
};

/** Stall portions: "xin ít cơm / bún" (¾), a normal one, or a large one (1½). */
const EAT_OUT_PORTIONS = [0.75, 1, 1.5] as const;

/**
 * Built-in foods the planner uses, with roles and tags (not in foodDb). Tags are conservative:
 * street dishes seasoned with fish sauce carry `fish`; bún bò Huế (mắm ruốc, huyết) carries
 * `shellfish` and `offal`.
 */
const FOOD_ENTRIES: readonly FoodEntry[] = [
  // Breakfast out
  { id: 'pho-bo', roles: ['breakfast', 'dish'], tags: ['meat', 'beef', 'fish'], eatOut: true },
  { id: 'pho-ga', roles: ['breakfast', 'dish'], tags: ['meat', 'fish'], eatOut: true },
  { id: 'banh-mi-trung', roles: ['breakfast'], tags: ['egg', 'gluten', 'soy'], eatOut: true, fried: true, portions: [1] },
  { id: 'banh-mi-ga', roles: ['breakfast'], tags: ['meat', 'gluten', 'soy'], eatOut: true, portions: [1] },
  { id: 'xoi-ga', roles: ['breakfast'], tags: ['meat'], eatOut: true },
  { id: 'chao-ga', roles: ['breakfast'], tags: ['meat', 'fish'], eatOut: true, portions: [1] },
  { id: 'banh-cuon', roles: ['breakfast'], tags: ['meat', 'pork', 'fish'], eatOut: true },
  // Lunch out
  { id: 'com-tam-suon', roles: ['dish'], tags: ['meat', 'pork', 'fish'], eatOut: true },
  { id: 'com-ga-hai-nam', roles: ['dish'], tags: ['meat', 'soy'], eatOut: true },
  { id: 'bun-cha', roles: ['dish'], tags: ['meat', 'pork', 'fish'], eatOut: true },
  { id: 'bun-thit-nuong', roles: ['dish'], tags: ['meat', 'pork', 'fish', 'peanut'], eatOut: true },
  { id: 'bun-bo-nam-bo', roles: ['dish'], tags: ['meat', 'beef', 'fish', 'peanut'], eatOut: true },
  { id: 'bun-bo-hue', roles: ['dish'], tags: ['meat', 'beef', 'pork', 'fish', 'shellfish', 'offal'], eatOut: true },
  { id: 'mien-ga', roles: ['dish'], tags: ['meat', 'fish'], eatOut: true },
  { id: 'bun-ca', roles: ['dish'], tags: ['meat', 'fish'], eatOut: true },
  { id: 'com-binh-dan', roles: ['dish'], tags: ['meat', 'pork', 'fish'], eatOut: true },
  // Rice at home
  { id: 'com-trang', roles: ['staple'], portions: [0.5, 1, 1.5, 2, 2.5] },
  { id: 'com-gao-lut', roles: ['staple'], portions: [0.5, 1, 1.5, 2, 2.5] },
  // Sides and snacks at home
  { id: 'trung-luoc', roles: ['side', 'snack'], tags: ['egg'], portions: [1, 2] },
  { id: 'sua-chua-hy-lap', roles: ['side', 'snack'], tags: ['dairy'], portions: [1] },
  { id: 'sua-tuoi-khong-duong', roles: ['side', 'snack'], tags: ['dairy'], portions: [1] },
  { id: 'chuoi', roles: ['side', 'snack'], portions: [1] },
  { id: 'whey', roles: ['snack'], tags: ['dairy'], portions: [1, 1.5] },
  { id: 'sua-chua-khong-duong', roles: ['snack'], tags: ['dairy'], portions: [1, 2] },
  { id: 'hat-dieu', roles: ['snack'], portions: [1] },
  { id: 'hanh-nhan', roles: ['snack'], portions: [1] },
  { id: 'tao', roles: ['snack'], portions: [1] },
  { id: 'oi', roles: ['snack'], portions: [1] },
  { id: 'khoai-lang', roles: ['snack'], portions: [1] },
];

/** Built-in foods bought as ingredients: what one serving takes, in recipe ingredients (grams). */
const FOOD_AS_INGREDIENTS: Readonly<Record<string, readonly { id: string; grams: number }[]>> = {
  // Cooked rice → raw rice by energy: 1 bowl (150 g, 195 kcal) ≈ 53 g raw (USDA raw white rice 365 kcal/100 g).
  'com-trang': [{ id: 'gao-trang', grams: (195 / 365) * 100 }],
  'com-gao-lut': [{ id: 'gao-lut', grams: (185 / 367) * 100 }],
  'trung-luoc': [{ id: 'trung-ga', grams: 50 }],
  chuoi: [{ id: 'chuoi', grams: 118 }],
  'sua-tuoi-khong-duong': [{ id: 'sua-tuoi', grams: 180 }],
};

/** Ingredients of one serving of a built-in food bought at the market (null = bought as is or eaten out). */
export function foodAsIngredients(foodId: string): readonly { id: string; grams: number }[] | null {
  return FOOD_AS_INGREDIENTS[foodId] ?? null;
}

const RECIPE_PORTIONS: Readonly<Record<Recipe['role'], readonly number[]>> = {
  main: [1, 1.5, 2],
  soup: [1, 1.5],
  veg: [1, 1.5, 2],
  dish: [1, 1.5, 2],
  breakfast: [1, 1.5],
};

function costOfFood(food: BuiltinFood): number | null {
  const parts = FOOD_AS_INGREDIENTS[food.id];
  if (!parts) return null;
  let total = 0;
  for (const p of parts) {
    const ing = recipeIngredientById(p.id);
    if (!ing) return null;
    total += (ing.priceVndPerKg * p.grams) / 1000;
  }
  return Math.round(total / 100) * 100;
}

function foodDish(entry: FoodEntry): PlanDish {
  const food = builtinFoodById(entry.id);
  if (!food) throw new Error(`meal plan: unknown built-in food ${entry.id}`);
  const eatOut = entry.eatOut ?? false;
  return {
    key: dishKey({ kind: 'food', id: food.id }),
    ref: { kind: 'food', id: food.id },
    name: food.name,
    nameEn: food.nameEn,
    roles: entry.roles,
    per: {
      kcal: food.kcal,
      protein_g: food.protein_g,
      carb_g: food.carb_g,
      fat_g: food.fat_g,
      sugar_g: food.sugar_g,
      fiber_g: food.fiber_g,
      sodium_mg: food.sodium_mg,
    },
    portions: entry.portions ?? (eatOut ? EAT_OUT_PORTIONS : [1]),
    tags: entry.tags ?? [],
    totalMin: 0,
    eatOut,
    costVnd: eatOut ? null : costOfFood(food),
    keepsDays: 0,
    fried: entry.fried ?? false,
    searchText: foldText([food.name, food.nameEn, ...food.aliases].join(' ')),
  };
}

function recipeDish(recipe: Recipe): PlanDish {
  const names = recipe.ingredients.map((i) => recipeIngredientById(i.id)?.name ?? '');
  return {
    key: dishKey({ kind: 'recipe', id: recipe.id }),
    ref: { kind: 'recipe', id: recipe.id },
    name: recipe.name,
    nameEn: recipe.nameEn,
    roles: [recipe.role],
    per: recipeNutrition(recipe),
    portions: RECIPE_PORTIONS[recipe.role],
    tags: recipeTags(recipe),
    totalMin: recipeTotalMin(recipe),
    eatOut: false,
    costVnd: recipeCostVnd(recipe),
    keepsDays: recipe.keepsDays,
    fried: recipe.fried ?? false,
    searchText: foldText([recipe.name, recipe.nameEn, ...names].join(' ')),
  };
}

/** Every dish the planner may use: built-in foods first, then recipes. */
export const PLAN_DISHES: readonly PlanDish[] = [...FOOD_ENTRIES.map(foodDish), ...RECIPES.map(recipeDish)];

const DISH_BY_KEY = new Map(PLAN_DISHES.map((d) => [d.key, d]));

/**
 * The dish behind a reference: a planner dish, or – for a built-in food added by hand that the
 * planner does not use – a one-portion dish built from the food database. Null when unknown.
 */
export function planDish(ref: DishRef): PlanDish | null {
  const hit = DISH_BY_KEY.get(dishKey(ref));
  if (hit) return hit;
  if (ref.kind === 'recipe') {
    const r = recipeById(ref.id);
    return r ? recipeDish(r) : null;
  }
  const food = builtinFoodById(ref.id);
  return food ? foodDish({ id: food.id, roles: [], portions: [1] }) : null;
}

/** Terms of the free-text "không thích" field (folded, ≥ 2 characters). */
export function dislikeTerms(text: string): string[] {
  return text
    .split(/[,;\n]+/)
    .map((t) => foldText(t))
    .filter((t) => t.length >= 2);
}

/** Whether a dish is allowed by the settings (avoid list, dislikes, diet style, cooking time). */
export function dishAllowed(dish: PlanDish, settings: MealPlanSettings): boolean {
  const banned = new Set<FoodTag>(settings.avoid.flatMap((a) => AVOID_TAGS[a]));
  if (settings.style === 'vegetarian') banned.add('meat');
  if (dish.tags.some((t) => banned.has(t))) return false;
  for (const term of dislikeTerms(settings.avoidText)) if (dish.searchText.includes(term)) return false;
  if (settings.style === 'clean' && dish.fried) return false;
  if (settings.style === 'lowcarb' && (dish.roles.includes('dish') || dish.roles.includes('breakfast'))) {
    const carbShare = dish.per.kcal > 0 ? (dish.per.carb_g * 4) / dish.per.kcal : 0;
    if (carbShare > 0.5) return false;
  }
  if (settings.maxCookMin < 60 && dish.totalMin > settings.maxCookMin) return false;
  return true;
}

function portionsFor(dish: PlanDish, role: PlanRole, settings: MealPlanSettings): readonly number[] {
  if (role === 'staple' && settings.style === 'lowcarb') return dish.portions.filter((p) => p <= 1);
  return dish.portions;
}

// ---------------------------------------------------------------------------------------------
// Plan items, totals, status

export interface PlanItem {
  date: LocalDate;
  slot: MealSlot;
  ref: DishRef;
  /** Servings of the dish (portion factor of its serving). */
  servings: number;
  locked?: boolean;
  eaten?: boolean;
}

export interface PlanTargets {
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
}

export const PLAN_KCAL_TOLERANCE = 0.05;
export const PLAN_PROTEIN_MIN = 0.95;
export const PLAN_PROTEIN_MAX = 1.2;
export const PLAN_MACRO_TOLERANCE = 0.15;

const ZERO: Nutrients = { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0, sugar_g: 0, fiber_g: 0, sodium_mg: 0 };
const KEYS = Object.keys(ZERO) as (keyof Nutrients)[];
const round1 = (x: number) => Math.round(x * 10) / 10;

function addScaled(acc: Nutrients, per: Nutrients, f: number): void {
  for (const k of KEYS) acc[k] += per[k] * f;
}

function rounded(n: Nutrients): Nutrients {
  const out = { ...n };
  for (const k of KEYS) out[k] = k === 'kcal' || k === 'sodium_mg' ? Math.round(n[k]) : round1(n[k]);
  return out;
}

/** Nutrients of one plan item (servings × the dish's serving), rounded; zero for an unknown dish. */
export function planItemNutrients(item: Pick<PlanItem, 'ref' | 'servings'>): Nutrients {
  const dish = planDish(item.ref);
  if (!dish) return { ...ZERO };
  const out = { ...ZERO };
  addScaled(out, dish.per, item.servings);
  return rounded(out);
}

/** Sum of items (unknown dishes count as zero). */
export function planTotals(items: readonly Pick<PlanItem, 'ref' | 'servings'>[]): Nutrients {
  const out = { ...ZERO };
  for (const it of items) {
    const dish = planDish(it.ref);
    if (dish) addScaled(out, dish.per, it.servings);
  }
  return rounded(out);
}

export interface PlanDayStatus {
  /** (actual − target) ÷ target, e.g. −0.012 = −1.2 %. */
  kcalDev: number;
  proteinDev: number;
  carbDev: number;
  fatDev: number;
  kcalOk: boolean;
  proteinOk: boolean;
  carbOk: boolean;
  fatOk: boolean;
  /** kcal and protein within tolerance (the day "đạt"). */
  ok: boolean;
}

const dev = (actual: number, target: number) => (target > 0 ? (actual - target) / target : 0);

export function planDayStatus(totals: Pick<Nutrients, 'kcal' | 'protein_g' | 'carb_g' | 'fat_g'>, targets: PlanTargets): PlanDayStatus {
  const kcalDev = dev(totals.kcal, targets.kcal);
  const proteinDev = dev(totals.protein_g, targets.protein_g);
  const carbDev = dev(totals.carb_g, targets.carb_g);
  const fatDev = dev(totals.fat_g, targets.fat_g);
  const kcalOk = Math.abs(kcalDev) <= PLAN_KCAL_TOLERANCE + 1e-9;
  const proteinOk = proteinDev >= PLAN_PROTEIN_MIN - 1 - 1e-9 && proteinDev <= PLAN_PROTEIN_MAX - 1 + 1e-9;
  return {
    kcalDev,
    proteinDev,
    carbDev,
    fatDev,
    kcalOk,
    proteinOk,
    carbOk: Math.abs(carbDev) <= PLAN_MACRO_TOLERANCE + 1e-9,
    fatOk: Math.abs(fatDev) <= PLAN_MACRO_TOLERANCE + 1e-9,
    ok: kcalOk && proteinOk,
  };
}

/** The role an item plays in its slot (first role of its dish allowed there), or null. */
export function planItemRole(item: Pick<PlanItem, 'slot' | 'ref'>): PlanRole | null {
  const dish = planDish(item.ref);
  if (!dish) return null;
  return dish.roles.find((r) => SLOT_ROLES[item.slot].includes(r)) ?? null;
}

/** Estimated home-cooking cost of a day's items for the household, VND (eaten-out dishes excluded). */
export function planDayCostVnd(items: readonly Pick<PlanItem, 'slot' | 'ref' | 'servings'>[], people: number): number {
  let total = 0;
  for (const it of items) {
    const dish = planDish(it.ref);
    if (!dish || dish.eatOut || dish.costVnd == null) continue;
    total += dish.costVnd * householdServings(it.slot, it.servings, people);
  }
  return Math.round(total);
}

/**
 * Servings cooked for the household: the user's own portion, plus one standard serving for each
 * other person at a shared meal (dinner). A simple approximation – other people's needs are unknown.
 */
export function householdServings(slot: MealSlot, servings: number, people: number): number {
  return SHARED_SLOTS.includes(slot) ? servings + Math.max(0, people - 1) : servings;
}

// ---------------------------------------------------------------------------------------------
// Leftovers (batch cooking)

export type LeftoverNote = 'leftover' | 'cookExtra';

/**
 * Batch-cooked dinner mains: an item whose recipe keeps ≥ 2 days and is also the previous day's
 * dinner is a leftover ("Dùng lại từ tối qua"); one followed by the same dish the next day is
 * cooked extra ("Nấu dư cho tối mai"). Returns a note per item index.
 */
export function leftoverNotes(items: readonly Pick<PlanItem, 'date' | 'slot' | 'ref'>[]): Map<number, LeftoverNote> {
  const dinnerKeys = new Map<LocalDate, Set<string>>();
  for (const it of items) {
    if (it.slot !== 'dinner') continue;
    const set = dinnerKeys.get(it.date) ?? new Set<string>();
    set.add(dishKey(it.ref));
    dinnerKeys.set(it.date, set);
  }
  const notes = new Map<number, LeftoverNote>();
  items.forEach((it, i) => {
    if (it.slot !== 'dinner' || it.ref.kind !== 'recipe') return;
    const recipe = recipeById(it.ref.id);
    if (!recipe || recipe.keepsDays < 2 || recipe.role !== 'main') return;
    const key = dishKey(it.ref);
    if (dinnerKeys.get(addDays(it.date, -1))?.has(key)) notes.set(i, 'leftover');
    else if (dinnerKeys.get(addDays(it.date, 1))?.has(key)) notes.set(i, 'cookExtra');
  });
  return notes;
}

// ---------------------------------------------------------------------------------------------
// Random numbers (deterministic)

/** 32-bit FNV-1a hash of a string – a seed from user id + week, for example. */
export function seedFromString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small, fast, good enough for picking dishes. Returns floats in [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------
// Generation

/** Picks tried per day; the best one is kept. */
const ATTEMPTS = 48;
const MAX_TUNE_STEPS = 40;

interface Component {
  slot: MealSlot;
  role: PlanRole;
  optional?: boolean;
}

function weekdayIndex(date: LocalDate, weekStart: LocalDate): number {
  const d = Date.parse(`${date}T00:00:00Z`);
  const s = Date.parse(`${weekStart}T00:00:00Z`);
  return Math.round((d - s) / 86_400_000);
}

/** Roles of each meal for a day (`dayIndex` 0 = Monday; Saturday and Sunday lunch at home). */
function dayTemplate(settings: MealPlanSettings, dayIndex: number, rng: () => number): Component[] {
  const out: Component[] = [];
  if (settings.mains === 3) out.push({ slot: 'breakfast', role: 'breakfast' }, { slot: 'breakfast', role: 'side', optional: true });
  const weekend = dayIndex >= 5;
  if (settings.eatOutLunch && !weekend) out.push({ slot: 'lunch', role: 'dish' });
  else if (rng() < 0.5) out.push({ slot: 'lunch', role: 'dish' });
  else out.push({ slot: 'lunch', role: 'staple' }, { slot: 'lunch', role: 'main' }, { slot: 'lunch', role: 'veg' });
  out.push({ slot: 'dinner', role: 'staple' }, { slot: 'dinner', role: 'main' }, { slot: 'dinner', role: 'soup' }, { slot: 'dinner', role: 'veg' });
  for (let i = 0; i < settings.snacks; i++) out.push({ slot: 'snack', role: 'snack' });
  return out;
}

/** Candidates for a component: allowed dishes with the role; lunch "dish" out only on eat-out days. */
function candidatesFor(c: Component, settings: MealPlanSettings, eatOutLunch: boolean): PlanDish[] {
  return PLAN_DISHES.filter((d) => {
    if (!d.roles.includes(c.role) || !dishAllowed(d, settings)) return false;
    if (c.slot === 'lunch' && c.role === 'dish') return eatOutLunch ? d.eatOut : !d.eatOut;
    // Breakfast at home or out; dinner always at home.
    return true;
  });
}

interface Choice {
  comp: Component;
  dish: PlanDish;
  portions: readonly number[];
  idx: number;
  fixed: boolean;
}

interface ScoreContext {
  targets: PlanTargets;
  settings: MealPlanSettings;
  split: Partial<Record<MealSlot, number>>;
}

/** Extra weight on carb / fat deviation beyond PLAN_MACRO_TOLERANCE (kcal and protein use 20). */
const MACRO_BAND_WEIGHT = 6;

function scoreDay(picks: readonly Choice[], ctx: ScoreContext): number {
  const { targets: t, settings } = ctx;
  let k = 0;
  let p = 0;
  let c = 0;
  let f = 0;
  let cost = 0;
  const mealK: Partial<Record<MealSlot, number>> = {};
  let complexity = 0;
  for (const pk of picks) {
    const s = pk.portions[pk.idx] ?? 1;
    const n = pk.dish.per;
    k += n.kcal * s;
    p += n.protein_g * s;
    c += n.carb_g * s;
    f += n.fat_g * s;
    mealK[pk.comp.slot] = (mealK[pk.comp.slot] ?? 0) + n.kcal * s;
    if (!pk.dish.eatOut && pk.dish.costVnd != null) cost += pk.dish.costVnd * householdServings(pk.comp.slot, s, settings.people);
    if (!pk.fixed && s !== 1) complexity += 0.01;
  }
  const kDev = Math.abs(dev(k, t.kcal));
  const pDev = dev(p, t.protein_g);
  const cDev = dev(c, t.carb_g);
  const fDev = dev(f, t.fat_g);
  const proteinWeight = settings.style === 'protein' ? 1.5 : 1;
  const short = Math.max(0, -pDev);
  let score = 3 * kDev + 20 * Math.max(0, kDev - PLAN_KCAL_TOLERANCE);
  score += proteinWeight * (2 * short + 20 * Math.max(0, short - (1 - PLAN_PROTEIN_MIN)));
  score += 0.5 * Math.max(0, pDev - (PLAN_PROTEIN_MAX - 1));
  score += settings.style === 'lowcarb' ? 0.6 * Math.max(0, cDev) : 0.6 * Math.abs(cDev);
  score += (settings.style === 'clean' ? 0.9 : 0.6) * Math.abs(fDev);
  // Outside the ±15 % band the day shows "lệch" in the app: push back harder, still below kcal / protein.
  // Not for vegetarian: its protein comes with fat (tofu, eggs), so the band would only cost protein.
  // Low carb: fewer carbs and more fat are the point, so only the other direction counts.
  const bandWeight = settings.style === 'vegetarian' ? 0 : MACRO_BAND_WEIGHT;
  const lowcarb = settings.style === 'lowcarb';
  const carbMiss = lowcarb ? Math.max(0, cDev) : Math.abs(cDev);
  const fatMiss = lowcarb ? Math.max(0, -fDev) : Math.abs(fDev);
  score += bandWeight * Math.max(0, carbMiss - PLAN_MACRO_TOLERANCE);
  score += bandWeight * Math.max(0, fatMiss - PLAN_MACRO_TOLERANCE);
  for (const slot of PLAN_SLOTS) {
    const share = ctx.split[slot];
    if (share == null || t.kcal <= 0) continue;
    score += (0.5 * Math.abs((mealK[slot] ?? 0) - share * t.kcal)) / t.kcal;
  }
  if (settings.budgetVnd > 0 && cost > settings.budgetVnd) score += (cost - settings.budgetVnd) / settings.budgetVnd;
  return score + complexity;
}

/** Local search on portion indexes of the free picks: best single ±1 step until no improvement. */
function tunePortions(picks: Choice[], ctx: ScoreContext): number {
  let best = scoreDay(picks, ctx);
  for (let step = 0; step < MAX_TUNE_STEPS; step++) {
    let bestMove: { i: number; idx: number; score: number } | null = null;
    for (let i = 0; i < picks.length; i++) {
      const pk = picks[i]!;
      if (pk.fixed) continue;
      for (const d of [-1, 1]) {
        const idx = pk.idx + d;
        if (idx < 0 || idx >= pk.portions.length) continue;
        const prev = pk.idx;
        pk.idx = idx;
        const s = scoreDay(picks, ctx);
        pk.idx = prev;
        if (s < best - 1e-9 && (!bestMove || s < bestMove.score)) bestMove = { i, idx, score: s };
      }
    }
    if (!bestMove) break;
    picks[bestMove.i]!.idx = bestMove.idx;
    best = bestMove.score;
  }
  return best;
}

function startIndex(portions: readonly number[]): number {
  const i = portions.indexOf(1);
  return i >= 0 ? i : 0;
}

function weightedPick<T>(items: readonly T[], weight: (t: T) => number, rng: () => number): T | null {
  if (items.length === 0) return null;
  const ws = items.map((t) => Math.max(0, weight(t)));
  const total = ws.reduce((a, b) => a + b, 0);
  if (total <= 0) return items[Math.floor(rng() * items.length)] ?? null;
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= ws[i]!;
    if (r < 0) return items[i]!;
  }
  return items[items.length - 1]!;
}

export interface GenerateDayInput {
  date: LocalDate;
  weekStart: LocalDate;
  targets: PlanTargets;
  settings: MealPlanSettings;
  /** Items of this day that stay as they are (locked or eaten). */
  keep?: readonly PlanItem[];
  /** Items of the other days of the week (variety and leftovers). */
  others?: readonly PlanItem[];
  seed: number;
}

/** The batch-cooked main to eat again today (yesterday's main that keeps and has reuses left), if any. */
function leftoverMain(input: GenerateDayInput): PlanDish | null {
  const { settings, date } = input;
  if (!settings.batch) return null;
  const others = input.others ?? [];
  const dinnerMain = (d: LocalDate): PlanDish | null => {
    for (const it of others) {
      if (it.date !== d || it.slot !== 'dinner') continue;
      const dish = planDish(it.ref);
      if (dish && dish.roles.includes('main')) return dish;
    }
    return null;
  };
  const prev = dinnerMain(addDays(date, -1));
  if (!prev || prev.keepsDays < 2 || !dishAllowed(prev, settings)) return null;
  // Days in a row the dish has been eaten up to yesterday (1 = cooked yesterday).
  let streak = 0;
  for (let back = 1; back <= 4; back++) {
    if (dinnerMain(addDays(date, -back))?.key === prev.key) streak++;
    else break;
  }
  return streak <= settings.reuse && streak < prev.keepsDays ? prev : null;
}

/** Builds one day: kept items stay, the remaining roles of the day's template are filled and tuned. */
export function generatePlanDay(input: GenerateDayInput): PlanItem[] {
  const { settings, targets, date } = input;
  const keep = (input.keep ?? []).filter((k) => k.date === date);
  const others = input.others ?? [];
  const dayIndex = weekdayIndex(date, input.weekStart);
  const ctx: ScoreContext = { targets, settings, split: mealSplit(settings) };
  const usage = new Map<string, number>();
  for (const it of others) usage.set(dishKey(it.ref), (usage.get(dishKey(it.ref)) ?? 0) + 1);
  const forcedMain = leftoverMain(input);
  const rng = createRng(input.seed ^ seedFromString(date));

  const keptPicks = (): Choice[] =>
    keep.flatMap((k) => {
      const dish = planDish(k.ref);
      if (!dish) return [];
      const role = planItemRole(k) ?? dish.roles[0] ?? 'side';
      return [{ comp: { slot: k.slot, role }, dish, portions: [k.servings], idx: 0, fixed: true }];
    });

  let best: { picks: Choice[]; score: number } | null = null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const picks = keptPicks();
    const filled = new Map<string, number>();
    for (const pk of picks) filled.set(`${pk.comp.slot}:${pk.comp.role}`, (filled.get(`${pk.comp.slot}:${pk.comp.role}`) ?? 0) + 1);
    const template = dayTemplate(settings, dayIndex, rng);
    // A kept lunch dish / mâm decides how lunch is eaten.
    const keptLunch = picks.filter((p) => p.comp.slot === 'lunch').map((p) => p.comp.role);
    const homeMeal: Component[] = (['staple', 'main', 'veg'] as const).map((role) => ({ slot: 'lunch' as const, role }));
    const lunchOut = !keptLunch.length && settings.eatOutLunch && dayIndex < 5;
    let lunchComps: Component[] = keptLunch.includes('dish')
      ? [{ slot: 'lunch', role: 'dish' }]
      : keptLunch.length > 0
        ? homeMeal
        : template.filter((c) => c.slot === 'lunch');
    // No allowed one-dish lunch (e.g. vegetarian and every stall dish has meat): cook a mâm instead.
    if (!keptLunch.length && lunchComps.length === 1 && candidatesFor(lunchComps[0]!, settings, lunchOut).length === 0) {
      lunchComps = homeMeal;
    }
    const comps = [...template.filter((c) => c.slot !== 'lunch'), ...lunchComps];
    const usedToday = new Set(picks.map((p) => p.dish.key));
    for (const comp of comps) {
      const slotRole = `${comp.slot}:${comp.role}`;
      const have = filled.get(slotRole) ?? 0;
      if (have > 0) {
        filled.set(slotRole, have - 1);
        continue;
      }
      if (comp.optional && rng() < 0.4) continue;
      let dish: PlanDish | null = null;
      if (comp.slot === 'dinner' && comp.role === 'main' && forcedMain && !usedToday.has(forcedMain.key)) dish = forcedMain;
      else {
        const cands = candidatesFor(comp, settings, lunchOut).filter((d) => !usedToday.has(d.key));
        dish = weightedPick(
          cands,
          (d) => {
            const used = usage.get(d.key) ?? 0;
            let w = 1 / (1 + 2 * used);
            if (settings.style === 'protein' && d.per.kcal > 0) w *= 0.5 + (d.per.protein_g * 4) / d.per.kcal;
            if (settings.style === 'clean' && d.key === 'food:com-gao-lut') w *= 2;
            return w;
          },
          rng,
        );
      }
      if (!dish) continue;
      usedToday.add(dish.key);
      const portions = portionsFor(dish, comp.role, settings);
      picks.push({ comp, dish, portions, idx: startIndex(portions), fixed: false });
    }
    let score = tunePortions(picks, ctx);
    // Variety: dishes already in the week (staples and planned leftovers excepted).
    for (const pk of picks) {
      if (pk.fixed || pk.comp.role === 'staple' || pk.dish === forcedMain) continue;
      score += 0.12 * (usage.get(pk.dish.key) ?? 0);
    }
    if (!best || score < best.score - 1e-9) best = { picks, score };
  }

  const order = (slot: MealSlot) => PLAN_SLOTS.indexOf(slot);
  const ROLE_ORDER: readonly PlanRole[] = ['breakfast', 'dish', 'staple', 'main', 'soup', 'veg', 'side', 'snack'];
  return (best?.picks ?? [])
    .slice()
    .sort((a, b) => order(a.comp.slot) - order(b.comp.slot) || ROLE_ORDER.indexOf(a.comp.role) - ROLE_ORDER.indexOf(b.comp.role))
    .map((pk) => {
      if (pk.fixed) {
        const kept = keep.find((k) => k.slot === pk.comp.slot && dishKey(k.ref) === pk.dish.key && k.servings === pk.portions[0]);
        if (kept) return { ...kept };
      }
      return { date, slot: pk.comp.slot, ref: pk.dish.ref, servings: pk.portions[pk.idx] ?? 1 };
    });
}

export interface GenerateWeekInput {
  weekStart: LocalDate;
  targets: PlanTargets;
  settings: MealPlanSettings;
  /** Current items of the week; locked and eaten ones are kept, the rest replaced. */
  existing?: readonly PlanItem[];
  /** Days to (re)build; default the whole week. Other days keep their items. */
  dates?: readonly LocalDate[];
  seed: number;
}

/** The 7 dates (Monday first) of the week starting `weekStart`. */
export function planWeekDates(weekStart: LocalDate): LocalDate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/**
 * Builds (or rebuilds) days of a week in date order. Returns ALL items of the week: rebuilt days
 * (kept items + new ones) and untouched days as they were.
 */
export function generateMealPlan(input: GenerateWeekInput): PlanItem[] {
  const week = planWeekDates(input.weekStart);
  const rebuild = new Set(input.dates ?? week);
  const existing = input.existing ?? [];
  let items: PlanItem[] = existing.filter((it) => !rebuild.has(it.date));
  for (const date of week) {
    if (!rebuild.has(date)) continue;
    const keep = existing.filter((it) => it.date === date && (it.locked || it.eaten));
    const day = generatePlanDay({
      date,
      weekStart: input.weekStart,
      targets: input.targets,
      settings: input.settings,
      keep,
      others: items,
      seed: input.seed,
    });
    items = [...items, ...day];
  }
  const dayOrder = new Map(week.map((d, i) => [d, i]));
  return items.sort((a, b) => (dayOrder.get(a.date) ?? 0) - (dayOrder.get(b.date) ?? 0));
}

// ---------------------------------------------------------------------------------------------
// Swap (PLN-03)

export interface SwapCandidate {
  dish: PlanDish;
  servings: number;
  /** Nutrients of the candidate at `servings`. */
  nutrients: Nutrients;
  deltaKcal: number;
  deltaProtein: number;
  /** The day's totals after the swap. */
  dayAfter: Nutrients;
  /** The day stays within the kcal / protein tolerance after the swap. */
  withinTolerance: boolean;
}

export interface SwapInput {
  /** All items of the day. */
  dayItems: readonly PlanItem[];
  /** Index (in `dayItems`) of the item to replace. */
  index: number;
  targets: PlanTargets;
  settings: MealPlanSettings;
  limit?: number;
}

/**
 * Dishes that can replace an item: same role in the same slot, allowed by the settings, not
 * already in that meal, with the serving count closest in kcal (and not lower in protein when
 * possible). In-tolerance candidates first, then by closeness.
 */
export function swapCandidates(input: SwapInput): SwapCandidate[] {
  const item = input.dayItems[input.index];
  if (!item) return [];
  const current = planDish(item.ref);
  const role = planItemRole(item);
  if (!current || !role) return [];
  const cur = planItemNutrients(item);
  const dayTotals = planTotals(input.dayItems);
  const inMeal = new Set(input.dayItems.filter((it) => it.slot === item.slot).map((it) => dishKey(it.ref)));
  const scored: { c: SwapCandidate; score: number }[] = [];
  for (const dish of PLAN_DISHES) {
    if (dish.key === current.key || inMeal.has(dish.key) || !dish.roles.includes(role)) continue;
    if (!dishAllowed(dish, input.settings)) continue;
    // Keep the kind of lunch: a dish out stays out, a home dish stays home.
    if (item.slot === 'lunch' && role === 'dish' && dish.eatOut !== current.eatOut) continue;
    let bestS = 1;
    let bestErr = Infinity;
    for (const s of portionsFor(dish, role, input.settings)) {
      const k = dish.per.kcal * s;
      const p = dish.per.protein_g * s;
      const err = Math.abs(k - cur.kcal) / Math.max(100, cur.kcal) + (0.5 * Math.max(0, cur.protein_g - p)) / Math.max(10, cur.protein_g);
      if (err < bestErr) {
        bestErr = err;
        bestS = s;
      }
    }
    const nutrients = planItemNutrients({ ref: dish.ref, servings: bestS });
    const dayAfter = rounded({
      ...dayTotals,
      ...Object.fromEntries(KEYS.map((k) => [k, dayTotals[k] - cur[k] + nutrients[k]])),
    } as Nutrients);
    const status = planDayStatus(dayAfter, input.targets);
    scored.push({
      c: {
        dish,
        servings: bestS,
        nutrients,
        deltaKcal: nutrients.kcal - cur.kcal,
        deltaProtein: round1(nutrients.protein_g - cur.protein_g),
        dayAfter,
        withinTolerance: status.ok,
      },
      score: bestErr + (status.ok ? 0 : 1),
    });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.c.dish.name.localeCompare(b.c.dish.name))
    .slice(0, input.limit ?? 8)
    .map((s) => s.c);
}
