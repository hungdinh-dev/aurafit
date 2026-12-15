import {
  DEFAULT_MEAL_PLAN_SETTINGS,
  PLAN_DISHES,
  dishAllowed,
  dishKey,
  generateMealPlan,
  generatePlanDay,
  leftoverNotes,
  mealSplit,
  normalizeMealPlanSettings,
  planDayStatus,
  planDish,
  planTotals,
  planWeekDates,
  swapCandidates,
  type MealPlanSettings,
  type PlanItem,
  type PlanTargets,
} from './mealPlan';

const WEEK = '2026-12-14'; // Monday
const T2100: PlanTargets = { kcal: 2100, protein_g: 150, carb_g: 210, fat_g: 70 };
const settingsWith = (s: Partial<MealPlanSettings>): MealPlanSettings => ({ ...DEFAULT_MEAL_PLAN_SETTINGS, ...s });

function days(items: readonly PlanItem[]) {
  return planWeekDates(WEEK).map((date) => items.filter((i) => i.date === date));
}

describe('settings', () => {
  it('normalizes stored settings and falls back on bad values', () => {
    expect(normalizeMealPlanSettings(null)).toEqual(DEFAULT_MEAL_PLAN_SETTINGS);
    const s = normalizeMealPlanSettings({ mains: 4, snacks: 2, style: 'vegetarian', avoid: ['fish', 'nope'], people: 99, budgetVnd: 10, reuse: 2 });
    expect(s.mains).toBe(3);
    expect(s.snacks).toBe(2);
    expect(s.style).toBe('vegetarian');
    expect(s.avoid).toEqual(['fish']);
    expect(s.people).toBe(8);
    expect(s.budgetVnd).toBe(50_000);
    expect(s.reuse).toBe(2);
  });

  it('splits kcal by meal and the shares add up to 1', () => {
    for (const mains of [2, 3] as const)
      for (const snacks of [0, 1, 2] as const) {
        const split = mealSplit({ mains, snacks });
        const total = Object.values(split).reduce((a, b) => a + (b ?? 0), 0);
        expect(total).toBeCloseTo(1, 5);
        expect(split.breakfast != null).toBe(mains === 3);
        expect(split.snack != null).toBe(snacks > 0);
      }
  });
});

describe('dish catalogue', () => {
  it('only references known foods and recipes', () => {
    for (const d of PLAN_DISHES) {
      expect(planDish(d.ref)).not.toBeNull();
      expect(d.per.kcal).toBeGreaterThan(0);
      expect(d.portions.length).toBeGreaterThan(0);
    }
  });

  it('filters by avoid list, vegetarian style, dislikes and cooking time', () => {
    const shrimpSoup = planDish({ kind: 'recipe', id: 'canh-bi-do-tom' })!;
    expect(dishAllowed(shrimpSoup, settingsWith({}))).toBe(true);
    expect(dishAllowed(shrimpSoup, settingsWith({ avoid: ['shellfish'] }))).toBe(false);
    // "Hải sản" is read conservatively: fish and shellfish.
    expect(dishAllowed(planDish({ kind: 'recipe', id: 'ca-kho-to' })!, settingsWith({ avoid: ['seafood'] }))).toBe(false);
    expect(dishAllowed(planDish({ kind: 'food', id: 'pho-bo' })!, settingsWith({ style: 'vegetarian' }))).toBe(false);
    expect(dishAllowed(planDish({ kind: 'recipe', id: 'dau-hu-sot-ca-chua' })!, settingsWith({ style: 'vegetarian' }))).toBe(true);
    expect(dishAllowed(planDish({ kind: 'recipe', id: 'rau-muong-xao-toi' })!, settingsWith({ avoidText: 'rau muong, ca kho' }))).toBe(false);
    expect(dishAllowed(planDish({ kind: 'recipe', id: 'ca-kho-to' })!, settingsWith({ maxCookMin: 30 }))).toBe(false);
    expect(dishAllowed(planDish({ kind: 'recipe', id: 'ca-kho-to' })!, settingsWith({ maxCookMin: 60 }))).toBe(true);
  });
});

describe('generateMealPlan', () => {
  it('hits kcal ±5 % and protein ≥ 95 % every day for a typical target', () => {
    const items = generateMealPlan({ weekStart: WEEK, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS, seed: 1 });
    for (const day of days(items)) {
      expect(day.length).toBeGreaterThan(0);
      const status = planDayStatus(planTotals(day), T2100);
      expect(status.kcalOk).toBe(true);
      expect(status.proteinOk).toBe(true);
    }
  });

  it.each([
    ['small deficit target', { kcal: 1500, protein_g: 110, carb_g: 150, fat_g: 50 }, { people: 3, batch: true, reuse: 2 }],
    ['vegetarian', { kcal: 1800, protein_g: 100, carb_g: 220, fat_g: 60 }, { style: 'vegetarian' }],
    ['lunch at home', { kcal: 2000, protein_g: 130, carb_g: 220, fat_g: 65 }, { eatOutLunch: false, snacks: 2 }],
  ] as const)('stays within tolerance on most days: %s', (_label, targets, s) => {
    const items = generateMealPlan({ weekStart: WEEK, targets, settings: settingsWith(s as Partial<MealPlanSettings>), seed: 7 });
    const ok = days(items).filter((day) => planDayStatus(planTotals(day), targets).ok).length;
    expect(ok).toBeGreaterThanOrEqual(6);
  });

  it('is deterministic for a seed and changes with another seed', () => {
    const a = generateMealPlan({ weekStart: WEEK, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS, seed: 42 });
    const b = generateMealPlan({ weekStart: WEEK, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS, seed: 42 });
    const c = generateMealPlan({ weekStart: WEEK, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS, seed: 43 });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('follows the meal structure: 3 mains + 1 snack, lunch out on weekdays, mâm cơm at dinner', () => {
    const items = generateMealPlan({ weekStart: WEEK, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS, seed: 3 });
    const all = days(items);
    all.forEach((day, i) => {
      expect(day.some((it) => it.slot === 'breakfast')).toBe(true);
      expect(day.filter((it) => it.slot === 'snack')).toHaveLength(1);
      const dinnerRoles = day.filter((it) => it.slot === 'dinner').map((it) => planDish(it.ref)!.roles[0]);
      expect(dinnerRoles).toEqual(['staple', 'main', 'soup', 'veg']);
      if (i < 5) {
        const lunch = day.filter((it) => it.slot === 'lunch');
        expect(lunch).toHaveLength(1);
        expect(planDish(lunch[0]!.ref)!.eatOut).toBe(true);
      }
    });
  });

  it('respects 2 mains without snacks', () => {
    const items = generateMealPlan({ weekStart: WEEK, targets: T2100, settings: settingsWith({ mains: 2, snacks: 0 }), seed: 3 });
    expect(items.some((it) => it.slot === 'breakfast' || it.slot === 'snack')).toBe(false);
  });

  it('never uses an avoided food', () => {
    const settings = settingsWith({ avoid: ['fish', 'pork', 'egg'] });
    const items = generateMealPlan({ weekStart: WEEK, targets: T2100, settings, seed: 5 });
    for (const it of items) {
      const tags = planDish(it.ref)!.tags;
      expect(tags).not.toContain('fish');
      expect(tags).not.toContain('pork');
      expect(tags).not.toContain('egg');
    }
  });

  it('varies dishes across the week', () => {
    const items = generateMealPlan({ weekStart: WEEK, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS, seed: 9 });
    const mains = items.filter((it) => it.slot === 'dinner' && planDish(it.ref)!.roles.includes('main')).map((it) => dishKey(it.ref));
    expect(new Set(mains).size).toBeGreaterThanOrEqual(5);
    const lunches = items.filter((it) => it.slot === 'lunch').map((it) => dishKey(it.ref));
    expect(new Set(lunches).size).toBeGreaterThanOrEqual(5);
  });

  it('reuses a batch-cooked main the next day and labels it', () => {
    const settings = settingsWith({ batch: true, reuse: 1, maxCookMin: 60 });
    const items = generateMealPlan({ weekStart: WEEK, targets: T2100, settings, seed: 11 });
    const notes = leftoverNotes(items);
    const leftovers = [...notes.entries()].filter(([, n]) => n === 'leftover');
    expect(leftovers.length).toBeGreaterThan(0);
    for (const [i] of leftovers) {
      const it = items[i]!;
      const recipe = planDish(it.ref)!;
      expect(recipe.keepsDays).toBeGreaterThanOrEqual(2);
    }
    // reuse 1 → never three dinners in a row with the same main.
    const mainOf = (date: string) => items.find((it) => it.date === date && it.slot === 'dinner' && planDish(it.ref)!.roles.includes('main'));
    const dates = planWeekDates(WEEK);
    for (let i = 2; i < 7; i++) {
      const [a, b, c] = [mainOf(dates[i - 2]!), mainOf(dates[i - 1]!), mainOf(dates[i]!)];
      if (a && b && c) expect(dishKey(a.ref) === dishKey(b.ref) && dishKey(b.ref) === dishKey(c.ref)).toBe(false);
    }
  });

  it('keeps locked and eaten items when a day is regenerated', () => {
    const items = generateMealPlan({ weekStart: WEEK, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS, seed: 21 });
    const thursday = '2026-12-17';
    const day = items.filter((it) => it.date === thursday);
    const lockedMain = day.find((it) => it.slot === 'dinner' && planDish(it.ref)!.roles.includes('main'))!;
    const eatenBreakfast = day.find((it) => it.slot === 'breakfast')!;
    const existing = items.map((it) =>
      it === lockedMain ? { ...it, locked: true } : it === eatenBreakfast ? { ...it, eaten: true } : it,
    );
    const next = generateMealPlan({ weekStart: WEEK, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS, existing, dates: [thursday], seed: 99 });
    const newDay = next.filter((it) => it.date === thursday);
    expect(newDay).toContainEqual({ ...lockedMain, locked: true });
    expect(newDay).toContainEqual({ ...eatenBreakfast, eaten: true });
    // Still one main at dinner (the locked one) and other days untouched.
    expect(newDay.filter((it) => it.slot === 'dinner' && planDish(it.ref)!.roles.includes('main'))).toHaveLength(1);
    expect(next.filter((it) => it.date !== thursday)).toEqual(items.filter((it) => it.date !== thursday));
    expect(planDayStatus(planTotals(newDay), T2100).kcalOk).toBe(true);
  });

  it('builds a single day around kept items', () => {
    const keep: PlanItem[] = [{ date: '2026-12-19', slot: 'dinner', ref: { kind: 'recipe', id: 'ga-kho-gung' }, servings: 1, locked: true }];
    const day = generatePlanDay({ date: '2026-12-19', weekStart: WEEK, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS, keep, seed: 4 });
    expect(day).toContainEqual(keep[0]);
    expect(day.filter((it) => it.slot === 'dinner')).toHaveLength(4);
  });

  it('keeps fat and carbs inside the ±15 % band on almost every day', () => {
    // A lean target (fat 25 % of kcal) used to give "lệch" fat on about 1 day in 4.
    const lean: PlanTargets = { kcal: 2100, protein_g: 159, carb_g: 236, fat_g: 58 };
    let total = 0;
    let off = 0;
    for (const style of ['viet', 'clean', 'protein'] as const) {
      for (const seed of [1, 2, 3, 4]) {
        for (const day of days(generateMealPlan({ weekStart: WEEK, targets: lean, settings: settingsWith({ style }), seed }))) {
          const s = planDayStatus(planTotals(day), lean);
          total++;
          if (!s.fatOk || !s.carbOk) off++;
        }
      }
    }
    expect(off / total).toBeLessThanOrEqual(0.1);
  });
});

describe('swapCandidates', () => {
  const items = generateMealPlan({ weekStart: WEEK, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS, seed: 2 });
  const day = items.filter((it) => it.date === '2026-12-18');
  const index = day.findIndex((it) => it.slot === 'dinner' && planDish(it.ref)!.roles.includes('main'));

  it('offers dishes of the same role and slot with similar kcal', () => {
    const cands = swapCandidates({ dayItems: day, index, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS });
    expect(cands.length).toBeGreaterThan(2);
    const current = dishKey(day[index]!.ref);
    for (const c of cands) {
      expect(c.dish.roles).toContain('main');
      expect(c.dish.key).not.toBe(current);
    }
    // The best candidate keeps the day in tolerance and is close in kcal.
    expect(cands[0]!.withinTolerance).toBe(true);
    expect(Math.abs(cands[0]!.deltaKcal)).toBeLessThan(150);
  });

  it('respects the settings', () => {
    const settings = settingsWith({ style: 'vegetarian' });
    const cands = swapCandidates({ dayItems: day, index, targets: T2100, settings });
    for (const c of cands) expect(c.dish.tags).not.toContain('meat');
  });

  it('returns nothing for an unknown index', () => {
    expect(swapCandidates({ dayItems: day, index: 99, targets: T2100, settings: DEFAULT_MEAL_PLAN_SETTINGS })).toEqual([]);
  });
});
