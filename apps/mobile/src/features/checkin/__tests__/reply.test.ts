import { time } from '@aurafit/core';

import { buildReply, isLosing, type ReplyInput } from '../reply';

const TODAY = '2027-01-04';
const PULL = { name: 'Pull', startMin: 18 * 60 + 30, short: true };

/** One weigh-in a day until yesterday, from `kg` and `perDay` heavier or lighter each day. */
const weighIns = (days: number, kg: number, perDay = 0) =>
  Array.from({ length: days }, (_, i) => ({ date: time.addDays(TODAY, i - days), weightKg: kg + i * perDay }));

const base: ReplyInput = {
  today: TODAY,
  nowMin: 7 * 60,
  weightKg: 68.7,
  sleepMin: 430,
  feeling: 4,
  weighIns: weighIns(20, 71, -0.12),
  surveyDay: null,
  losing: true,
  session: PULL,
  resting: false,
  eatsMoreAfterShortNights: false,
  hideNumbers: false,
};
const reply = (over: Partial<ReplyInput> = {}) => buildReply({ ...base, ...over });
const keys = (over: Partial<ReplyInput> = {}) => reply(over).body.map((line) => line.key);

describe('a good morning (board CI1c)', () => {
  it('names the session and one thing to do', () => {
    const { title, body, offerShort } = reply();
    expect(title).toBe('good_sleep_falling');
    expect(body).toEqual([{ key: 'session_tonight', session: 'Pull' }, { key: 'protein_lunch' }]);
    expect(offerShort).toBe(false);
  });

  it('says that the weight goes down only when the trend does and the user wants it to', () => {
    expect(reply({ losing: false }).title).toBe('good_sleep');
    expect(reply({ weighIns: weighIns(20, 68.7) }).title).toBe('good_sleep');
    expect(reply({ weighIns: weighIns(2, 70, -0.5) }).title).toBe('good_sleep');
    // Not weighed this morning: the reply is about the sleep alone.
    expect(reply({ weightKg: null }).title).toBe('good_sleep');
  });

  it('does not say so above a weight that is higher than the last one', () => {
    const up = reply({ weightKg: 68.9 });
    expect(up.reply.weightDeltaKg).toBe(0.2);
    expect(up.title).toBe('good_sleep');
    expect(reply({ weightKg: 68.5 }).title).toBe('good_sleep_falling');
  });

  it('"tonight" only for the evening, or for a session without a time after noon', () => {
    const at = (startMin: number | null, nowMin = 7 * 60) => keys({ session: { ...PULL, startMin }, nowMin })[0];
    expect([at(18 * 60), at(17 * 60 + 55), at(6 * 60)]).toEqual(['session_tonight', 'session_today', 'session_today']);
    expect([at(null), at(null, 12 * 60)]).toEqual(['session_today', 'session_tonight']);
  });

  it('does not speak of lunch in the afternoon, nor of a session when there is none', () => {
    expect(keys({ nowMin: 13 * 60 })).toEqual(['session_tonight', 'protein_next']);
    expect(keys({ session: null })).toEqual(['log_meals']);
  });

  it('asks for nothing in rest mode', () => {
    expect(keys({ resting: true })).toEqual(['resting']);
    expect(reply({ resting: true, feeling: 1 }).offerShort).toBe(false);
  });
});

describe('a short night', () => {
  it('and tired: offers the short version and says when', () => {
    const tired = reply({ sleepMin: 320, feeling: 1 });
    expect(tired).toMatchObject({ title: 'short_and_tired', offerShort: true, body: [{ key: 'short_tonight' }] });
    expect(keys({ sleepMin: 320, feeling: 2, session: { ...PULL, startMin: 7 * 60 } })).toEqual(['short_today']);
  });

  it('and tired without a longer session: only to take it easy', () => {
    expect(reply({ sleepMin: 320, feeling: 1, session: { ...PULL, short: false } })).toMatchObject({
      offerShort: false,
      body: [{ key: 'light_session', session: 'Pull' }],
    });
    expect(keys({ sleepMin: 320, feeling: 1, session: null })).toEqual(['slow_day']);
  });

  it('but feeling well: the session stays, no new loads', () => {
    expect(reply({ sleepMin: 320 })).toMatchObject({ title: 'short_sleep', offerShort: false, body: [{ key: 'no_new_loads', session: 'Pull' }] });
    expect(keys({ sleepMin: 320, session: null })).toEqual(['sleep_earlier']);
  });

  it('brings up what the user agreed to in a weekly meeting', () => {
    expect(keys({ sleepMin: 320, eatsMoreAfterShortNights: true })).toEqual(['no_new_loads', 'eats_more']);
    expect(keys({ eatsMoreAfterShortNights: true })).not.toContain('eats_more');
    expect(keys({ sleepMin: 320, eatsMoreAfterShortNights: true, hideNumbers: true })).toEqual(['no_new_loads']);
  });
});

describe('a jump on the scale', () => {
  const jump = { weightKg: 69.6, weighIns: weighIns(20, 71.18, -0.12) };

  it('is water, and the trend is named only when it is falling', () => {
    expect(reply(jump)).toMatchObject({ title: 'weight_jump', body: [{ key: 'jump_night', kg: 0.7 }, { key: 'jump_falling' }] });
    expect(keys({ ...jump, losing: false })).toEqual(['jump_night', 'jump_look']);
    expect(keys({ weightKg: 69.6, weighIns: weighIns(20, 68.9) })).toEqual(['jump_night', 'jump_look']);
  });

  it('over more days says how many', () => {
    const before = weighIns(20, 68.9).slice(0, -2);
    expect(reply({ weightKg: 69.7, weighIns: before }).body[0]).toEqual({ key: 'jump_days', kg: 0.8, count: 3 });
  });

  it('still offers the short version to someone who is tired', () => {
    expect(reply({ ...jump, feeling: 2 })).toMatchObject({ title: 'weight_jump', offerShort: true });
    expect(keys({ ...jump, feeling: 2 })).toEqual(['jump_night', 'jump_falling', 'offer_short']);
  });
});

describe('tired after enough sleep', () => {
  it('invites to the short version, if the session has one', () => {
    expect(reply({ feeling: 2 })).toMatchObject({ title: 'tired', offerShort: true, body: [{ key: 'has_short', session: 'Pull' }] });
    expect(reply({ feeling: 2, session: { ...PULL, short: false } })).toMatchObject({ offerShort: false, body: [{ key: 'easy_session', session: 'Pull' }] });
    expect(keys({ feeling: 2, session: null })).toEqual(['easy_day']);
  });
});

describe('the first weigh-in', () => {
  it('says how many mornings are missing; the weight of the survey is not one', () => {
    const survey = { surveyDay: '2027-01-03', weighIns: [{ date: '2027-01-03', weightKg: 70 }] };
    const first = reply({ ...survey, sleepMin: null, feeling: null });
    expect(first.title).toBe('first');
    expect(first.reply.weightDeltaKg).toBeNull();
    expect(first.body).toEqual([{ key: 'more_mornings', count: first.reply.weighInsMissing }]);
    expect(first.reply.weighInsMissing).toBeGreaterThan(0);
  });

  it('after a long break is a new mark, not the first one', () => {
    const { title, body } = reply({ weighIns: [{ date: '2026-12-01', weightKg: 71 }], sleepMin: null });
    expect(title).toBe('first_again');
    expect(body).toMatchObject([{ key: 'more_mornings_again' }]);
  });
});

describe('hidden numbers', () => {
  it('no weight and no eating in the reply', () => {
    const hidden = reply({ hideNumbers: true, weightKg: 69.6, weighIns: weighIns(20, 68.9) });
    expect(hidden.title).toBe('good_sleep');
    expect(hidden.reply.weightDeltaKg).toBeNull();
    expect(hidden.body).toEqual([{ key: 'session_tonight', session: 'Pull' }]);
    expect(keys({ hideNumbers: true, session: null })).toEqual(['as_usual']);
  });
});

it('a goal is about losing when its target is below today', () => {
  expect(isLosing({ goal_type: 'lose_fat', target_weight_kg: 66 }, 68.7)).toBe(true);
  expect(isLosing({ goal_type: 'lose_fat', target_weight_kg: 66 }, 65.9)).toBe(false);
  expect(isLosing({ goal_type: 'recomp', target_weight_kg: 66 }, 68.7)).toBe(true);
  expect(isLosing({ goal_type: 'lose_fat', target_weight_kg: null }, 68.7)).toBe(true);
  expect(isLosing({ goal_type: 'maintain', target_weight_kg: null }, 68.7)).toBe(false);
  expect(isLosing(null, 68.7)).toBe(false);
});
