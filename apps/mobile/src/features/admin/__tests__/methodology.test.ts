import { coach } from '@aurafit/core';

import { METHOD_GROUPS, gridColumns, methodCounts, splitColumns } from '../methodology';

// Node APIs typed locally: the app's tsconfig deliberately leaves out @types/node.
const fs = jest.requireActual<{ existsSync(file: string): boolean }>('fs');
const path = jest.requireActual<{ resolve(...parts: string[]): string }>('path');
declare const __dirname: string;

/** Repo root, six levels up from apps/mobile/src/features/admin/__tests__. */
const ROOT = path.resolve(__dirname, '../../../../../..');

const items = METHOD_GROUPS.flatMap((g) => g.items);

describe('admin methodology page content', () => {
  it('has unique ids and texts in both languages', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    for (const i of items) {
      for (const text of [i.title, i.summary, i.usedIn, ...(i.details ?? [])]) {
        expect(text.vi.trim()).not.toBe('');
        expect(text.en.trim()).not.toBe('');
      }
    }
  });

  it('points at files that exist, so the page follows the code when it moves', () => {
    const missing = items.flatMap((i) => i.code).filter((file) => !fs.existsSync(path.resolve(ROOT, file)));
    expect(missing).toEqual([]);
  });

  it('only marks an item as sourced when it names a source', () => {
    const unsourced = items.filter((i) => i.status === 'sourced' && i.sources.length === 0).map((i) => i.id);
    expect(unsourced).toEqual([]);
  });

  it('counts statuses', () => {
    const c = methodCounts();
    expect(c.sourced + c.rule + c.missing).toBe(c.total);
    expect(c.total).toBe(items.length);
  });

  it('formulas show the constants the app uses (no undefined / NaN)', () => {
    const text = JSON.stringify(METHOD_GROUPS);
    expect(text).not.toMatch(/undefined|NaN/);
  });

  it('says what an excellent day needs besides the points', () => {
    // The sentence is written by hand: change it together with the rule in core.
    expect(coach.EXCELLENT_NEEDS).toEqual(['sleep', 'water']);
    const score = items.find((i) => i.id === 'score')!;
    expect(score.details!.some((d) => /ngày xuất sắc.*giấc ngủ và nước/.test(d.vi) && /excellent day.*sleep and water/.test(d.en))).toBe(true);
  });
});

describe('admin methodology page layout', () => {
  it('uses 3 columns on a wide admin, 2 on a small laptop, 1 on a phone', () => {
    expect(gridColumns(1128)).toBe(3);
    expect(gridColumns(968)).toBe(2);
    expect(gridColumns(343)).toBe(1);
    expect(gridColumns(0)).toBe(1);
  });

  it('puts every card in exactly one column, keeping their order inside a column', () => {
    for (const cols of [1, 2, 3]) {
      const columns = splitColumns(items, cols, 'vi');
      expect(columns).toHaveLength(cols);
      const placed = columns.flat().map((i) => i.id);
      expect([...placed].sort()).toEqual(items.map((i) => i.id).sort());
      for (const col of columns) {
        const order = col.map((i) => items.indexOf(i));
        expect(order).toEqual([...order].sort((a, b) => a - b));
      }
    }
  });

  it('gives every group a tab label in both languages', () => {
    for (const g of METHOD_GROUPS) {
      expect(g.short.vi.trim()).not.toBe('');
      expect(g.short.en.trim()).not.toBe('');
    }
  });
});
