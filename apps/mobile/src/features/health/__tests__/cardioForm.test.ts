import { cardioErrorKind } from '../cardioErrors';
import { defaultStartMin, parseNumberInput, validateCardioForm, type CardioFormInput } from '../cardioForm';

const TZ = 'Asia/Ho_Chi_Minh';
// 2026-12-10 19:00 in Ho Chi Minh (UTC+7)
const NOW = new Date('2026-12-10T12:00:00Z');
const ctx = { now: NOW, today: '2026-12-10', timeZone: TZ };

const base: CardioFormInput = {
  activity: 'run',
  date: '2026-12-10',
  startMin: 18 * 60,
  duration: '30',
  distance: '',
  avgHr: '',
  maxHr: '',
  kcal: '',
  rpe: null,
  note: '',
};

describe('parseNumberInput', () => {
  it('accepts comma or dot decimals, empty → null, junk → NaN', () => {
    expect(parseNumberInput(' 5,2 ')).toBe(5.2);
    expect(parseNumberInput('5.25')).toBe(5.25);
    expect(parseNumberInput('')).toBeNull();
    expect(parseNumberInput('abc')).toBeNaN();
    expect(parseNumberInput('-3')).toBeNaN();
    expect(parseNumberInput('1,2,3')).toBeNaN();
  });
});

describe('validateCardioForm', () => {
  it('builds an entry with UTC start/end, metres and nulls for empty fields', () => {
    const r = validateCardioForm({ ...base, distance: '5,2', avgHr: '148', maxHr: '171', rpe: 7, note: '  easy  ' }, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.entry).toMatchObject({
      activity: 'run',
      date: '2026-12-10',
      durationMin: 30,
      distanceM: 5200,
      avgHr: 148,
      maxHr: 171,
      kcal: null,
      rpe: 7,
      note: 'easy',
    });
    expect(r.entry.startAt.toISOString()).toBe('2026-12-10T11:00:00.000Z');
    expect(r.entry.endAt.toISOString()).toBe('2026-12-10T11:30:00.000Z');
  });

  it('keeps the kind of an entered kcal (HLT-08 BR-3), default active, none without kcal', () => {
    const total = validateCardioForm({ ...base, kcal: '779', kcalKind: 'total' }, ctx);
    expect(total.ok && total.entry).toMatchObject({ kcal: 779, kcalKind: 'total' });
    const active = validateCardioForm({ ...base, kcal: '650' }, ctx);
    expect(active.ok && active.entry).toMatchObject({ kcal: 650, kcalKind: 'active' });
    const none = validateCardioForm({ ...base, kcalKind: 'total' }, ctx);
    expect(none.ok && none.entry).toMatchObject({ kcal: null, kcalKind: null });
  });

  it('requires a duration', () => {
    const r = validateCardioForm({ ...base, duration: '' }, ctx);
    expect(r).toEqual({ ok: false, errors: { duration: 'durationRequired' } });
  });

  it('rejects out-of-range and unparsable values with field codes', () => {
    const r = validateCardioForm(
      { ...base, duration: '2000', distance: 'x', avgHr: '20', maxHr: '300', kcal: '0', note: 'n'.repeat(501) },
      ctx,
    );
    expect(r).toEqual({
      ok: false,
      errors: {
        duration: 'durationRange',
        distance: 'distanceRange',
        avgHr: 'hrRange',
        maxHr: 'hrRange',
        kcal: 'kcalRange',
        note: 'noteLength',
      },
    });
  });

  it('max heart rate cannot be below the average', () => {
    const r = validateCardioForm({ ...base, avgHr: '160', maxHr: '150' }, ctx);
    expect(r).toEqual({ ok: false, errors: { maxHr: 'maxBelowAvg' } });
  });

  it('rejects a start time in the future and dates outside the past year', () => {
    expect(validateCardioForm({ ...base, startMin: 20 * 60 }, ctx)).toEqual({ ok: false, errors: { startMin: 'futureStart' } });
    expect(validateCardioForm({ ...base, date: '2026-12-11' }, ctx)).toMatchObject({ ok: false, errors: { date: 'dateRange' } });
    expect(validateCardioForm({ ...base, date: '2025-01-01' }, ctx)).toMatchObject({ ok: false, errors: { date: 'dateRange' } });
    expect(validateCardioForm({ ...base, date: '2026-12-09', startMin: 23 * 60 }, ctx).ok).toBe(true);
  });

  it('rounds a decimal duration to whole minutes', () => {
    const r = validateCardioForm({ ...base, duration: '32,6' }, ctx);
    expect(r.ok && r.entry.durationMin).toBe(33);
  });
});

describe('defaultStartMin', () => {
  it('now − duration, floored to 5 minutes; 18:00 for past days', () => {
    expect(defaultStartMin(19 * 60 + 7, 30, true)).toBe(18 * 60 + 35);
    expect(defaultStartMin(19 * 60, null, true)).toBe(18 * 60 + 30);
    expect(defaultStartMin(10, 60, true)).toBe(0);
    expect(defaultStartMin(600, 30, false)).toBe(18 * 60);
  });
});

describe('cardioErrorKind', () => {
  it('maps a check violation to "server not updated"', () => {
    expect(
      cardioErrorKind({
        code: '23514',
        message: 'new row for relation "health_samples" violates check constraint "health_samples_check"',
      }),
    ).toBe('server_outdated');
  });

  it('keeps the new range checks and other errors generic', () => {
    expect(
      cardioErrorKind({ code: '23514', message: 'violates check constraint "health_samples_cardio_session_range_check"' }),
    ).toBe('generic');
    expect(cardioErrorKind({ code: '42501', message: 'permission denied' })).toBe('generic');
    expect(cardioErrorKind(new Error('Network request failed'))).toBe('generic');
    expect(cardioErrorKind(new Error('not_signed_in'))).toBe('not_signed_in');
  });
});
