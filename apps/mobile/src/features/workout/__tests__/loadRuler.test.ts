import { workout } from '@aurafit/core';

import { lastTimeSet, rulerLoads } from '../loadRuler';

describe('rulerLoads', () => {
  it('lists real dumbbells up to twice the current load (at least 60 kg)', () => {
    const spec: workout.LoadSpec = { kind: 'fixed', availableKg: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30] };
    expect(rulerLoads(spec, 18)).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30]);
  });

  it('covers the personal best on a machine stack', () => {
    const loads = rulerLoads({ kind: 'stack', stepKg: 5 }, 20, 80);
    expect(loads[0]).toBe(5);
    expect(loads[loads.length - 1]).toBe(120);
  });

  it('is empty for bodyweight', () => {
    expect(rulerLoads({ kind: 'bodyweight' }, null)).toEqual([]);
  });
});

describe('lastTimeSet', () => {
  const entries = [
    { sessionId: 'now', date: '2026-12-21', sets: [{ loadKg: 20, reps: 8 }] },
    {
      sessionId: 'prev',
      date: '2026-12-18',
      sets: [
        { loadKg: 16, reps: 12 },
        { loadKg: 18, reps: 10 },
      ],
    },
  ];

  it('takes the same set number of the newest earlier session', () => {
    expect(lastTimeSet(entries, 'now', 1)).toEqual({ loadKg: 18, reps: 10 });
  });

  it('falls back to the heaviest set when that set number did not exist', () => {
    expect(lastTimeSet(entries, 'now', 3)).toEqual({ loadKg: 18, reps: 10 });
  });

  it('returns null without history', () => {
    expect(lastTimeSet(undefined, 'now', 0)).toBeNull();
    expect(lastTimeSet([entries[0]!], 'now', 0)).toBeNull();
  });
});
