import { sequence, signedPct } from '../reportFormat';
import { scheduledWeek } from '../weekPlan';

type Program = NonNullable<Parameters<typeof scheduledWeek>[0]>;

const session = (id: string, weekNo: number, dayOfWeek: number | null) =>
  ({ id, name: id, weekNo, dayOfWeek, exercises: [] }) as unknown as Program['sessions'][number];

const program = (over: Partial<Program>): Program => ({
  startedOn: '2026-11-02', // Monday
  totalWeeks: 2,
  scheduleMode: 'weekday',
  sessions: [session('w1-mon', 1, 1), session('w1-fri', 1, 5), session('w2-mon', 2, 1)],
  ...over,
});

const ids = (week: string, p: Program | null) => scheduledWeek(p, week)?.map((d) => [d.id, d.date]) ?? null;

describe('scheduledWeek', () => {
  it('puts the sessions of the program week on their dates', () => {
    expect(ids('2026-11-02', program({}))).toEqual([
      ['w1-mon', '2026-11-02'],
      ['w1-fri', '2026-11-06'],
    ]);
    expect(ids('2026-11-09', program({}))).toEqual([['w2-mon', '2026-11-09']]);
  });

  it('skips the days before a program that started mid-week, and is null before it', () => {
    const p = program({ startedOn: '2026-11-04' });
    expect(ids('2026-11-02', p)?.map((d) => d[0])).not.toContain('w1-mon');
    expect(ids('2026-10-26', p)).toBeNull();
    expect(ids('2026-11-02', null)).toBeNull();
  });

  it('gives a rotation plan without dates', () => {
    const p = program({ scheduleMode: 'rotation', sessions: [session('a', 1, null), session('b', 1, null), session('c', 2, null)] });
    expect(ids('2026-11-02', p)).toEqual([
      ['a', null],
      ['b', null],
    ]);
  });
});

describe('report texts', () => {
  const num = (v: number) => String(v);
  it('signs a percentage', () => {
    expect([16.9, -7.5, 0.2].map((v) => signedPct(v, num))).toEqual(['+17 %', '−8 %', '±0 %']);
  });
  it('shortens long series', () => {
    expect(sequence(['40', '60', '55'])).toBe('40 → 60 → 55');
    expect(sequence(['1', '2', '3', '4', '5'])).toBe('1 → … → 4 → 5');
  });
});
