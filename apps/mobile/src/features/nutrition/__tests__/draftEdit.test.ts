import { nutrition } from '@aurafit/core';

import {
  computeDraft,
  defaultAnswers,
  draftItemRow,
  removeDraftItem,
  replaceDraftItem,
  type DraftQuestion,
  type MealDraft,
} from '../analysis';
import { useMealDraft } from '../draft';
import { editStateFromRow, itemPatch } from '../itemEdit';
import type { PortionUnit } from '../portion';

const n = (kcal: number, fat_g = 0) => ({ ...nutrition.zeroNutrients(), kcal, fat_g });

const question = (id: string, itemIndex: number | null, kcalBig: number): DraftQuestion => ({
  id,
  question: id,
  itemIndex,
  options: [
    { id: '0', delta: {} },
    { id: '1', delta: { kcal: kcalBig } },
  ],
  defaultOptionId: '0',
  labels: [
    { id: '0', label: 'S', kcalDelta: 0 },
    { id: '1', label: 'L', kcalDelta: kcalBig },
  ],
});

const draft: MealDraft = {
  source: 'photo',
  slot: 'lunch',
  items: [
    { name: 'Cơm tấm sườn', portionText: '1 đĩa (≈ 350 g)', nutrients: n(590, 20), confidence: 0.6, grams: 350 },
    { name: 'Canh chua', portionText: '1 bát', nutrients: n(120), confidence: 0.8, grams: 250 },
    { name: 'Trà đá', portionText: '1 cốc', nutrients: n(0), confidence: 0.9 },
  ],
  // `size` has no item → the item with most kcal (the rice).
  questions: [question('size', null, 150), question('soup', 1, 40), question('tea', 2, 60)],
  aiRequestId: 'req-1',
  photoPath: 'u/p.jpg',
  confidence: 0.7,
  lowConfidence: false,
  isFood: true,
  notes: null,
};

const unitLabel = (u: PortionUnit) =>
  ({ serving: 'phần', largeBowl: 'tô', bowl: 'bát', plate: 'đĩa', cup: 'cốc', piece: 'miếng', gram: 'g' })[u];

describe('draftItemRow', () => {
  it('gives the item with the answers applied and their records', () => {
    const answers = { ...defaultAnswers(draft.questions), size: '1' };
    const row = draftItemRow(draft, answers, 0)!;
    expect(row.kcal).toBe(740);
    expect(row.quantity).toBe(1);
    expect(row.grams).toBe(350);
    expect(row.clarifications.map((c) => c.questionId)).toEqual(['size']);
    expect(draftItemRow(draft, answers, 9)).toBeNull();
  });
});

describe('replaceDraftItem', () => {
  it('stores the edited item and drops only its questions (null item pinned to the main item)', () => {
    const answers = { size: '1', soup: '1', tea: '0' };
    const row = draftItemRow(draft, answers, 0)!;
    const state = editStateFromRow(row, { aiGrams: row.grams });
    const patch = itemPatch({ ...state, factor: 1.5, cooking: 'deepFried' }, { unitLabel });
    const next = replaceDraftItem(draft, answers, 0, {
      name: patch.name,
      portionText: patch.portion_text,
      nutrients: nutrition.toNutrients(patch),
      confidence: 0.6,
      quantity: patch.quantity,
      edits: patch.clarifications,
    });
    expect(next.draft.questions.map((q) => q.id)).toEqual(['soup', 'tea']);
    expect(next.answers).toEqual({ soup: '1', tea: '0' });
    const computed = computeDraft(next.draft, next.answers);
    // 740 × 1.5 + 10 g fat × 1.5 × 9 kcal
    expect(computed.items[0]!.final.kcal).toBe(Math.round(740 * 1.5 + 135));
    expect(computed.items[0]!.quantity).toBe(1.5);
    expect(computed.items[0]!.portionText).toBe('1½ đĩa (≈ 525 g)');
    // The AI answer record is kept next to the edit marks.
    expect(computed.items[0]!.clarifications.map((c) => c.questionId)).toEqual(['size', 'edit.cooking', 'edit.user']);
    // Other items still use their answers.
    expect(computed.items[1]!.final.kcal).toBe(160);
  });

  it('re-opening an edited item restores the editor state', () => {
    const row = draftItemRow(draft, defaultAnswers(draft.questions), 0)!;
    const state = editStateFromRow(row, { aiGrams: row.grams });
    const patch = itemPatch({ ...state, factor: 2, extras: ['fishSauce'] }, { unitLabel });
    const next = replaceDraftItem(draft, defaultAnswers(draft.questions), 0, {
      name: patch.name,
      portionText: patch.portion_text,
      nutrients: nutrition.toNutrients(patch),
      confidence: 0.6,
      quantity: patch.quantity,
      edits: patch.clarifications,
    });
    const again = editStateFromRow(draftItemRow(next.draft, next.answers, 0)!);
    expect(again.factor).toBe(2);
    expect(again.extras).toEqual(['fishSauce']);
    expect(again.base.kcal).toBeCloseTo(590, 0);
    expect(again.ref.unit).toBe('plate');
  });
});

describe('removeDraftItem', () => {
  it('removes the item, its questions and answers, and re-points later questions', () => {
    const answers = { size: '0', soup: '1', tea: '1' };
    const next = removeDraftItem(draft, answers, 1);
    expect(next.draft.items.map((i) => i.name)).toEqual(['Cơm tấm sườn', 'Trà đá']);
    expect(next.draft.questions.map((q) => [q.id, q.itemIndex])).toEqual([
      ['size', 0],
      ['tea', 1],
    ]);
    expect(next.answers).toEqual({ size: '0', tea: '1' });
    expect(computeDraft(next.draft, next.answers).items[1]!.final.kcal).toBe(60);
  });
});

describe('useMealDraft', () => {
  afterEach(() => useMealDraft.getState().clear());

  it('keeps answers with the draft and updates items in place', () => {
    const store = useMealDraft.getState();
    store.setDraft(draft);
    expect(useMealDraft.getState().answers).toEqual({ size: '0', soup: '0', tea: '0' });
    useMealDraft.getState().setAnswer('soup', '1');
    useMealDraft.getState().removeItem(2);
    const s = useMealDraft.getState();
    expect(s.draft!.items).toHaveLength(2);
    expect(s.answers).toEqual({ size: '0', soup: '1' });
    s.updateItem(0, { ...draft.items[0]!, name: 'Cơm tấm bì' });
    expect(useMealDraft.getState().draft!.items[0]!.name).toBe('Cơm tấm bì');
    expect(useMealDraft.getState().draft!.questions.map((q) => q.id)).toEqual(['soup']);
  });
});
