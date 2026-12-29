import { pickTodayPrompt } from '../prompt';

const base = {
  today: '2027-01-04',
  nowMin: 7 * 60,
  checkedIn: false,
  checkinHiddenFor: null,
  meeting: { weekStart: '2026-12-28' },
  meetingHiddenFor: null,
  resting: false,
};

describe('pickTodayPrompt', () => {
  it('asks for the check-in first, then for the meeting', () => {
    expect(pickTodayPrompt(base)).toEqual({ kind: 'checkin' });
    expect(pickTodayPrompt({ ...base, checkedIn: true })).toEqual({ kind: 'meeting', weekStart: '2026-12-28' });
    expect(pickTodayPrompt({ ...base, checkinHiddenFor: '2027-01-04' })).toMatchObject({ kind: 'meeting' });
  });

  it('asks for the check-in from 4:00 until noon only', () => {
    const at = (nowMin: number) => pickTodayPrompt({ ...base, meeting: null, nowMin });
    expect([at(239), at(240), at(719), at(720)]).toEqual([null, { kind: 'checkin' }, { kind: 'checkin' }, null]);
  });

  it('forgets a hidden check-in the next morning and a hidden meeting the next week', () => {
    expect(pickTodayPrompt({ ...base, checkinHiddenFor: '2027-01-03' })).toEqual({ kind: 'checkin' });
    expect(pickTodayPrompt({ ...base, checkedIn: true, meetingHiddenFor: '2026-12-28' })).toBeNull();
    expect(pickTodayPrompt({ ...base, checkedIn: true, meetingHiddenFor: '2026-12-21' })).toMatchObject({ kind: 'meeting' });
  });

  it('asks for nothing in rest mode', () => {
    expect(pickTodayPrompt({ ...base, resting: true })).toBeNull();
  });
});
