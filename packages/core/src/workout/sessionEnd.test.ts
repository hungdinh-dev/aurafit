import { autoEndSession, sessionEndTime } from './sessionEnd';

const startedAt = '2026-12-25T11:00:00.772464+00:00';
const at = (iso: string) => new Date(iso);

describe('sessionEndTime (WRK-26)', () => {
  it('is the last set, whatever the order', () => {
    expect(sessionEndTime(startedAt, ['2026-12-25T12:10:00Z', '2026-12-25T11:20:00Z'])).toBe('2026-12-25T12:10:00.000Z');
  });

  it('keeps the exact start (microseconds) when there is no later set', () => {
    expect(sessionEndTime(startedAt, [])).toBe(startedAt);
    expect(sessionEndTime(startedAt, ['2026-12-25T10:00:00Z', 'nonsense'])).toBe(startedAt);
    // Same millisecond as the start: the rounded value would be earlier than the start.
    expect(sessionEndTime(startedAt, ['2026-12-25T11:00:00.772Z'])).toBe(startedAt);
  });
});

describe('autoEndSession (WRK-26)', () => {
  const sets = ['2026-12-25T11:20:00Z', '2026-12-25T12:10:00Z'];

  it('completes a forgotten session at its last set after three hours', () => {
    expect(autoEndSession({ startedAt, setTimes: sets, now: at('2026-12-25T15:10:00Z') })).toEqual({
      status: 'completed',
      endedAt: '2026-12-25T12:10:00.000Z',
    });
  });

  it('waits as long as the admin rule says', () => {
    const now = at('2026-12-25T15:10:00Z');
    expect(autoEndSession({ startedAt, setTimes: sets, now, idleHours: 4 })).toBeNull();
    expect(autoEndSession({ startedAt, setTimes: sets, now: at('2026-12-25T14:10:00Z'), idleHours: 2 })).toMatchObject({ status: 'completed' });
  });

  it('leaves a session alone while it may still be going on', () => {
    expect(autoEndSession({ startedAt, setTimes: sets, now: at('2026-12-25T15:09:00Z') })).toBeNull();
    expect(autoEndSession({ startedAt, setTimes: [], now: at('2026-12-25T13:00:00Z') })).toBeNull();
  });

  it('cancels a session where nothing was logged', () => {
    expect(autoEndSession({ startedAt, setTimes: [], now: at('2026-12-25T14:30:00Z') })).toEqual({ status: 'cancelled', endedAt: startedAt });
  });

  it('never ends before it starts and ignores an unreadable start', () => {
    expect(autoEndSession({ startedAt, setTimes: ['2026-12-25T10:59:00Z'], now: at('2026-12-26T00:00:00Z') })).toEqual({
      status: 'completed',
      endedAt: startedAt,
    });
    expect(autoEndSession({ startedAt: 'nonsense', setTimes: [], now: at('2026-12-26T00:00:00Z') })).toBeNull();
  });
});
