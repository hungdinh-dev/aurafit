import { groceryList, groceryShareText } from './grocery';
import type { PlanItem } from './mealPlan';

const item = (p: Partial<PlanItem> & Pick<PlanItem, 'ref'>): PlanItem => ({ date: '2026-12-14', slot: 'dinner', servings: 1, ...p });

describe('groceryList', () => {
  it('sums recipe ingredients per ingredient across the week', () => {
    const list = groceryList(
      [
        item({ ref: { kind: 'recipe', id: 'ga-ap-chao-sa' }, slot: 'lunch' }),
        item({ ref: { kind: 'recipe', id: 'bun-tron-ga' }, slot: 'lunch', date: '2026-12-15' }),
      ],
      { people: 1 },
    );
    const chicken = list.lines.find((l) => l.key === 'ing:uc-ga')!;
    // ½ of 300 g + ½ of 250 g.
    expect(chicken.grams).toBe(275);
    expect(chicken.uses).toHaveLength(2);
    expect(chicken.aisle).toBe('meat');
    expect(chicken.costVnd).toBeGreaterThan(0);
  });

  it('cooks the shared dinner for the household', () => {
    const one = groceryList([item({ ref: { kind: 'recipe', id: 'canh-chua-ca-loc' } })], { people: 1 });
    const three = groceryList([item({ ref: { kind: 'recipe', id: 'canh-chua-ca-loc' } })], { people: 3 });
    const fish = (l: typeof one) => l.lines.find((x) => x.key === 'ing:ca-loc')!.grams;
    expect(fish(one)).toBe(100);
    expect(fish(three)).toBe(300);
    // Lunch is not shared.
    const lunch = groceryList([item({ ref: { kind: 'recipe', id: 'canh-chua-ca-loc' }, slot: 'lunch' })], { people: 3 });
    expect(fish(lunch)).toBe(100);
  });

  it('turns rice and eggs into raw ingredients, keeps packaged foods, skips eating out', () => {
    const list = groceryList(
      [
        item({ ref: { kind: 'food', id: 'com-trang' }, servings: 2 }),
        item({ ref: { kind: 'food', id: 'trung-luoc' }, slot: 'snack', servings: 2 }),
        item({ ref: { kind: 'food', id: 'sua-chua-hy-lap' }, slot: 'snack' }),
        item({ ref: { kind: 'food', id: 'pho-bo' }, slot: 'breakfast' }),
      ],
      { people: 1 },
    );
    const rice = list.lines.find((l) => l.key === 'ing:gao-trang')!;
    expect(rice.grams).toBe(107); // 2 bowls ≈ 2 × 53 g raw rice
    expect(list.lines.find((l) => l.key === 'ing:trung-ga')!.market).toEqual({ qty: 2, unit: 'fruit' });
    const yogurt = list.lines.find((l) => l.key === 'food:sua-chua-hy-lap')!;
    expect(yogurt.servings).toBe(1);
    expect(yogurt.aisle).toBe('dairy');
    expect(list.eatOutCount).toBe(1);
    expect(list.lines.some((l) => l.name.includes('Phở'))).toBe(false);
  });

  it('orders lines by aisle and totals the known costs', () => {
    const list = groceryList([item({ ref: { kind: 'recipe', id: 'canh-chua-ca-loc' } })], { people: 2 });
    const aisles = list.lines.map((l) => l.aisle);
    expect(aisles.indexOf('produce')).toBeLessThan(aisles.indexOf('meat'));
    expect(list.totalCostVnd).toBe(list.lines.reduce((s, l) => s + (l.costVnd ?? 0), 0));
  });

  it('formats a share text', () => {
    expect(groceryShareText('Đi chợ', [{ name: 'Rau muống', amount: '1 bó' }])).toBe('Đi chợ\n- Rau muống: 1 bó');
  });
});
