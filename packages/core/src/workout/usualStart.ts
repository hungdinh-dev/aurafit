/**
 * Usual training time (WRK-37): the start time a planned session is drawn at when the user has not
 * set one. AuraFit's own rule, not a published one: the median start of the latest workouts,
 * rounded to 5 minutes. The median keeps one late-night workout from moving the whole week.
 */
export const USUAL_START_WORKOUTS = 8;
const STEP_MIN = 5;

/** `starts`: minutes after local midnight of past workouts, oldest first. Null without any. */
export function usualStartMinutes(starts: readonly number[]): number | null {
  const last = starts
    .filter((m) => Number.isFinite(m) && m >= 0 && m < 24 * 60)
    .slice(-USUAL_START_WORKOUTS)
    .sort((a, b) => a - b);
  if (last.length === 0) return null;
  const mid = Math.floor(last.length / 2);
  const median = last.length % 2 === 1 ? last[mid]! : (last[mid - 1]! + last[mid]!) / 2;
  return Math.min(24 * 60 - STEP_MIN, Math.round(median / STEP_MIN) * STEP_MIN);
}
