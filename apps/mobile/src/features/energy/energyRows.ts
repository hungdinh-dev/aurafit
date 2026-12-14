/**
 * Day energy rows (HLT-08 BR-4 → BR-8): pure assembly of the data the energy hooks read. Every
 * formula lives in `@aurafit/core` (`health.cardioSessionEnergy` / `sessionEnergy`,
 * `nutrition.dayActiveKcal`, `usualActivityKcal`, `activityBonus`, `dayEnergy`); this file only
 * groups rows by day, picks the target in force and chooses which days feed the "usual day".
 * No React, no I/O – tested in `__tests__/energyRows.test.ts`.
 */
import { health, nutrition, time } from '@aurafit/core';

type LocalDate = time.LocalDate;

/** One logged or recorded session of a day, as the energy views show it (FR-1). */
export type EnergySession = {
  id: string;
  /** cardio = logged by hand · gym = a finished weights session · device = recorded by a watch / app. */
  source: 'cardio' | 'gym' | 'device';
  /** A cardio activity (`health.CardioActivity`) or 'gym'. */
  activity: string;
  /** Minutes since local midnight; `endMin` exclusive (may pass 1440 after midnight). */
  startMin: number | null;
  endMin: number | null;
  netKcal: number;
  lowKcal: number;
  highKcal: number;
  method: 'device' | 'speed' | 'hr' | 'table';
};

export type DayEnergyRow = {
  day: LocalDate;
  /** TDEE in force that day (nutrition_targets history). */
  tdeeKcal: number | null;
  /** Plan kcal target that day, WITHOUT the bonus. */
  planTargetKcal: number | null;
  /** A(d), BR-4: device all-day + non-overlapping manual sessions, else Σ net of the sessions. */
  activeKcal: number;
  /** A device all-day active-energy number is in `activeKcal` (it then holds the day's steps). */
  device: boolean;
  /** BR-5. */
  usual: nutrition.UsualActivity;
  /** BR-6 (bonusKcal 0 when the setting is off). */
  bonus: nutrition.ActivityBonus;
  intakeKcal: number;
  /** Any meal logged that day. */
  logged: boolean;
  /** BR-7 / BR-8; null when the TDEE or the plan target is unknown. */
  energy: nutrition.DayEnergy | null;
};

/** Body data for the session estimates (current values; see `useEnergyBody`). */
export type EnergyBody = {
  weightKg: number | null;
  /** Mifflin BMR (kcal/day). Without it no session energy can be estimated. */
  bmrKcal: number | null;
  age: number | null;
  /** Latest resting heart rate (bpm) – enables the heart-rate method. */
  restHr: number | null;
  /** HRmax in use (override or Tanaka). */
  hrMax: number | null;
  /** Onboarding activity factor (device fallback of the usual day). */
  activityFactor: number | null;
};

/** A `nutrition_targets` row reduced to what the day needs. */
export type TargetRowLite = {
  effectiveFrom: LocalDate;
  createdAt: string;
  kcal: number;
  tdeeKcal: number | null;
};

/** A finished weights session (`workout_sessions`). */
export type GymSessionRow = {
  id: string;
  localDate: LocalDate;
  startedAt: string;
  endedAt: string | null;
};

/** Training schedule from the survey (`survey_responses.answers.training`). */
export type SurveyTraining = { kinds: string[]; days: number[] };

/** Active program (`programs`, status active). */
export type PlannedProgram = { daysPerWeek: number; sessionMinutes: number | null };

/** Same limits as the cardio log (DB: 0 < duration ≤ 1440 min). */
const MAX_SESSION_MIN = 1440;
/** Program generator default when `programs.session_minutes` is empty (core workout generator). */
export const DEFAULT_SESSION_MIN = 60;

const isPositive = (x: number | null | undefined): x is number => x != null && Number.isFinite(x) && x > 0;

// ---------------------------------------------------------------------------------------------
// Body

const isActivityLevel = (v: unknown): v is nutrition.ActivityLevel =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(nutrition.ACTIVITY_FACTORS, v);
const isSex = (v: unknown): v is nutrition.Sex => v === 'male' || v === 'female';

/**
 * Body data from profile + latest weight + the current target's explanation. BMR = Mifflin from
 * the profile and the latest weight (BR-1), rounded; with an incomplete profile, the BMR the
 * current target was built with. Activity factor from the profile level, else from the target.
 */
export function energyBodyFrom(input: {
  profile: { sex: string | null; birth_date: string | null; height_cm: number | null; activity_level: string | null } | null;
  weightKg: number | null;
  /** Parsed `nutrition_targets.explanation` of the current target. */
  explanation: { bmrKcal?: number; activityFactor?: number };
  today: LocalDate;
  restHr: number | null;
  hrMax: number | null;
}): EnergyBody {
  const p = input.profile;
  const x = input.explanation;
  const age = p?.birth_date && time.isValidLocalDate(p.birth_date) ? time.ageOn(p.birth_date, input.today) : null;
  const height = p?.height_cm != null ? Number(p.height_cm) : null;
  const weight = isPositive(input.weightKg) ? input.weightKg : null;
  let bmrKcal: number | null = null;
  if (age != null && height != null && weight != null) {
    try {
      bmrKcal = Math.round(nutrition.bmr({ sex: isSex(p?.sex) ? p.sex : null, ageYears: age, heightCm: height, weightKg: weight }));
    } catch {
      bmrKcal = null;
    }
  }
  if (!isPositive(bmrKcal) && isPositive(x.bmrKcal)) bmrKcal = Math.round(x.bmrKcal);
  const activityFactor = isActivityLevel(p?.activity_level)
    ? nutrition.ACTIVITY_FACTORS[p.activity_level]
    : isPositive(x.activityFactor)
      ? x.activityFactor
      : null;
  return {
    weightKg: weight,
    bmrKcal: isPositive(bmrKcal) ? bmrKcal : null,
    age,
    restHr: isPositive(input.restHr) ? input.restHr : null,
    hrMax: isPositive(input.hrMax) ? input.hrMax : null,
    activityFactor,
  };
}

// ---------------------------------------------------------------------------------------------
// Targets

/**
 * The target row in force on `day`: the latest `effective_from` ≤ day, the newest row of that
 * date winning (same order as `useCurrentTargets`). `null` before the first row.
 */
export function targetOn(rows: readonly TargetRowLite[], day: LocalDate): TargetRowLite | null {
  let best: TargetRowLite | null = null;
  for (const r of rows) {
    if (time.compareDates(r.effectiveFrom, day) > 0) continue;
    if (
      !best ||
      time.compareDates(r.effectiveFrom, best.effectiveFrom) > 0 ||
      (r.effectiveFrom === best.effectiveFrom && r.createdAt > best.createdAt)
    ) {
      best = r;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------------
// Sessions

const minuteOfDay = (iso: string | null | undefined, timeZone: string): number | null => {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? time.localMinutesOfDay(new Date(ms), timeZone) : null;
};

const bodyFor = (body: EnergyBody): health.SessionBody | null =>
  isPositive(body.bmrKcal)
    ? { weightKg: body.weightKg, bmrKcal: body.bmrKcal, age: body.age, restHr: body.restHr, hrMax: body.hrMax }
    : null;

const fromEnergy = (
  e: health.SessionEnergy,
  base: Pick<EnergySession, 'id' | 'source' | 'activity' | 'startMin'>,
  durationMin: number,
): EnergySession => ({
  ...base,
  endMin: base.startMin === null ? null : base.startMin + Math.round(durationMin),
  netKcal: e.netKcal,
  lowKcal: e.lowKcal,
  highKcal: e.highKcal,
  method: e.method,
});

/**
 * A stored cardio session as an energy session: manual rows are 'cardio', rows from a device
 * source are 'device'. `null` without a BMR, or without entered kcal and without weight.
 */
export function cardioEnergySession(s: health.CardioSession, body: EnergyBody, timeZone: string): EnergySession | null {
  const b = bodyFor(body);
  if (!b || !(s.durationMin > 0)) return null;
  const e = health.cardioSessionEnergy(s, b);
  if (!e) return null;
  const source = (s.source ?? 'manual') === 'manual' ? 'cardio' : 'device';
  const id = s.id ?? `${s.localDate}-${s.startAt ?? ''}-${s.activity}`;
  return fromEnergy(e, { id, source, activity: s.activity, startMin: minuteOfDay(s.startAt, timeZone) }, s.durationMin);
}

/** Whole minutes between start and end of a weights session; `null` without an end or outside 1–1440. */
export function gymDurationMin(startedAt: string, endedAt: string | null): number | null {
  if (!endedAt) return null;
  const min = Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 60_000);
  return Number.isFinite(min) && min >= 1 && min <= MAX_SESSION_MIN ? min : null;
}

/**
 * A finished weights session (FR-3): `health.sessionEnergy` with activity 'gym' over its duration,
 * light level unless told otherwise. `null` without a BMR / weight or a usable duration.
 */
export function gymEnergySession(
  w: GymSessionRow,
  body: EnergyBody,
  timeZone: string,
  gymLevel: health.GymLevel = 'light',
): EnergySession | null {
  const durationMin = gymDurationMin(w.startedAt, w.endedAt);
  if (durationMin === null || !isPositive(body.bmrKcal) || !isPositive(body.weightKg)) return null;
  const e = health.sessionEnergy({
    activity: 'gym',
    gymLevel,
    durationMin,
    weightKg: body.weightKg,
    bmrKcal: body.bmrKcal,
  });
  return fromEnergy(e, { id: w.id, source: 'gym', activity: 'gym', startMin: minuteOfDay(w.startedAt, timeZone) }, durationMin);
}

/** Sessions grouped by local date, each day sorted by start (untimed last). */
export function groupSessions(
  items: readonly { day: LocalDate; session: EnergySession }[],
): Map<LocalDate, EnergySession[]> {
  const out = new Map<LocalDate, EnergySession[]>();
  for (const { day, session } of items) {
    const list = out.get(day);
    if (list) list.push(session);
    else out.set(day, [session]);
  }
  for (const list of out.values()) list.sort((a, b) => (a.startMin ?? Infinity) - (b.startMin ?? Infinity));
  return out;
}

// ---------------------------------------------------------------------------------------------
// Device all-day active energy

/**
 * Device all-day active kcal per date: the closed day's `daily_summaries.active_kcal`, and for
 * the days in `raw` (today / yesterday, not closed yet) the preferred source's samples summed.
 */
export function deviceActiveByDay(
  summaries: readonly { local_date: LocalDate; active_kcal: number | null }[],
  raw: readonly health.HealthSample[],
): Map<LocalDate, number> {
  const out = new Map<LocalDate, number>();
  for (const s of summaries) {
    if (s.active_kcal != null && Number.isFinite(s.active_kcal) && s.active_kcal >= 0) out.set(s.local_date, s.active_kcal);
  }
  const sums = new Map<LocalDate, number>();
  for (const s of health.selectPreferredSamples(raw.filter((r) => r.type === 'active_energy' && health.isDeviceSource(r.source)))) {
    const v = Number(s.value);
    if (Number.isFinite(v) && v >= 0) sums.set(s.local_date, (sums.get(s.local_date) ?? 0) + v);
  }
  for (const [day, kcal] of sums) out.set(day, Math.round(kcal));
  return out;
}

// ---------------------------------------------------------------------------------------------
// A(d)

/**
 * Activity kcal of a day (BR-4) through `nutrition.dayActiveKcal`. With a device all-day number,
 * manual and weights sessions only add when no device session overlaps them. Without one, device
 * sessions (when there are any) stand in for the device number, so a session logged by hand and
 * also recorded by the watch still counts once. An untimed manual session cannot overlap and counts.
 */
export function dayActivity(input: { sessions: readonly EnergySession[]; deviceActiveKcal: number | null }): number {
  const device = input.sessions.filter((s) => s.source === 'device');
  const manual = input.sessions.filter((s) => s.source !== 'device');
  const timed = (s: EnergySession) => ({ startMin: s.startMin ?? -1, endMin: s.endMin ?? -1 });
  const deviceKcal =
    input.deviceActiveKcal !== null && Number.isFinite(input.deviceActiveKcal)
      ? input.deviceActiveKcal
      : device.length > 0
        ? device.reduce((sum, s) => sum + Math.max(0, s.netKcal), 0)
        : null;
  return nutrition.dayActiveKcal({
    deviceActiveKcal: deviceKcal,
    manualSessions: manual.map((s) => ({ ...timed(s), netKcal: s.netKcal })),
    deviceSessions: device.filter((s) => s.startMin !== null && s.endMin !== null).map(timed),
  });
}

// ---------------------------------------------------------------------------------------------
// Planned week (usual-day fallback before 14 days of manual logs)

/** `survey_responses.answers` → its training answer, or null. */
export function parseSurveyTraining(answers: unknown): SurveyTraining | null {
  if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) return null;
  const t = (answers as Record<string, unknown>)['training'];
  if (typeof t !== 'object' || t === null || Array.isArray(t)) return null;
  const rec = t as Record<string, unknown>;
  const kinds = Array.isArray(rec['kinds']) ? rec['kinds'].filter((k): k is string => typeof k === 'string') : [];
  const days = Array.isArray(rec['days'])
    ? [...new Set(rec['days'].filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7))]
    : [];
  return { kinds, days };
}

/**
 * The planned training week (BR-5 manual fallback): the active program's sessions (light weights,
 * `session_minutes` or 60 min), else the survey's training days at 60 min each – weights when
 * "gym" was picked, the table's moderate "other" for cardio / sports only; yoga or "none" only
 * plan nothing. Empty without a BMR and weight (no estimate possible).
 */
export function plannedWeekSessions(input: {
  program: PlannedProgram | null;
  survey: SurveyTraining | null;
  body: EnergyBody;
}): health.SessionEnergyInput[] {
  const { bmrKcal, weightKg } = input.body;
  if (!isPositive(bmrKcal) || !isPositive(weightKg)) return [];
  const session = (activity: health.SessionActivity, durationMin: number): health.SessionEnergyInput => ({
    activity,
    durationMin,
    weightKg,
    bmrKcal,
    ...(activity === 'gym' ? { gymLevel: 'light' as const } : null),
  });
  const p = input.program;
  if (p && p.daysPerWeek > 0) {
    const minutes = isPositive(p.sessionMinutes) ? p.sessionMinutes : DEFAULT_SESSION_MIN;
    return Array.from({ length: Math.min(7, Math.round(p.daysPerWeek)) }, () => session('gym', minutes));
  }
  const s = input.survey;
  if (!s || s.days.length === 0 || s.kinds.includes('none')) return [];
  const activity: health.SessionActivity | null = s.kinds.includes('gym')
    ? 'gym'
    : s.kinds.includes('cardio') || s.kinds.includes('sports')
      ? 'other'
      : null;
  if (!activity) return [];
  return s.days.slice(0, 7).map(() => session(activity, DEFAULT_SESSION_MIN));
}

// ---------------------------------------------------------------------------------------------
// Rows

export type EnergyRowsInput = {
  from: LocalDate;
  to: LocalDate;
  /** Sessions per date over [from − 28, to] (the usual day needs the 28 days before each row). */
  sessionsByDay: ReadonlyMap<LocalDate, readonly EnergySession[]>;
  /** Device all-day active kcal per date over the same window. */
  deviceActiveByDay: ReadonlyMap<LocalDate, number>;
  /** kcal eaten per date; a date present = at least one meal logged. */
  intakeByDay: Readonly<Record<string, number>>;
  targets: readonly TargetRowLite[];
  /** FR-7 setting. */
  enabled: boolean;
  body: EnergyBody;
  /** Planned week for the manual fallback (see {@link plannedWeekSessions}). */
  plannedWeek: readonly health.SessionEnergyInput[];
};

/**
 * One row per date in [from, to], ascending (empty when to < from).
 * Usual day (BR-5), same source as the row's day: a day with a device all-day number compares
 * with the window's device days (fallback (factor − 1.1) × BMR); otherwise with the window's
 * manual days that have data – a meal or a session logged, A = Σ net (0 on a rest day) –
 * falling back to the planned week ÷ 7.
 */
export function buildEnergyRows(input: EnergyRowsInput): DayEnergyRow[] {
  if (time.compareDates(input.to, input.from) < 0) return [];
  const windowStart = time.addDays(input.from, -nutrition.USUAL_ACTIVITY_WINDOW_DAYS);
  const all = time.datesBetween(windowStart, input.to);

  const activity = new Map<LocalDate, { activeKcal: number; device: boolean; hasData: boolean }>();
  for (const day of all) {
    const sessions = input.sessionsByDay.get(day) ?? [];
    const deviceKcal = input.deviceActiveByDay.get(day) ?? null;
    activity.set(day, {
      activeKcal: dayActivity({ sessions, deviceActiveKcal: deviceKcal }),
      device: deviceKcal !== null,
      hasData: deviceKcal !== null || sessions.length > 0 || input.intakeByDay[day] !== undefined,
    });
  }

  const { bmrKcal, activityFactor } = input.body;
  const deviceFallback = isPositive(bmrKcal) && isPositive(activityFactor) ? nutrition.deviceUsualFallbackKcal(bmrKcal, activityFactor) : 0;
  let manualFallback = 0;
  try {
    manualFallback = input.plannedWeek.length > 0 ? nutrition.plannedUsualKcal(input.plannedWeek) : 0;
  } catch {
    manualFallback = 0;
  }

  return time.datesBetween(input.from, input.to).map((day): DayEnergyRow => {
    const a = activity.get(day)!;
    const windowDays: { date: LocalDate; activeKcal: number }[] = [];
    for (const date of time.datesBetween(time.addDays(day, -nutrition.USUAL_ACTIVITY_WINDOW_DAYS), time.addDays(day, -1))) {
      const w = activity.get(date);
      if (w && w.hasData && w.device === a.device) windowDays.push({ date, activeKcal: w.activeKcal });
    }
    const usual = nutrition.usualActivityKcal({
      days: windowDays,
      today: day,
      fallbackKcal: a.device ? deviceFallback : manualFallback,
    });
    const bonus = nutrition.activityBonus({ activeKcal: a.activeKcal, usualKcal: usual.usualKcal, enabled: input.enabled });
    const target = targetOn(input.targets, day);
    const intake = input.intakeByDay[day];
    const logged = intake !== undefined;
    const intakeKcal = logged && Number.isFinite(intake) ? Math.round(intake) : 0;
    const tdeeKcal = target?.tdeeKcal ?? null;
    const planTargetKcal = target ? target.kcal : null;
    return {
      day,
      tdeeKcal,
      planTargetKcal,
      activeKcal: a.activeKcal,
      device: a.device,
      usual,
      bonus,
      intakeKcal,
      logged,
      energy:
        tdeeKcal !== null && planTargetKcal !== null
          ? nutrition.dayEnergy({ tdeeKcal, planTargetKcal, bonusKcal: bonus.bonusKcal, intakeKcal, logged })
          : null,
    };
  });
}
