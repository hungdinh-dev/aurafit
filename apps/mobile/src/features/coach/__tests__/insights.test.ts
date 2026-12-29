import type { coach } from '@aurafit/core';

import {
  asAuraTier,
  asMood,
  asStrictness,
  asVoice,
  pickCoachLine,
  provisionalScore,
  resolveFreeDayFor,
  sleepTargetFor,
  trainingFor,
} from '../insights';

describe('pickCoachLine', () => {
  it('prefers a non-neutral mood', () => {
    expect(pickCoachLine({ mood: 'thirsty', proteinLeftG: 80, localTimeMin: 16 * 60 })).toEqual({ situation: 'thirsty' });
  });
  it('nudges protein in the afternoon when much is missing', () => {
    expect(pickCoachLine({ mood: 'neutral', proteinLeftG: 79.6, localTimeMin: 15 * 60 })).toEqual({
      situation: 'protein_low',
      grams: 80,
    });
  });
  it('stays neutral in the morning or when protein is nearly met', () => {
    expect(pickCoachLine({ mood: 'neutral', proteinLeftG: 80, localTimeMin: 9 * 60 }).situation).toBe('neutral');
    expect(pickCoachLine({ mood: 'neutral', proteinLeftG: 10, localTimeMin: 18 * 60 }).situation).toBe('neutral');
  });
});

describe('coercions', () => {
  it('falls back to safe defaults', () => {
    expect(asVoice('drama')).toBe('drama');
    expect(asVoice(null)).toBe('bestie');
    expect(asStrictness('x')).toBe('standard');
    expect(asMood('sleepy')).toBe('sleepy');
    expect(asMood('weird')).toBe('neutral');
    expect(asAuraTier('gold')).toBe('gold');
    expect(asAuraTier(undefined)).toBe('gray');
  });
});

describe('provisionalScore', () => {
  const FACTS: coach.DayFacts = {
    mealsLogged: 2,
    kcalIn: 2100,
    proteinG: 140,
    sugarG: 20,
    target: { kcal: 2150, proteinG: 140, sugarG: 50 },
    kcalFloor: 1500,
    sleepMin: 480,
    sleepTargetMin: 420,
    waterMl: 2600,
    waterTargetMl: 2600,
    workouts: { scheduled: 0, completed: 0 },
    tasks: { scheduled: 0, completed: 0 },
    weighInDue: false,
    weighed: false,
  };
  const score = (facts: Partial<coach.DayFacts> = {}, freeDay: coach.FreeDayKind = 'none') =>
    provisionalScore({ strictness: 'standard', freeDay, facts: { ...FACTS, ...facts } });

  it('scores a perfect day at 100', () => {
    expect(score()).toMatchObject({ total: 100, result: 'excellent' });
  });

  it('has no number before the first meal or without a target', () => {
    const none = { total: null, result: 'incomplete' };
    expect(score({ mealsLogged: 0, kcalIn: 0, proteinG: 0, sugarG: 0 })).toMatchObject(none);
    expect(score({ target: null })).toMatchObject(none);
  });

  it('leaves out what was not logged instead of counting it as zero, but does not call the day excellent', () => {
    const r = score({ sleepMin: null, waterMl: 0, weighInDue: true });
    expect(r).toMatchObject({ total: 100, result: 'pass' });
    expect(r.score.missing).toEqual(['sleep', 'water', 'weight']);
  });

  it('exposes the exact core input and result', () => {
    const r = score({ workouts: { scheduled: 1, completed: 0 }, weighInDue: true, weighed: true });
    expect(r.input.workout).toEqual({ scheduledSessions: 1, completedSessions: 0 });
    expect(r.input.weight).toEqual({ weighInDue: true, weighed: true });
    expect(r.score.pillars.training).toBe(0);
    expect(r.total).toBe(r.score.total);
  });

  it('applies the resolved free day, including the over-allowance penalty', () => {
    expect(score({}, 'excess').score.penaltyPts).toBe(5);
    expect(score({ kcalIn: 3200, sugarG: 90 }, 'quota').total).toBe(100);
  });
});

describe('resolveFreeDayFor', () => {
  const week = [
    { local_date: '2026-12-07', kind: 'quota' },
    { local_date: '2026-12-09', kind: 'quota' },
  ];

  it('replays the week so quota days over the allowance become excess', () => {
    expect(resolveFreeDayFor({ day: '2026-12-07', rows: week, allowance: 1, shieldsAvailable: 0 })).toMatchObject({
      kind: 'quota',
      quotaUsed: 1,
    });
    expect(resolveFreeDayFor({ day: '2026-12-09', rows: week, allowance: 1, shieldsAvailable: 2 })).toMatchObject({
      kind: 'excess',
      quotaUsed: 1,
      allowance: 1,
    });
    expect(resolveFreeDayFor({ day: '2026-12-09', rows: week, allowance: 2, shieldsAvailable: 0 }).kind).toBe('quota');
  });

  it('handles shield days and normal days', () => {
    const rows = [{ local_date: '2026-12-10', kind: 'shield' }];
    expect(resolveFreeDayFor({ day: '2026-12-10', rows, allowance: 0, shieldsAvailable: 1 }).kind).toBe('shield');
    expect(resolveFreeDayFor({ day: '2026-12-10', rows, allowance: 0, shieldsAvailable: 0 }).kind).toBe('excess');
    expect(resolveFreeDayFor({ day: '2026-12-11', rows, allowance: 1, shieldsAvailable: 0 })).toMatchObject({
      kind: 'none',
      quotaUsed: 0,
    });
  });
});

describe('trainingFor', () => {
  const sessions = [
    { localDate: '2026-12-10', status: 'completed' },
    { localDate: '2026-12-10', status: 'in_progress' },
    { localDate: '2026-12-09', status: 'completed' },
  ];

  it('schedules weekday sessions and counts today\'s completed ones', () => {
    const program = { scheduleMode: 'weekday', startedOn: '2026-11-01' };
    expect(trainingFor({ day: '2026-12-10', program, isScheduledDay: true, sessions })).toEqual({ scheduled: 1, completed: 1 });
    expect(trainingFor({ day: '2026-12-10', program, isScheduledDay: false, sessions })).toEqual({ scheduled: 0, completed: 1 });
  });

  it('treats a rotation day as scheduled only once trained, and ignores programs not started', () => {
    const rotation = { scheduleMode: 'rotation', startedOn: '2026-11-01' };
    expect(trainingFor({ day: '2026-12-10', program: rotation, isScheduledDay: true, sessions })).toEqual({
      scheduled: 1,
      completed: 1,
    });
    expect(trainingFor({ day: '2026-12-11', program: rotation, isScheduledDay: true, sessions })).toEqual({
      scheduled: 0,
      completed: 0,
    });
    const later = { scheduleMode: 'weekday', startedOn: '2026-12-20' };
    expect(trainingFor({ day: '2026-12-10', program: later, isScheduledDay: true, sessions }).scheduled).toBe(0);
    expect(trainingFor({ day: '2026-12-10', program: null, isScheduledDay: false, sessions }).scheduled).toBe(0);
  });
});

describe('sleepTargetFor', () => {
  it('uses the low end of the recommended range for the age', () => {
    expect(sleepTargetFor('1996-01-01', '2026-12-10')).toBe(7 * 60);
    expect(sleepTargetFor('2010-06-01', '2026-12-10')).toBe(8 * 60);
    expect(sleepTargetFor(null, '2026-12-10')).toBe(7 * 60);
  });
});
