import { METHOD_GROUPS, methodCounts } from '../methodology';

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
});
