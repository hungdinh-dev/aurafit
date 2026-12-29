import { isNight, nightsOf, previousWeighIn, sleepDefault, sleepMinutes, weightDefault } from '../defaults';

const TODAY = '2027-01-04';
const NIGHT = { bedMin: 23 * 60 + 20, wakeMin: 6 * 60 + 30 };
/** Late enough for the usual wake time to be over. */
const MORNING = 7 * 60;

describe('weightDefault', () => {
  const weighIns = [
    { date: '2026-12-10', weightKg: 70 },
    { date: '2027-01-02', weightKg: 68.94 },
  ];

  it('starts from the last weigh-in before today and says how old it is', () => {
    expect(weightDefault(weighIns, TODAY, null)).toEqual({ kg: 68.9, note: 'daysAgo', daysAgo: 2 });
    expect(weightDefault([...weighIns, { date: '2027-01-03', weightKg: 68.7 }], TODAY, null)).toMatchObject({ kg: 68.7, note: 'yesterday' });
    expect(weightDefault([...weighIns, { date: TODAY, weightKg: 60 }], TODAY, null)).toMatchObject({ kg: 68.9 });
  });

  it('takes an older one, or the survey, when there is nothing newer', () => {
    expect(weightDefault(weighIns.slice(0, 1), TODAY, null)).toEqual({ kg: 70, note: 'last', daysAgo: 25 });
    expect(weightDefault(weighIns.slice(0, 1), TODAY, '2026-12-10')).toMatchObject({ kg: 70, note: 'survey' });
  });

  it('two weeks are recent, a day more is not', () => {
    expect(weightDefault([{ date: '2026-12-21', weightKg: 70 }], TODAY, null).note).toBe('daysAgo');
    expect(weightDefault([{ date: '2026-12-20', weightKg: 70 }], TODAY, null).note).toBe('last');
  });

  it('without any weight it is a guess', () => {
    expect(weightDefault([], TODAY, null)).toEqual({ kg: 60, note: 'suggested', daysAgo: 0 });
  });
});

describe('previousWeighIn', () => {
  it('is the last one before today, but never the weight of the survey', () => {
    const survey = { date: '2027-01-01', weightKg: 70 };
    const scale = { date: '2027-01-03', weightKg: 69.8 };
    expect(previousWeighIn([scale, survey], TODAY, '2027-01-01')).toEqual(scale);
    expect(previousWeighIn([survey], TODAY, '2027-01-01')).toBeNull();
    expect(previousWeighIn([{ date: TODAY, weightKg: 69 }], TODAY, null)).toBeNull();
  });
});

describe('sleepDefault', () => {
  it('is the usual night after three of them', () => {
    expect(sleepDefault([NIGHT, NIGHT, NIGHT], MORNING)).toEqual({ times: NIGHT, note: 'usual' });
    expect(sleepDefault([NIGHT, NIGHT], MORNING)).toEqual({ times: { bedMin: 23 * 60, wakeMin: 6 * 60 + 30 }, note: 'suggested' });
  });

  it('never proposes a wake time that is still to come', () => {
    expect(sleepDefault([NIGHT, NIGHT, NIGHT], 5 * 60 + 47)).toEqual({ times: { ...NIGHT, wakeMin: 5 * 60 + 40 }, note: 'suggested' });
  });

  it('keeps the usual night when somebody opens it before going to bed', () => {
    // 23:30, wake time 6:30: "now" would be a night of ten minutes, and 6:30 is long over.
    expect(sleepDefault([NIGHT, NIGHT, NIGHT], 23 * 60 + 30).times).toEqual(NIGHT);
    // 0:10: up "now" would be 50 minutes of sleep.
    expect(sleepDefault([NIGHT, NIGHT, NIGHT], 10).times).toEqual(NIGHT);
  });
});

describe('nights', () => {
  it('come from the days before today with a known bedtime', () => {
    const facts = [
      { date: '2027-01-02', sleepMin: 430, bedMin: 23 * 60 + 20 },
      { date: '2027-01-03', sleepMin: 400, bedMin: null },
      { date: TODAY, sleepMin: 300, bedMin: 0 },
    ];
    expect(nightsOf(facts, TODAY)).toEqual([NIGHT]);
  });

  it('are between one and sixteen hours long', () => {
    expect(isNight({ bedMin: 23 * 60, wakeMin: 0 })).toBe(true);
    expect(isNight({ bedMin: 23 * 60 + 10, wakeMin: 0 })).toBe(false);
    expect(isNight({ bedMin: 20 * 60, wakeMin: 12 * 60 })).toBe(true);
    expect(isNight({ bedMin: 19 * 60 + 50, wakeMin: 12 * 60 })).toBe(false);
  });

  it('last as long as a device measured', () => {
    expect(sleepMinutes(NIGHT)).toBe(430);
    expect(sleepMinutes({ ...NIGHT, asleepMin: 401 })).toBe(401);
  });
});
