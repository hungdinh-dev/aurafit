import { MIN_WEIGH_INS } from './adaptiveTdee';
import { checkinReply, usualSleep } from './checkin';

const DATE = '2026-12-29';
type Input = Parameters<typeof checkinReply>[0];
const reply = (over: Partial<Input> = {}) =>
  checkinReply({ sleepMin: null, feeling: null, weightKg: null, previous: null, date: DATE, recentWeighIns: 6, sessionToday: true, ...over });
const code = (over: Partial<Input> = {}) => reply(over).code;

describe('checkinReply: which reply (HLT-02, HLT-04)', () => {
  const yesterday = { date: '2026-12-28', weightKg: 70 };
  const jump = { weightKg: 71, previous: yesterday };

  it('short night and tired comes before everything else', () => {
    expect(code({ sleepMin: 359, feeling: 2, ...jump })).toBe('short_and_tired');
    expect(code({ sleepMin: 300, feeling: 1 })).toBe('short_and_tired');
    expect(code({ sleepMin: 359, feeling: 3, ...jump })).toBe('short_sleep');
    expect(code({ sleepMin: 359 })).toBe('short_sleep');
    expect(code({ sleepMin: 360 })).toBe('steady');
  });

  it('a weight jump is explained before the user worries about it', () => {
    expect(code({ sleepMin: 480, feeling: 2, ...jump })).toBe('weight_jump');
    expect(code({ weightKg: 70.7, previous: yesterday })).toBe('weight_jump');
    expect(code({ weightKg: 69.6, previous: { date: '2026-12-28', weightKg: 68.9 } })).toBe('weight_jump'); // 0.7 in floating point too
    expect(code({ weightKg: 70.6, previous: yesterday })).toBe('steady');
    expect(code({ weightKg: 68, previous: yesterday })).toBe('steady'); // a drop needs no explanation
  });

  it('only against a weigh-in of the last 3 days', () => {
    expect(code({ weightKg: 71, previous: { date: '2026-12-26', weightKg: 70 } })).toBe('weight_jump');
    expect(code({ weightKg: 71, previous: { date: '2026-12-25', weightKg: 70 } })).toBe('steady');
  });

  it('tired after enough sleep', () => {
    expect(code({ sleepMin: 480, feeling: 2 })).toBe('tired');
    expect(code({ feeling: 1 })).toBe('tired');
    expect(code({ feeling: 3 })).toBe('steady');
  });

  it('the first weight, also after a break of more than two weeks', () => {
    expect(code({ sleepMin: 480, weightKg: 70 })).toBe('first');
    expect(code({ weightKg: 72, previous: { date: '2026-12-14', weightKg: 70 } })).toBe('first'); // 15 days
    expect(code({ weightKg: 72, previous: { date: '2026-12-15', weightKg: 70 } })).toBe('steady');
    expect(code({ sleepMin: 400 })).toBe('steady'); // no weight, nothing to start from
  });

  it('enough sleep, else a plain thank you', () => {
    expect(code({ sleepMin: 420, feeling: 4 })).toBe('good_sleep');
    expect(code({ sleepMin: 419, feeling: 4 })).toBe('steady');
    expect(code()).toBe('steady');
  });
});

describe('checkinReply: what goes with it', () => {
  it('offers the short session when tired and a session is still to be done', () => {
    expect(reply({ sleepMin: 300, feeling: 2 }).offerShort).toBe(true);
    expect(reply({ sleepMin: 480, feeling: 1 }).offerShort).toBe(true);
    expect(reply({ sleepMin: 300, feeling: 2, sessionToday: false }).offerShort).toBe(false);
    expect(reply({ sleepMin: 300, feeling: 4 }).offerShort).toBe(false);
    expect(reply({ sleepMin: 480 }).offerShort).toBe(false);
    // Tired on a morning when the reply is about the weight.
    expect(reply({ feeling: 2, weightKg: 71, previous: { date: '2026-12-28', weightKg: 70 } })).toMatchObject({ code: 'weight_jump', offerShort: true });
  });

  it('grades the night', () => {
    expect([359, 360, 419, 420, null].map((sleepMin) => reply({ sleepMin }).sleepGrade)).toEqual(['short', 'slightly_short', 'slightly_short', 'enough', null]);
  });

  it('compares the weight with the last one before today, to 0.1 kg', () => {
    expect(reply({ weightKg: 69.6, previous: { date: '2026-12-27', weightKg: 70 } })).toMatchObject({ weightDeltaKg: -0.4, weightDaysAgo: 2 });
    expect(reply({ weightKg: 68, previous: { date: '2026-11-29', weightKg: 70 } })).toMatchObject({ code: 'first', weightDeltaKg: -2, weightDaysAgo: 30 });
    expect(reply({ weightKg: 69.98, previous: { date: '2026-12-28', weightKg: 70 } }).weightDeltaKg).toBe(0); // never "-0"
    expect(reply({ weightKg: null, previous: { date: '2026-12-28', weightKg: 70 } })).toMatchObject({ weightDeltaKg: null, weightDaysAgo: null });
    expect(reply({ weightKg: 70 })).toMatchObject({ weightDeltaKg: null, weightDaysAgo: null });
    // The weight of today itself says nothing about a change.
    expect(reply({ weightKg: 71, previous: { date: DATE, weightKg: 70 } })).toMatchObject({ weightDeltaKg: null, weightDaysAgo: null });
  });

  it('counts the weigh-ins the calorie estimate still needs', () => {
    expect([0, 1, 4, 9].map((recentWeighIns) => reply({ recentWeighIns }).weighInsMissing)).toEqual([MIN_WEIGH_INS, MIN_WEIGH_INS - 1, 0, 0]);
  });
});

describe('usualSleep (HLT-04)', () => {
  const night = (bedMin: number, wakeMin: number) => ({ bedMin, wakeMin });

  it('needs three nights', () => {
    expect(usualSleep([])).toBeNull();
    expect(usualSleep([night(1380, 420), night(1380, 420)])).toBeNull();
    expect(usualSleep([night(1380, 420), night(1380, 420), night(Number.NaN, 420)])).toBeNull();
  });

  it('the middle night, to 10 minutes', () => {
    expect(usualSleep([night(1384, 404), night(1391, 411), night(1320, 300)])).toEqual({ bedMin: 1380, wakeMin: 400 });
    expect(usualSleep([night(1380, 400), night(1390, 410), night(1400, 420), night(1410, 430)])).toEqual({ bedMin: 1400, wakeMin: 420 });
  });

  it('one late night does not move it', () => {
    expect(usualSleep([night(1380, 390), night(1380, 390), night(180, 660), night(1380, 390)])).toEqual({ bedMin: 1380, wakeMin: 390 });
  });

  it('works around midnight, whichever night comes first', () => {
    const nights = [night(1430, 420), night(10, 430), night(20, 440)];
    expect(usualSleep(nights)).toEqual({ bedMin: 10, wakeMin: 430 });
    expect(usualSleep([...nights].reverse())).toEqual({ bedMin: 10, wakeMin: 430 });
    expect(usualSleep([night(1437, 420), night(1437, 420), night(1437, 420)])).toEqual({ bedMin: 0, wakeMin: 420 }); // 23:57 → 00:00
  });
});
