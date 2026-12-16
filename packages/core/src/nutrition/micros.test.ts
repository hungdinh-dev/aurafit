import { CORE_MINERALS, CORE_VITAMINS, MICRO_DEFS, factDecimals, factsCount, microDecimals, microLines, nutritionFacts } from './micros';

describe('microLines', () => {
  const duckEgg = [
    { key: 'iron_mg', amount: 3.2 },
    { key: 'calcium_mg', amount: 71 },
    { key: 'vit_a_ug', amount: 232.41 },
    { key: 'leucine_mg', amount: 1097 },
    { key: 'unknown_key', amount: 5 },
  ];

  it('groups in display order and scales by servings', () => {
    const out = microLines(duckEgg, 0.7);
    expect(out.map((g) => g.group)).toEqual(['minerals', 'vitamins', 'aminoAcids']);
    expect(out[0]!.lines.map((l) => l.key)).toEqual(['calcium_mg', 'iron_mg']);
    expect(out[0]!.lines[1]!.amount).toBeCloseTo(2.24);
  });

  it('gives % of the Daily Value only where one exists', () => {
    const [minerals, vitamins, amino] = microLines(duckEgg, 1);
    expect(minerals!.lines.find((l) => l.key === 'iron_mg')!.dvPct).toBe(18);
    expect(vitamins!.lines[0]!.dvPct).toBe(26);
    expect(amino!.lines[0]!.dvPct).toBeNull();
  });

  it('drops unknown keys, bad amounts and everything for a bad portion', () => {
    expect(microLines([{ key: 'iron_mg', amount: Number.NaN }, { key: 'x', amount: 1 }], 1)).toEqual([]);
    expect(microLines(duckEgg, Number.NaN)[0]!.lines[0]!.amount).toBe(0);
  });

  it('has unique keys whose suffix matches the unit', () => {
    const keys = MICRO_DEFS.map((d) => d.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const d of MICRO_DEFS) expect(d.key.endsWith({ mg: '_mg', μg: '_ug', g: '_g' }[d.unit])).toBe(true);
  });
});

test('microDecimals', () => {
  expect([0, 0.06, 3.2, 258].map(microDecimals)).toEqual([0, 2, 1, 0]);
});

describe('nutritionFacts', () => {
  // One boiled egg (50 g): label from the food, micros per serving from the library.
  const egg = {
    nutrients: { kcal: 78, protein_g: 6.3, carb_g: 0.6, fat_g: 5.3, sugar_g: 0.6, fiber_g: 0, sodium_mg: 62 },
    extras: { sat_fat_g: 1.6, cholesterol_mg: 186, caffeine_mg: null, alcohol_g: null },
    water_g: 37.3,
    micros: [
      { key: 'calcium_mg', amount: 27.5 },
      { key: 'iron_mg', amount: 1.35 },
      { key: 'vit_a_ug', amount: 83 },
      { key: 'mufa_g', amount: 2 },
      { key: 'choline_mg', amount: 147 },
      { key: 'leucine_mg', amount: 540 },
      { key: 'lutein_zeaxanthin_ug', amount: 250 },
    ],
    servings: 2,
  };

  it('always lists the label, the core minerals and the core vitamins in a fixed order', () => {
    const groups = nutritionFacts({ nutrients: { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0, sugar_g: 0, fiber_g: 0, sodium_mg: 0 } });
    expect(groups.map((g) => g.section)).toEqual(['macros', 'minerals', 'vitamins']);
    expect(groups[0]!.lines.map((l) => l.key)).toEqual([
      'kcal', 'carb_g', 'sugar_g', 'fiber_g', 'protein_g', 'fat_g', 'sat_fat_g', 'trans_g', 'mufa_g', 'pufa_g', 'cholesterol_mg', 'water_g',
    ]);
    expect(groups[1]!.lines.map((l) => l.key)).toEqual(['sodium_mg', ...CORE_MINERALS]);
    expect(groups[2]!.lines.map((l) => l.key)).toEqual([...CORE_VITAMINS]);
    expect(groups[2]!.lines.every((l) => l.amount === null && l.dvPct === null)).toBe(true);
  });

  it('scales micros by servings, keeps label amounts and adds what else the source has', () => {
    const groups = nutritionFacts(egg);
    const line = (key: string) => groups.flatMap((g) => g.lines).find((l) => l.key === key)!;
    expect(line('iron_mg').amount).toBeCloseTo(2.7);
    expect(line('iron_mg').dvPct).toBe(15);
    expect(line('mufa_g')).toMatchObject({ amount: 4, level: 1 });
    expect(line('cholesterol_mg')).toMatchObject({ amount: 186, dvPct: 62 });
    expect(line('sodium_mg')).toMatchObject({ amount: 62, dvPct: 3 });
    expect(line('water_g').amount).toBe(37.3);
    expect(groups.map((g) => g.section)).toEqual(['macros', 'minerals', 'vitamins', 'other', 'carotenoids', 'aminoAcids']);
    expect(groups.find((g) => g.section === 'other')!.lines.map((l) => l.key)).toEqual(['choline_mg']);
  });

  it('shows "no number" for missing label nutrients instead of 0', () => {
    const groups = nutritionFacts({ ...egg, missing: ['sugar_g', 'sodium_mg'], extras: null, water_g: null });
    const line = (key: string) => groups.flatMap((g) => g.lines).find((l) => l.key === key)!;
    expect(line('sugar_g').amount).toBeNull();
    expect(line('sodium_mg')).toMatchObject({ amount: null, dvPct: null });
    expect(line('sat_fat_g').amount).toBeNull();
    expect(line('fiber_g').amount).toBe(0);
  });

  it('counts known lines', () => {
    const c = factsCount(nutritionFacts(egg));
    expect(c.total).toBe(12 + 10 + 12 + 3);
    expect(c.known).toBe(10 + 3 + 1 + 3);
  });
});

test('factDecimals', () => {
  expect(factDecimals('kcal', 77.6)).toBe(0);
  expect([0, 0.48, 12.36].map((a) => factDecimals('g', a))).toEqual([0, 2, 1]);
  expect(factDecimals('mg', 0.06)).toBe(2);
});
