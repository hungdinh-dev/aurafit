import { usualStartOf, type PastWorkout } from '../calendar/timeBlocks';

const TZ = 'Asia/Ho_Chi_Minh';

const past = (id: string, startedAt: string): PastWorkout => ({
  id,
  localDate: startedAt.slice(0, 10),
  startedAt,
  endedAt: null,
  plannedName: null,
  exerciseSlugs: [],
  sets: 0,
});

describe('usual training time (WRK-37)', () => {
  it('reads the usual start in the local time zone', () => {
    expect(usualStartOf([], TZ)).toBeNull();
    expect(usualStartOf([past('a', '2026-12-21T11:00:00Z')], TZ)).toBe(1080);
  });
});
