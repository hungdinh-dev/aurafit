import type { coach } from '@aurafit/core';

import { pickDayNotice } from '../dayNotice';

type Input = Parameters<typeof pickDayNotice>[0];
type Closed = Input['closed'][number];

const TODAY = '2026-12-20';
const FLOOR = 1500;

const closedDay = (localDate: string, patch: { result?: coach.DayResult; belowFloor?: boolean; restMode?: boolean } = {}): Closed => ({
  localDate,
  result: patch.result ?? 'pass',
  restMode: patch.restMode ?? false,
  criteria: { belowFloor: patch.belowFloor ?? false } as coach.ScoreCriteria,
});
const empty = (localDate: string, restMode = false) => closedDay(localDate, { result: 'incomplete', restMode });
const light = (localDate: string) => closedDay(localDate, { result: 'fail', belowFloor: true });

const pick = (patch: Partial<Input>) =>
  pickDayNotice({ today: TODAY, closed: [], intake: {}, floorKcal: FLOOR, answeredFor: null, openHiddenFor: null, hideScores: false, ...patch });

describe('days that can still be logged (COA-02)', () => {
  it('lists the days without food, oldest first, with the deadline of the first one', () => {
    expect(pick({ closed: [closedDay('2026-12-19'), empty('2026-12-18'), empty('2026-12-16')] })).toEqual({
      kind: 'open_days',
      dates: ['2026-12-16', '2026-12-18'],
      deadline: '2026-12-23',
    });
  });

  it('counts the seventh day back, not the eighth', () => {
    expect(pick({ closed: [empty('2026-12-13')] })).toMatchObject({ dates: ['2026-12-13'], deadline: TODAY });
    expect(pick({ closed: [empty('2026-12-12')] })).toBeNull();
  });

  it('drops a day as soon as food is logged on it, and days of a rest period', () => {
    expect(pick({ closed: [empty('2026-12-18')], intake: { '2026-12-18': 1700 } })).toBeNull();
    expect(pick({ closed: [empty('2026-12-18', true)] })).toBeNull();
  });

  it('stays hidden until a newer day has no food', () => {
    const closed = [empty('2026-12-16'), empty('2026-12-18')];
    expect(pick({ closed, openHiddenFor: '2026-12-18' })).toBeNull();
    expect(pick({ closed: [empty('2026-12-16')], openHiddenFor: '2026-12-18' })).toBeNull();
    expect(pick({ closed: [...closed, empty('2026-12-19')], openHiddenFor: '2026-12-18' })).toMatchObject({
      dates: ['2026-12-16', '2026-12-18', '2026-12-19'],
    });
  });

  it('is silent when every day has food or scores are hidden', () => {
    expect(pick({ closed: [closedDay('2026-12-19')] })).toBeNull();
    expect(pick({ closed: [empty('2026-12-18')], hideScores: true })).toBeNull();
    expect(pick({})).toBeNull();
  });
});

describe('two light days (NUT-01)', () => {
  const closed = [light('2026-12-18'), light('2026-12-19')];
  const intake = { '2026-12-18': 900, '2026-12-19': 1100 };
  const card = { kind: 'light_days', from: '2026-12-18', to: '2026-12-19' };

  it('asks about the last closed day and the one before', () => {
    expect(pick({ closed, intake })).toEqual(card);
    expect(pick({ closed: [...closed].reverse(), intake })).toEqual(card);
    expect(pick({ closed, intake, floorKcal: null })).toEqual(card);
  });

  it('needs two days in a row, the last one closed just now', () => {
    expect(pick({ closed: [light('2026-12-17'), light('2026-12-19')], intake: { ...intake, '2026-12-17': 900 } })).toBeNull();
    expect(pick({ closed: [...closed, closedDay('2026-12-20')], intake, today: '2026-12-21' })).toBeNull();
    // 00:00 – 03:00: yesterday is not closed yet, so the last closed day is two days back.
    expect(pick({ closed, intake, today: '2026-12-21' })).toEqual(card);
    expect(pick({ closed, intake, today: '2026-12-22' })).toBeNull();
  });

  it('goes away when food added this morning lifts a day over the minimum', () => {
    expect(pick({ closed, intake: { ...intake, '2026-12-19': 1650 } })).toBeNull();
    expect(pick({ closed, intake: { ...intake, '2026-12-18': 1500 } })).toBeNull();
    expect(pick({ closed, intake: { ...intake, '2026-12-19': 1400 } })).toEqual(card);
  });

  it('does not take a day without food for a light one (rows closed before 2026-12-30)', () => {
    expect(pick({ closed, intake: { '2026-12-19': 1100 } })).toBeNull();
  });

  it('stays away for the answered day only', () => {
    expect(pick({ closed, intake, answeredFor: '2026-12-19' })).toBeNull();
    expect(pick({ closed, intake, answeredFor: '2026-12-18' })).toEqual(card);
  });

  it('comes before the days to log, also with scores hidden', () => {
    const both = [empty('2026-12-15'), ...closed];
    expect(pick({ closed: both, intake })).toEqual(card);
    expect(pick({ closed: both, intake, answeredFor: '2026-12-19' })).toMatchObject({ kind: 'open_days', dates: ['2026-12-15'] });
    expect(pick({ closed: both, intake, hideScores: true })).toEqual(card);
  });
});
