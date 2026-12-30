import { endQuestion, longestSetGapMin } from './endQuestion';

const at = (hms: string) => `2026-12-29T${hms}Z`;
const ask = (setTimes: string[], startedAt: string, pressedAt: string, remindAfterMin = 45) =>
  endQuestion({ setTimes: setTimes.map(at), startedAt: at(startedAt), pressedAt: at(pressedAt), remindAfterMin });

/** The workout this rule was made for: 12 sets until 19:54, the last 5 ticked at 22:31, ended at 22:32. */
const TRAINED = ['11:40:00', '12:02:22', '12:02:28', '12:04:48', '12:11:20', '12:17:03', '12:31:35', '12:46:23', '12:46:25', '12:46:26', '12:54:21', '12:54:29'];
const LATE = ['15:31:42', '15:31:43', '15:31:57', '15:32:03', '15:32:04'];

describe('endQuestion (WRK-46)', () => {
  it('estimates the end when the last sets were ticked hours later', () => {
    expect(ask([...TRAINED, ...LATE], '11:39:52', '15:32:17')).toEqual({
      reason: 'late_ticks',
      gapMin: 157,
      gapFrom: '2026-12-29T12:54:29.000Z',
      gapTo: '2026-12-29T15:31:42.000Z',
      setsAfter: 5,
      paceMin: 6.8,
      suggestedEnd: '2026-12-29T13:30:00.000Z',
    });
  });

  it('suggests the last set when nothing was ticked after it', () => {
    expect(ask(['11:10:00', '11:15:00', '11:21:00'], '11:00:00', '13:00:00')).toMatchObject({
      reason: 'idle',
      gapMin: 99,
      gapTo: null,
      setsAfter: 0,
      paceMin: null,
      suggestedEnd: '2026-12-29T11:25:00.000Z',
    });
  });

  it('keeps the real end when training went on after a break', () => {
    expect(ask(['11:10:00', '11:15:00', '12:16:00', '12:21:00', '12:27:00'], '11:00:00', '12:30:00')).toMatchObject({
      reason: 'break',
      gapMin: 61,
      setsAfter: 3,
      suggestedEnd: at('12:30:00'),
    });
  });

  it('counts one set alone after the silence as ticked late', () => {
    expect(ask(['11:10:00', '11:16:00', '13:00:00'], '11:00:00', '13:00:20')).toMatchObject({
      reason: 'late_ticks',
      setsAfter: 1,
      suggestedEnd: '2026-12-29T11:25:00.000Z',
    });
  });

  it('sees late ticks behind a real break', () => {
    const q = ask(['11:10:00', '11:15:00', '12:16:00', '12:21:00', '15:00:00', '15:00:05'], '11:00:00', '15:01:00');
    expect(q).toMatchObject({ reason: 'late_ticks', gapFrom: '2026-12-29T12:21:00.000Z', setsAfter: 2, paceMin: 5 });
  });

  it('asks from exactly the threshold on, and follows the rule of the admin', () => {
    const sets = ['11:10:00', '11:15:00'];
    expect(ask(sets, '11:00:00', '12:00:00')).toMatchObject({ reason: 'idle', gapMin: 45 });
    expect(ask(sets, '11:00:00', '11:59:59')).toBeNull();
    expect(ask(sets, '11:00:00', '11:59:59', 15)).toMatchObject({ gapMin: 44 });
    expect(ask(sets, '11:00:00', '12:00:00', 120)).toBeNull();
  });

  it('does not ask about the time before the first set, or without any set', () => {
    expect(ask(['13:10:00', '13:15:00'], '11:00:00', '13:16:00')).toBeNull();
    expect(ask([], '11:00:00', '15:00:00')).toBeNull();
  });

  it('never suggests an end after the press', () => {
    const q = ask(['11:10:00', '11:30:00', '12:15:00'], '11:00:00', '12:15:10');
    expect(Date.parse(q!.suggestedEnd)).toBeLessThanOrEqual(Date.parse(at('12:15:10')));
  });

  it('keeps a pace for a session with a single set before the silence', () => {
    expect(ask(['11:30:00', '14:00:00'], '11:00:00', '14:00:30')).toMatchObject({ paceMin: 5, suggestedEnd: '2026-12-29T11:35:00.000Z' });
  });
});

describe('longestSetGapMin', () => {
  it('looks between the sets and from the last one to the end, in any order', () => {
    expect(longestSetGapMin([...LATE, ...TRAINED].map(at), at('15:32:17'))).toBe(157);
    expect(longestSetGapMin([at('11:10:00')], at('11:40:59'))).toBe(30);
    expect(longestSetGapMin([at('11:10:00')], at('11:00:00'))).toBe(0);
    expect(longestSetGapMin([], at('11:40:00'))).toBeNull();
  });
});
