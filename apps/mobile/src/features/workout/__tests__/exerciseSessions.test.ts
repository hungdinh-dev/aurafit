import { exerciseSessions } from '../exerciseSessions';

const TZ = 'Asia/Ho_Chi_Minh';
const set = (sessionId: string | undefined, completedAt: string, loadKg: number, reps: number, setNo = 1, exerciseSlug = 'lat_pulldown') => ({
  sessionId,
  completedAt,
  loadKg,
  reps,
  setNo,
  exerciseSlug,
});

describe('exerciseSessions', () => {
  it('groups by workout, newest first, sets in order', () => {
    const out = exerciseSessions(
      [
        set('b', '2026-12-26T12:25:00Z', 55, 8, 3),
        set('b', '2026-12-26T12:13:00Z', 55, 15, 1),
        set('a', '2026-12-21T11:00:00Z', 50, 10, 1),
        set('b', '2026-12-26T12:18:00Z', 60, 7, 2),
        set('b', '2026-12-26T12:18:00Z', 40, 7, 2, 'machine_row'),
      ],
      'lat_pulldown',
      TZ
    );
    expect(out.map((s) => [s.sessionId, s.date, s.sets.map((x) => x.reps)])).toEqual([
      ['b', '2026-12-26', [15, 7, 8]],
      ['a', '2026-12-21', [10]],
    ]);
    expect(out[0]!.tonnageKg).toBe(55 * 15 + 60 * 7 + 55 * 8);
  });

  it('keeps a workout past midnight on the day it started', () => {
    const out = exerciseSessions([set('n', '2026-12-26T16:50:00Z', 50, 8), set('n', '2026-12-26T17:20:00Z', 50, 8, 2)], 'lat_pulldown', TZ);
    expect(out).toHaveLength(1);
    expect(out[0]!.date).toBe('2026-12-26');
  });
});
