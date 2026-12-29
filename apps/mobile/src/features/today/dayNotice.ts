/**
 * The one card about earlier days on Today: two light days in a row (NUT-01), else days without food
 * that can still be logged (COA-02). Pure – unit tested in `__tests__/dayNotice.test.ts`.
 */
import { coach, time } from '@aurafit/core';

import type { ScoreView } from '@/features/coach/scoreBreakdown';

export type DayNotice =
  /** Both days were logged below the safety floor; `to` = the last closed day. */
  | { kind: 'light_days'; from: string; to: string }
  /** Closed days without food, oldest first. The streak waits for the first one until `deadline`. */
  | { kind: 'open_days'; dates: string[]; deadline: string };

export function pickDayNotice(input: {
  today: string;
  closed: readonly Pick<ScoreView, 'localDate' | 'result' | 'criteria' | 'restMode'>[];
  /** kcal logged per day right now: food added late only reaches a closed day the next night. */
  intake: Readonly<Record<string, number>>;
  floorKcal: number | null;
  /** The day the "two light days" card was last answered or hidden for. */
  answeredFor: string | null;
  /** The newest day without food when the "days to log" card was hidden: only a newer one brings it back. */
  openHiddenFor: string | null;
  hideScores: boolean;
}): DayNotice | null {
  const { today, closed, floorKcal } = input;
  const kcalOn = (day: string) => input.intake[day] ?? 0;

  const last = closed.map((d) => d.localDate).sort().at(-1);
  // Before 03:00 yesterday is still open, so the last closed day can be two days back.
  if (last && last >= time.addDays(today, -2) && last !== input.answeredFor && coach.belowFloorTwoDays(closed, last)) {
    const from = time.addDays(last, -1);
    // Rows closed before "no data" existed also call a day without food too low.
    const light = (day: string) => kcalOn(day) > 0 && (floorKcal === null || kcalOn(day) < floorKcal);
    if (light(from) && light(last)) return { kind: 'light_days', from, to: last };
  }

  if (input.hideScores) return null;
  const open = coach.openDays(
    closed.filter((d) => !d.restMode && kcalOn(d.localDate) === 0),
    today,
  );
  const dates = open.map((d) => d.localDate);
  const newest = dates.at(-1);
  if (!open[0] || !newest || (input.openHiddenFor !== null && newest <= input.openHiddenFor)) return null;
  return { kind: 'open_days', dates, deadline: open[0].deadline };
}
