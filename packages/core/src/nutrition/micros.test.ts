import { MICRO_DEFS, microDecimals, microLines } from './micros';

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
