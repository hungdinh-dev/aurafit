import { health, time } from '@aurafit/core';

import { z } from '@/lib/zod';

/** Limits of the cardio log form (the DB allows 0 < duration ≤ 1440 min). */
export const CARDIO_LIMITS = {
  durationMin: { min: 1, max: 1440 },
  distanceKm: { min: 0.01, max: 300 },
  /** Treadmill incline (%), walk / run only. */
  inclinePct: { min: 0, max: 25 },
  hr: { min: 30, max: 240 },
  kcal: { min: 1, max: 5000 },
  noteMax: 500,
  daysBack: 365,
} as const;

/** Raw form state: text fields stay strings until validation. */
export interface CardioFormInput {
  activity: health.CardioActivity;
  /** Local date "YYYY-MM-DD". */
  date: string;
  /** Minutes after local midnight. */
  startMin: number;
  duration: string;
  distance: string;
  /** Treadmill incline (%), walk / run only; empty or missing = level. */
  incline?: string;
  avgHr: string;
  maxHr: string;
  kcal: string;
  /** What the watch / app number measures (HLT-08 BR-3); default 'active'. */
  kcalKind?: health.DeviceKcalKind;
  rpe: number | null;
  note: string;
}

/** A validated session, ready to insert. */
export interface CardioEntry {
  activity: health.CardioActivity;
  date: string;
  startMin: number;
  durationMin: number;
  distanceM: number | null;
  /** Treadmill incline (%); null when level or not a walk / run. */
  inclinePct: number | null;
  avgHr: number | null;
  maxHr: number | null;
  kcal: number | null;
  /** Kind of `kcal` (stored as metadata.kcal_kind); null without a kcal. */
  kcalKind: health.DeviceKcalKind | null;
  rpe: number | null;
  note: string | null;
  startAt: Date;
  endAt: Date;
}

export type CardioField = 'date' | 'startMin' | 'duration' | 'distance' | 'incline' | 'avgHr' | 'maxHr' | 'kcal' | 'rpe' | 'note';

/** Error codes = keys of `health:cardioLog.errors`. */
export const CARDIO_FORM_ERRORS = [
  'durationRequired',
  'durationRange',
  'distanceRange',
  'inclineRange',
  'hrRange',
  'maxBelowAvg',
  'kcalRange',
  'noteLength',
  'futureStart',
  'dateRange',
] as const;
export type CardioFormError = (typeof CARDIO_FORM_ERRORS)[number];

const isFormError = (v: unknown): v is CardioFormError =>
  typeof v === 'string' && (CARDIO_FORM_ERRORS as readonly string[]).includes(v);

/**
 * 5,2 · 5.2 · " 30 " → number; empty → null; anything else → NaN (rejected by the schema).
 * Accepts one decimal separator, either comma (vi) or dot (en).
 */
export function parseNumberInput(text: string): number | null {
  const cleaned = text.trim().replace(',', '.');
  if (cleaned === '') return null;
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : Number.NaN;
}

const optionalNumber = (min: number, max: number, error: CardioFormError, int = false) => {
  const base = z.number({ error }).min(min, { error }).max(max, { error });
  return (int ? base.int({ error }) : base).nullable();
};

/** Schema of the parsed form (numbers already converted). */
export function cardioEntrySchema(ctx: { now: Date; today: string; timeZone: string }) {
  const L = CARDIO_LIMITS;
  return z
    .object({
      activity: z.enum(health.CARDIO_ACTIVITIES),
      date: z
        .string()
        .refine((d) => time.isValidLocalDate(d), { error: 'dateRange' })
        .refine((d) => !time.isValidLocalDate(d) || (d <= ctx.today && time.diffDays(d, ctx.today) <= L.daysBack), {
          error: 'dateRange',
        }),
      startMin: z.number().int().min(0).max(1439),
      duration: z
        .number({ error: 'durationRequired' })
        .min(L.durationMin.min, { error: 'durationRange' })
        .max(L.durationMin.max, { error: 'durationRange' }),
      distance: optionalNumber(L.distanceKm.min, L.distanceKm.max, 'distanceRange'),
      incline: optionalNumber(L.inclinePct.min, L.inclinePct.max, 'inclineRange'),
      avgHr: optionalNumber(L.hr.min, L.hr.max, 'hrRange', true),
      maxHr: optionalNumber(L.hr.min, L.hr.max, 'hrRange', true),
      kcal: optionalNumber(L.kcal.min, L.kcal.max, 'kcalRange', true),
      rpe: z.number().int().min(1).max(10).nullable(),
      note: z.string().max(L.noteMax, { error: 'noteLength' }),
    })
    .superRefine((v, issue) => {
      if (v.avgHr != null && v.maxHr != null && v.maxHr < v.avgHr) {
        issue.addIssue({ code: 'custom', path: ['maxHr'], message: 'maxBelowAvg' });
      }
      if (time.isValidLocalDate(v.date)) {
        const startAt = time.zonedTimeToUtc(v.date, v.startMin, ctx.timeZone);
        // One minute of slack for a start time picked "now".
        if (startAt.getTime() > ctx.now.getTime() + 60_000) {
          issue.addIssue({ code: 'custom', path: ['startMin'], message: 'futureStart' });
        }
      }
    });
}

export type CardioValidation =
  | { ok: true; entry: CardioEntry }
  | { ok: false; errors: Partial<Record<CardioField, CardioFormError>> };

/** Validates the form; errors are keyed by field with the first problem of each. */
export function validateCardioForm(
  input: CardioFormInput,
  ctx: { now: Date; today: string; timeZone: string },
): CardioValidation {
  const parsed = cardioEntrySchema(ctx).safeParse({
    activity: input.activity,
    date: input.date,
    startMin: input.startMin,
    duration: parseNumberInput(input.duration),
    distance: parseNumberInput(input.distance),
    // Incline only counts on foot; another activity ignores whatever the field held.
    incline: input.activity === 'walk' || input.activity === 'run' ? parseNumberInput(input.incline ?? '') : null,
    avgHr: parseNumberInput(input.avgHr),
    maxHr: parseNumberInput(input.maxHr),
    kcal: parseNumberInput(input.kcal),
    rpe: input.rpe,
    note: input.note.trim(),
  });
  if (!parsed.success) {
    const errors: Partial<Record<CardioField, CardioFormError>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as CardioField | undefined;
      if (!field || errors[field]) continue;
      errors[field] = isFormError(issue.message) ? issue.message : field === 'duration' ? 'durationRange' : 'dateRange';
    }
    return { ok: false, errors };
  }
  const v = parsed.data;
  const startAt = time.zonedTimeToUtc(v.date, v.startMin, ctx.timeZone);
  return {
    ok: true,
    entry: {
      activity: v.activity,
      date: v.date,
      startMin: v.startMin,
      durationMin: Math.round(v.duration),
      distanceM: v.distance != null ? Math.round(v.distance * 1000) : null,
      inclinePct: v.incline != null && v.incline > 0 ? Math.round(v.incline * 2) / 2 : null,
      avgHr: v.avgHr,
      maxHr: v.maxHr,
      kcal: v.kcal,
      kcalKind: v.kcal != null ? (input.kcalKind ?? 'active') : null,
      rpe: v.rpe,
      note: v.note === '' ? null : v.note,
      startAt,
      endAt: new Date(startAt.getTime() + Math.round(v.duration) * 60_000),
    },
  };
}

/**
 * Default start time while the user has not picked one: the session just ended, so
 * now − duration, rounded down to 5 minutes (never before midnight of the chosen day).
 */
export function defaultStartMin(nowMin: number, durationMin: number | null, isToday: boolean): number {
  if (!isToday) return 18 * 60;
  const d = durationMin != null && Number.isFinite(durationMin) && durationMin > 0 ? durationMin : 30;
  return Math.max(0, Math.floor((nowMin - d) / 5) * 5);
}
