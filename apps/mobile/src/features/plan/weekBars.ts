/** The 12 weeks of a round as bars in three groups (board P6). Pure – tested in `__tests__/weekBars.test.ts`. */
import { coach, time } from '@aurafit/core';

export const STAGES: readonly coach.PlanStage[] = [1, 2, 3];

export interface StageBars {
  stage: coach.PlanStage;
  /** One per week: how much of it has begun, 0–1. */
  fill: number[];
}

/** The days before week 1 (a plan started at the weekend) fill nothing yet. */
export function weekBars(week: coach.PlanWeek, today: string): StageBars[] {
  const begun = time.compareDates(today, week.firstMonday) < 0 ? 0 : week.dayOfWeek / 7;
  return STAGES.map((stage) => {
    const { from, to } = coach.PLAN_STAGE_WEEKS[stage];
    return {
      stage,
      fill: Array.from({ length: to - from + 1 }, (_, i) => {
        const n = from + i;
        return n < week.week ? 1 : n === week.week ? begun : 0;
      }),
    };
  });
}
