/**
 * The slim row on Today: the morning check-in (HLT-02 / HLT-04), else the weekly meeting (HLT-07).
 * Never both, and each can be hidden. Pure – tested in `__tests__/prompt.test.ts`.
 */

/** Our own rule: from 04:00 (before that it is still last night) until noon. */
export const CHECKIN_FROM_MIN = 4 * 60;
export const CHECKIN_UNTIL_MIN = 12 * 60;

export type TodayPromptKind = { kind: 'checkin' } | { kind: 'meeting'; weekStart: string };

export function pickTodayPrompt(input: {
  today: string;
  nowMin: number;
  /** Weight, sleep or feeling is already logged this morning. */
  checkedIn: boolean;
  /** The day the check-in row was hidden on. */
  checkinHiddenFor: string | null;
  /** The meeting that can be held now. */
  meeting: { weekStart: string } | null;
  /** The week whose meeting row was hidden. */
  meetingHiddenFor: string | null;
  /** Rest mode (COA-09): the app asks for nothing. */
  resting: boolean;
}): TodayPromptKind | null {
  if (input.resting) return null;
  const morning = input.nowMin >= CHECKIN_FROM_MIN && input.nowMin < CHECKIN_UNTIL_MIN;
  if (morning && !input.checkedIn && input.checkinHiddenFor !== input.today) return { kind: 'checkin' };
  const { meeting } = input;
  return meeting && input.meetingHiddenFor !== meeting.weekStart ? { kind: 'meeting', weekStart: meeting.weekStart } : null;
}
