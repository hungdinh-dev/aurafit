import { coach, time } from '@aurafit/core';

import { MEAL_SLOTS, slotForTime } from '../analysis';
import { SLOT_USUAL_MIN, defaultLogSlot, mealTimeFields, pastEatenAt, resolveLogDate, withLogDate } from '../logDate';

const TODAY = '2026-12-12';
const VN = 'Asia/Ho_Chi_Minh';

describe('resolveLogDate', () => {
  it('keeps a valid past day', () => {
    expect(resolveLogDate('2026-12-10', TODAY)).toBe('2026-12-10');
    expect(resolveLogDate('2026-12-11', TODAY, '2026-11-01')).toBe('2026-12-11');
    // The account's first day itself can be logged.
    expect(resolveLogDate('2026-11-01', TODAY, '2026-11-01')).toBe('2026-11-01');
  });

  it('takes every day that can still count for the streak (COA-02), and older ones', () => {
    for (let back = 1; back <= coach.BACKFILL_DAYS + 1; back++) {
      const day = time.addDays(TODAY, -back);
      expect(resolveLogDate(day, TODAY, '2026-11-01')).toBe(day);
      expect(mealTimeFields(day, 'lunch', new Date('2026-12-12T13:15:00Z'), VN).local_date).toBe(day);
    }
  });

  it('treats today, the future and junk as today (null)', () => {
    expect(resolveLogDate(undefined, TODAY)).toBeNull();
    expect(resolveLogDate('', TODAY)).toBeNull();
    expect(resolveLogDate(TODAY, TODAY)).toBeNull();
    expect(resolveLogDate('2026-12-13', TODAY)).toBeNull();
    expect(resolveLogDate('2027-01-01', TODAY)).toBeNull();
    expect(resolveLogDate('2026-02-30', TODAY)).toBeNull();
    expect(resolveLogDate('10/12/2026', TODAY)).toBeNull();
    expect(resolveLogDate('2026-12-1', TODAY)).toBeNull();
    expect(resolveLogDate(20261210, TODAY)).toBeNull();
    expect(resolveLogDate(null, TODAY)).toBeNull();
  });

  it('refuses a day before the account started, once that is known', () => {
    expect(resolveLogDate('2026-10-31', TODAY, '2026-11-01')).toBeNull();
    // Unknown account start (profile still loading): only today / future are refused.
    expect(resolveLogDate('2026-10-31', TODAY, null)).toBe('2026-10-31');
  });

  it('reads the first value of a repeated route param', () => {
    expect(resolveLogDate(['2026-12-09', '2026-12-08'], TODAY)).toBe('2026-12-09');
    expect(resolveLogDate([], TODAY)).toBeNull();
  });
});

describe('defaultLogSlot', () => {
  it('uses the route slot when given', () => {
    expect(defaultLogSlot('dinner', '2026-12-10', 8 * 60)).toBe('dinner');
    expect(defaultLogSlot('lunch', null, 20 * 60)).toBe('lunch');
    expect(defaultLogSlot('nonsense', null, 8 * 60)).toBe('snack');
  });

  it('today picks the slot of the clock, a past day the first slot', () => {
    expect(defaultLogSlot(undefined, null, 19 * 60)).toBe('dinner');
    expect(defaultLogSlot(null, null, 8 * 60)).toBe('breakfast');
    expect(defaultLogSlot(undefined, '2026-12-10', 19 * 60)).toBe(MEAL_SLOTS[0]);
  });
});

describe('past-day eaten_at', () => {
  it('every slot time sits inside its own slot window', () => {
    for (const slot of MEAL_SLOTS) expect(slotForTime(SLOT_USUAL_MIN[slot])).toBe(slot);
  });

  it('is the chosen day at the slot time in the user zone', () => {
    // UTC+7: 07:00 local = 00:00Z, 19:00 local = 12:00Z.
    expect(pastEatenAt('2026-12-10', 'breakfast', VN)).toBe('2026-12-10T00:00:00.000Z');
    expect(pastEatenAt('2026-12-10', 'lunch', VN)).toBe('2026-12-10T05:00:00.000Z');
    expect(pastEatenAt('2026-12-10', 'dinner', VN)).toBe('2026-12-10T12:00:00.000Z');
    expect(pastEatenAt('2026-12-10', 'snack', VN)).toBe('2026-12-10T08:30:00.000Z');
    expect(pastEatenAt('2026-12-10', 'dinner', 'UTC')).toBe('2026-12-10T19:00:00.000Z');
  });
});

describe('mealTimeFields', () => {
  // 2026-12-12 20:15 in Vietnam.
  const now = new Date('2026-12-12T13:15:00Z');

  it('today (no date) keeps the old behaviour: today, eaten now', () => {
    expect(mealTimeFields(undefined, 'dinner', now, VN)).toEqual({
      local_date: '2026-12-12',
      eaten_at: '2026-12-12T13:15:00.000Z',
    });
    expect(mealTimeFields(null, 'breakfast', now, VN)).toEqual({
      local_date: '2026-12-12',
      eaten_at: '2026-12-12T13:15:00.000Z',
    });
  });

  it('a past day gets that day and the slot time, never now', () => {
    expect(mealTimeFields('2026-12-10', 'lunch', now, VN)).toEqual({
      local_date: '2026-12-10',
      eaten_at: '2026-12-10T05:00:00.000Z',
    });
  });

  it('a date that is not a past day when the save runs falls back to today', () => {
    expect(mealTimeFields('2026-12-12', 'lunch', now, VN).local_date).toBe('2026-12-12');
    expect(mealTimeFields('2026-12-12', 'lunch', now, VN).eaten_at).toBe(now.toISOString());
    expect(mealTimeFields('2026-12-20', 'lunch', now, VN).local_date).toBe('2026-12-12');
    expect(mealTimeFields('garbage', 'lunch', now, VN).local_date).toBe('2026-12-12');
  });
});

describe('withLogDate', () => {
  it('adds the date next to the other params only for a past day', () => {
    expect(withLogDate({ slot: 'lunch' }, '2026-12-10')).toEqual({ slot: 'lunch', date: '2026-12-10' });
    expect(withLogDate({ slot: 'lunch' }, null)).toEqual({ slot: 'lunch' });
    expect(withLogDate({}, null)).toEqual({});
  });
});
