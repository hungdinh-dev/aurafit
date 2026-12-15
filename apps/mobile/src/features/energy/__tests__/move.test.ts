import type { health } from '@aurafit/core';

import { isTrainingDay, moveKcalBySource, parseWalkSetting, serializeWalkSetting, stepsOfDay, walkMinutesFor } from '../move';

const sample = (value: number, source: health.HealthSource, id: string): health.HealthSample => ({
  type: 'steps',
  value,
  unit: 'count',
  start_at: '2026-12-14T02:00:00Z',
  local_date: '2026-12-14',
  source,
  source_id: id,
});

describe('walk setting', () => {
  it('defaults to 5 km/h at 10 %', () => {
    expect(parseWalkSetting(null)).toEqual({ speedKmh: 5, inclinePct: 10 });
    expect(parseWalkSetting('not json')).toEqual({ speedKmh: 5, inclinePct: 10 });
    expect(parseWalkSetting('{"speedKmh":"fast"}')).toEqual({ speedKmh: 5, inclinePct: 10 });
  });
  it('snaps to the steppers and clamps to their range', () => {
    expect(parseWalkSetting('{"speedKmh":5.3,"inclinePct":12.4}')).toEqual({ speedKmh: 5.5, inclinePct: 12 });
    expect(parseWalkSetting('{"speedKmh":12,"inclinePct":-3}')).toEqual({ speedKmh: 6.5, inclinePct: 0 });
  });
  it('round-trips', () => {
    const w = { speedKmh: 4.5, inclinePct: 8 };
    expect(parseWalkSetting(serializeWalkSetting(w))).toEqual(w);
  });
});

describe('isTrainingDay', () => {
  // 2026-12-14 is a Monday (ISO 1), 2026-12-17 a Thursday (ISO 4).
  const survey = { kinds: ['gym', 'cardio'], days: [1, 2, 3, 5, 6] };
  it('follows the survey training days when gym was picked', () => {
    expect(isTrainingDay({ day: '2026-12-14', gymLogged: false, survey })).toBe(true);
    expect(isTrainingDay({ day: '2026-12-17', gymLogged: false, survey })).toBe(false);
    expect(isTrainingDay({ day: '2026-12-14', gymLogged: false, survey: { kinds: ['cardio'], days: [1] } })).toBe(false);
    expect(isTrainingDay({ day: '2026-12-14', gymLogged: false, survey: null })).toBe(false);
  });
  it('a logged weights session makes it a training day', () => {
    expect(isTrainingDay({ day: '2026-12-17', gymLogged: true, survey })).toBe(true);
  });
  it('an explicit answer wins', () => {
    expect(isTrainingDay({ day: '2026-12-14', explicit: false, gymLogged: true, survey })).toBe(false);
    expect(isTrainingDay({ day: '2026-12-17', explicit: true, gymLogged: false, survey })).toBe(true);
  });
});

describe('stepsOfDay', () => {
  it('raw samples first, summed per preferred source', () => {
    expect(stepsOfDay(1000, [sample(3000, 'apple_health', 'a'), sample(2500, 'apple_health', 'b')])).toBe(5500);
  });
  it('else the closed day summary, else unknown', () => {
    expect(stepsOfDay(7421, [])).toBe(7421);
    expect(stepsOfDay(null, [])).toBeNull();
  });
});

describe('moveKcalBySource', () => {
  const s = (source: 'cardio' | 'gym' | 'device', activity: string, netKcal: number) => ({ source, activity, netKcal });
  it('splits weights from cardio', () => {
    expect(moveKcalBySource([s('gym', 'gym', 180.4), s('cardio', 'walk', 120), s('device', 'run', 300.6)])).toEqual({
      gymKcal: 180,
      cardioKcal: 421,
    });
  });
  it('counts a device workout of activity gym as weights', () => {
    expect(moveKcalBySource([s('device', 'gym', 150)])).toEqual({ gymKcal: 150, cardioKcal: 0 });
  });
  it('ignores missing or negative estimates', () => {
    expect(moveKcalBySource([s('cardio', 'walk', Number.NaN), s('gym', 'gym', -5)])).toEqual({ gymKcal: 0, cardioKcal: 0 });
    expect(moveKcalBySource([])).toEqual({ gymKcal: 0, cardioKcal: 0 });
  });
});

describe('walkMinutesFor', () => {
  it('rounds up to 5 minutes', () => {
    expect(walkMinutesFor(278, 6.2)).toBe(45);
    expect(walkMinutesFor(31, 6.2)).toBe(5);
    expect(walkMinutesFor(32, 6.2)).toBe(10);
  });
  it('is 0 when nothing is left or the rate is unknown', () => {
    expect(walkMinutesFor(0, 6.2)).toBe(0);
    expect(walkMinutesFor(100, 0)).toBe(0);
  });
});
