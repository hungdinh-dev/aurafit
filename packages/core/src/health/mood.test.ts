import { breathingDurationSec, breathingPhase, moodAverage, moodByDay, moodMetadata, parseMoodMetadata } from './mood';

describe('mood check-ins', () => {
  it('metadata', () => {
    expect(moodMetadata({ stress: 4, note: ' mệt ' })).toEqual({ stress: 4, note: 'mệt' });
    expect(moodMetadata({ stress: 9 })).toEqual({});
    expect(parseMoodMetadata({ stress: 2 })).toEqual({ stress: 2, note: null });
    expect(parseMoodMetadata(null)).toEqual({ stress: null, note: null });
  });

  it('daily means and average', () => {
    const days = moodByDay([
      { local_date: '2026-12-02', mood: 4, stress: 2 },
      { local_date: '2026-12-01', mood: 2, stress: null },
      { local_date: '2026-12-02', mood: 3, stress: 3 },
      { local_date: '2026-12-02', mood: 7, stress: 1 },
    ]);
    expect(days).toEqual([
      { local_date: '2026-12-01', mood: 2, stress: null, count: 1 },
      { local_date: '2026-12-02', mood: 3.5, stress: 2.5, count: 2 },
    ]);
    expect(moodAverage(days)).toEqual({ mood: 2.8, stress: 2.5, days: 2 });
    expect(moodAverage([])).toBeNull();
  });

  it('breathing phases (4 s in, 6 s out, 6 rounds)', () => {
    expect(breathingDurationSec()).toBe(60);
    expect(breathingPhase(0)).toEqual({ phase: 'inhale', round: 1, remainingSec: 4 });
    expect(breathingPhase(5)).toEqual({ phase: 'exhale', round: 1, remainingSec: 5 });
    expect(breathingPhase(10).round).toBe(2);
    expect(breathingPhase(60).phase).toBe('done');
  });
});
