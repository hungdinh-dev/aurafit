/**
 * ADM-22 – training rules an admin sets for everybody (`app_config_versions`, key `training`).
 * All three are our own rules (PO 2026-12-30), not science. Whoever cannot read them (offline before
 * the first load, an unreadable body) uses the built-in ones.
 */
export interface TrainingRules {
  /** Ask when a workout really ended, and push once while the phone is locked. */
  remind: boolean;
  /** Minutes without a new set after which the app asks and reminds. */
  remindAfterMin: number;
  /** Hours without a new set after which the server ends the session itself (WRK-26). */
  autoEndHours: number;
}

export const DEFAULT_TRAINING_RULES: TrainingRules = { remind: true, remindAfterMin: 45, autoEndHours: 3 };

export const TRAINING_RULE_LIMITS = {
  remindAfterMin: { min: 15, max: 120, step: 5 },
  autoEndHours: { min: 2, max: 12, step: 1 },
  /** The server waits at least this many minutes longer than the reminder: time to answer it. */
  answerMin: 30,
} as const;

const inSteps = (v: unknown, { min, max, step }: { min: number; max: number; step: number }): v is number =>
  typeof v === 'number' && v >= min && v <= max && (v - min) % step === 0;

/** The server would end the session before the user had time to answer the reminder. */
export function endsBeforeAnswer(rules: TrainingRules): boolean {
  return rules.remind && rules.autoEndHours * 60 < rules.remindAfterMin + TRAINING_RULE_LIMITS.answerMin;
}

export function isValidTrainingRules(rules: TrainingRules): boolean {
  return (
    typeof rules.remind === 'boolean' &&
    inSteps(rules.remindAfterMin, TRAINING_RULE_LIMITS.remindAfterMin) &&
    inSteps(rules.autoEndHours, TRAINING_RULE_LIMITS.autoEndHours) &&
    !endsBeforeAnswer(rules)
  );
}

/** A published body as rules; `null` when it is not usable (the caller falls back to the defaults). */
export function parseTrainingRules(body: unknown): TrainingRules | null {
  if (!body || typeof body !== 'object') return null;
  const { remind, remindAfterMin, autoEndHours } = body as Record<keyof TrainingRules, unknown>;
  const rules = { remind, remindAfterMin, autoEndHours } as TrainingRules;
  return isValidTrainingRules(rules) ? rules : null;
}
