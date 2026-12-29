/** ONB-06 – the small steps of the first week, one at a time. Which ones and their order are our own rule. */
export const FIRST_WEEK_STEPS = ['first_food', 'first_checkin', 'first_workout', 'three_meals', 'equipment', 'waist', 'first_meeting'] as const;
export type FirstWeekStep = (typeof FIRST_WEEK_STEPS)[number];

/** `current` = the first one not done; steps may be done in any order. */
export function firstWeekSteps(done: Partial<Record<FirstWeekStep, boolean>>): { step: FirstWeekStep; done: boolean; current: boolean }[] {
  const next = FIRST_WEEK_STEPS.find((step) => !done[step]);
  return FIRST_WEEK_STEPS.map((step) => ({ step, done: done[step] ?? false, current: step === next }));
}
