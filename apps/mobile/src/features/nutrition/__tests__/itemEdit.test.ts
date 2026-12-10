import {
  MARK_COOKING,
  MARK_EXTRA,
  MARK_USER,
  computeEdited,
  confidenceLevel,
  cookingDelta,
  editStateFromRow,
  isUserEdited,
  itemPatch,
  parseMarks,
  pickCandidate,
  renameTo,
  searchCandidates,
  withManualBase,
  type FoodCandidate,
  type ItemRowLike,
} from '../itemEdit';
import { amountFor, factorFor, type PortionUnit } from '../portion';

const unitLabel = (u: PortionUnit) =>
  ({ serving: 'phần', largeBowl: 'tô', bowl: 'bát', plate: 'đĩa', cup: 'cốc', piece: 'miếng', gram: 'g' })[u];

const comTam: ItemRowLike = {
  name: 'Cơm tấm sườn',
  portion_text: '1 đĩa (≈ 350 g)',
  quantity: 1,
  clarifications: [{ questionId: 'size', optionId: '1', itemIndex: 0, delta: { kcal: 0 }, isDefault: true }],
  confidence: 0.62,
  kcal: 590,
  protein_g: 30,
  carb_g: 72,
  fat_g: 20,
  sugar_g: 6,
  fiber_g: 2,
  sodium_mg: 900,
};

describe('editStateFromRow / computeEdited', () => {
  it('starts from the stored item unchanged', () => {
    const s = editStateFromRow(comTam);
    expect(s.factor).toBe(1);
    expect(s.unit).toBe('plate');
    expect(s.cooking).toBe('asEstimated');
    expect(s.keptMarks).toHaveLength(1);
    expect(computeEdited(s).kcal).toBe(590);
  });

  it('rescales kcal and macros with the portion (1½ đĩa)', () => {
    const s = editStateFromRow(comTam);
    const n = computeEdited({ ...s, factor: factorFor('plate', 1.5, s.ref) });
    expect(n).toMatchObject({ kcal: 885, protein_g: 45, carb_g: 108, fat_g: 30, sugar_g: 9, sodium_mg: 1350 });
  });

  it('converts through grams (200 g of a 350 g plate)', () => {
    const s = editStateFromRow(comTam);
    expect(computeEdited({ ...s, factor: factorFor('gram', 175, s.ref) }).kcal).toBe(295);
  });

  it('adds cooking fat per portion and fixed extras', () => {
    const s = editStateFromRow(comTam);
    expect(cookingDelta('deepFried', 1)).toEqual({ kcal: 90, fat_g: 10 });
    expect(cookingDelta('boiled', 2)).toEqual({});
    const n = computeEdited({ ...s, factor: 2, cooking: 'stirFried', extras: ['friedEgg'] });
    // 590×2 + 5 g×2 fat (90 kcal) + egg 90
    expect(n.kcal).toBe(1180 + 90 + 90);
    expect(n.fat_g).toBe(40 + 10 + 7);
    expect(n.protein_g).toBe(60 + 6);
  });
});

describe('itemPatch round trip', () => {
  it('stores factor, portion text and marks, and recovers the same state', () => {
    const s0 = editStateFromRow(comTam);
    const edited = { ...s0, factor: 1.5, cooking: 'deepFried' as const, extras: ['fishSauce' as const] };
    const patch = itemPatch(edited, {
      unitLabel,
      original: { portionText: comTam.portion_text, factor: 1, unit: 'plate' },
    });
    expect(patch.quantity).toBe(1.5);
    expect(patch.portion_text).toBe('1½ đĩa (≈ 525 g)');
    expect(patch.kcal).toBe(885 + 135 + 25);
    expect(patch.clarifications.map((m) => m.questionId)).toEqual(['size', MARK_COOKING, MARK_EXTRA, MARK_USER]);

    const s1 = editStateFromRow({ ...comTam, ...patch });
    expect(s1.factor).toBe(1.5);
    expect(s1.cooking).toBe('deepFried');
    expect(s1.extras).toEqual(['fishSauce']);
    expect(s1.ref).toEqual(s0.ref);
    expect(s1.base.kcal).toBeCloseTo(590);
    expect(s1.base.fat_g).toBeCloseTo(20);
    // Saving again without changes gives the same numbers (no drift).
    const again = itemPatch(s1, {
      unitLabel,
      original: { portionText: patch.portion_text, factor: 1.5, unit: 'plate' },
    });
    expect(again.kcal).toBe(patch.kcal);
    expect(again.portion_text).toBe(patch.portion_text);
    expect(isUserEdited(again.clarifications)).toBe(true);
  });

  it('keeps the original portion text when the portion is unchanged', () => {
    const s = editStateFromRow(comTam);
    const patch = itemPatch(renameTo(s, 'Cơm tấm bì chả'), {
      unitLabel,
      original: { portionText: comTam.portion_text, factor: 1, unit: 'plate' },
    });
    expect(patch.portion_text).toBe('1 đĩa (≈ 350 g)');
    expect(patch.name).toBe('Cơm tấm bì chả');
    expect(patch.kcal).toBe(590);
  });

  it('writes the amount in the chosen unit', () => {
    const s = editStateFromRow(comTam);
    const patch = itemPatch({ ...s, unit: 'gram', factor: factorFor('gram', 200, s.ref) }, { unitLabel });
    expect(patch.portion_text).toBe('200 g');
    expect(amountFor('gram', patch.quantity, s.ref)).toBeCloseTo(199.5, 0);
  });
});

describe('dish change', () => {
  const mine: FoodCandidate = {
    key: 'f1',
    name: 'Cơm tấm bì chả',
    source: 'mine',
    row: {
      name: 'Cơm tấm bì chả',
      portion_text: null,
      quantity: 1,
      clarifications: null,
      saved_food_id: 'f1',
      kcal: 620,
      protein_g: 30,
      carb_g: 80,
      fat_g: 20,
      sugar_g: 7,
    },
  };
  const recent: FoodCandidate = {
    key: 'i9',
    name: 'Cơm gà xối mỡ',
    source: 'recent',
    row: {
      ...comTam,
      name: 'Cơm gà xối mỡ',
      portion_text: '1½ đĩa (≈ 570 g)',
      quantity: 1.5,
      kcal: 840,
      clarifications: [],
    },
  };

  it('finds candidates without accents, starts-with and My foods first', () => {
    expect(searchCandidates('com', [recent, mine]).map((c) => c.key)).toEqual(['f1', 'i9']);
    expect(searchCandidates('XOI MO', [recent, mine]).map((c) => c.key)).toEqual(['i9']);
    expect(searchCandidates('  ', [recent, mine])).toEqual([]);
  });

  it('takes the picked dish numbers for one reference portion and keeps extras', () => {
    const s = { ...editStateFromRow(comTam), extras: ['pickles' as const], factor: 2 };
    const fromMine = pickCandidate(s, mine);
    expect(fromMine.name).toBe('Cơm tấm bì chả');
    expect(fromMine.savedFoodId).toBe('f1');
    expect(fromMine.factor).toBe(1);
    expect(computeEdited(fromMine).kcal).toBe(620 + 10);
    const fromRecent = pickCandidate(s, recent);
    expect(fromRecent.ref).toEqual({ unit: 'plate', count: 1, grams: 380 });
    expect(computeEdited(fromRecent).kcal).toBe(560 + 10);
  });

  it('overrides the reference numbers by hand', () => {
    const s = withManualBase(editStateFromRow(comTam), { kcal: 700, fat_g: 25, protein_g: -1 });
    expect(s.base.kcal).toBe(700);
    expect(s.base.fat_g).toBe(25);
    expect(s.base.protein_g).toBe(30);
  });
});

describe('marks and confidence', () => {
  it('ignores malformed clarification entries', () => {
    expect(parseMarks([{ questionId: 'a', optionId: 'b' }, { nope: 1 }, 'x'])).toHaveLength(1);
    expect(parseMarks(null)).toEqual([]);
  });

  it('buckets AI confidence', () => {
    expect(confidenceLevel(0.9)).toBe('high');
    expect(confidenceLevel(0.6)).toBe('mid');
    expect(confidenceLevel(0.2)).toBe('low');
    expect(confidenceLevel(null)).toBeNull();
  });
});
