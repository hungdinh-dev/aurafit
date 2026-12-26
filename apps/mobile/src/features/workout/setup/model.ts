/**
 * Thiết lập lịch (WRK-40): turns the setup draft plus what the account already has (active program,
 * survey days, usual training time) into the sessions of step 1, the week of step 2 and the program
 * saved in step 3. Pure – tested in `__tests__/setupModel.test.ts`.
 */
import { time, workout } from '@aurafit/core';

import type { ActiveProgram, LeadSession, PlanSession } from '../api';
import { clockToMin, minToClock } from '../calendar/timeGrid';
import { newPlannedExercise, programWeekdays, scheduleSlots } from '../schedule';
import { focusTag, splitTag, type SplitTag } from '../split';

/** `own` – the sessions of step 1; `suggested` – AuraFit's program for the chosen days. */
export type ProgramSource = 'own' | 'suggested';

/** `nextWeek` – this week keeps the current schedule, the new one starts on Monday. */
export type SetupStart = 'today' | 'nextWeek';

/** What the user changed; null / missing = follow the account's data. */
export interface SetupDraft {
  /** Session types next to the five basic ones; null = those of the current program. */
  extras: workout.PersonalSplit[] | null;
  sessions: Partial<Record<workout.PersonalSplit, workout.PlannedExercise[]>>;
  /** Training weekdays (1 = Monday … 7 = Sunday). */
  weekdays: number[] | null;
  source: ProgramSource | null;
  /** Session picked for a weekday (own program). */
  assign: Partial<Record<number, workout.PersonalSplit>>;
  /** Start time for every day, minutes after midnight. */
  startMin: number | null;
  /** Start time of single weekdays. */
  dayStart: Partial<Record<number, number>>;
  /** Length of the training window. */
  windowMin: number | null;
  remind: boolean | null;
  start: SetupStart | null;
}

export const EMPTY_DRAFT: SetupDraft = {
  extras: null,
  sessions: {},
  weekdays: null,
  source: null,
  assign: {},
  startMin: null,
  dayStart: {},
  windowMin: null,
  remind: null,
  start: null,
};

export const DEFAULT_START_MIN = 18 * 60;
export const DEFAULT_WINDOW_MIN = 60;
export const WINDOW_OPTIONS = [45, 60, 75, 90, 120] as const;
export const REMIND_MIN = 30;

export interface SetupAccount {
  program: ActiveProgram | null;
  surveyDays: readonly number[];
  equipment: readonly workout.EquipmentCode[];
  goal: workout.GoalType;
  level: workout.ExperienceLevel | null;
  /** Usual start of past workouts, null when unknown. */
  usualStart: number | null;
  today: string;
}

/** Where a session's exercises come from: edited here, the current program, or AuraFit's template. */
export type SessionOrigin = 'edited' | 'program' | 'suggested';

export interface SetupSession {
  split: workout.PersonalSplit;
  origin: SessionOrigin;
  exercises: workout.PlannedExercise[];
}

const renumber = (list: readonly workout.PlannedExercise[]) => list.map((e, i) => ({ ...e, sortOrder: i + 1 }));
/** Extras are never trained (`draftFromPlanned` skips them), so the setup leaves them out. */
const trained = (list: readonly workout.PlannedExercise[]) => renumber(list.filter((e) => !e.isExtra));

/** AuraFit's exercises for the five basic sessions, without loads. */
function suggestedSessions(a: SetupAccount): Partial<Record<workout.PersonalSplit, workout.PlannedExercise[]>> {
  const week = workout.generateProgram({
    goal: a.goal,
    level: a.level ?? 'intermediate',
    daysPerWeek: 5,
    availableEquipment: a.equipment,
    templateSlug: 'ppl_upper_lower',
  }).weeks[0]!;
  return Object.fromEntries(
    workout.BASE_SPLITS.map((split) => [split, trained(week.sessions.find((s) => s.code === split)?.exercises ?? [])] as const)
  );
}

const isExtraSplit = (tag: SplitTag) => (workout.EXTRA_SPLITS as readonly string[]).includes(tag);

/**
 * Step 1: the five basic sessions and the added ones (Full Body, Chest …), each edited here › in the
 * current program › AuraFit's.
 */
export function setupSessions(draft: SetupDraft, a: SetupAccount): SetupSession[] {
  const fromProgram = new Map<string, workout.PlannedExercise[]>();
  for (const slot of a.program ? scheduleSlots(a.program, a.today) : []) {
    if (!slot.session || !a.program) continue;
    const tag = splitTag(slot.session, a.program.split);
    const exercises = trained(slot.session.exercises);
    if (exercises.length > 0 && !fromProgram.has(tag)) fromProgram.set(tag, exercises);
  }
  const suggested = suggestedSessions(a);
  const extras = new Set<string>(draft.extras ?? [...fromProgram.keys()].filter((t) => isExtraSplit(t as SplitTag)));
  return workout.PERSONAL_SPLITS.filter((split) => !isExtraSplit(split) || extras.has(split)).map((split): SetupSession => {
    const edited = draft.sessions[split];
    if (edited) return { split, origin: 'edited', exercises: edited };
    const planned = fromProgram.get(split);
    if (planned) return { split, origin: 'program', exercises: planned };
    return { split, origin: 'suggested', exercises: suggested[split] ?? workout.composeSession(split, a.equipment).map((slug, i) => newPlannedExercise(slug, i + 1)) };
  });
}

/** Fixed loads set in step 1, by exercise. */
export function fixedLoads(sessions: readonly SetupSession[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of sessions.flatMap((s) => s.exercises)) if (e.targetLoadKg !== null) out[e.exerciseSlug] = e.targetLoadKg;
  return out;
}

export interface SetupDay {
  dayOfWeek: number;
  tag: SplitTag;
  /** Session of step 1 on that day; null for AuraFit's program. */
  split: workout.PersonalSplit | null;
  exercises: workout.PlannedExercise[];
  minutes: number;
  startMin: number;
  /** This weekday has its own start time. */
  ownStart: boolean;
}

export interface SetupPlan {
  weekdays: number[];
  source: ProgramSource;
  /** AuraFit's program for these days (also shown while the own program is chosen). */
  suggestion: workout.WeekSuggestion;
  days: SetupDay[];
  program: workout.ProgramDraft;
  startMin: number;
  windowMin: number;
  remind: boolean;
  start: SetupStart;
  /** First day of the new schedule. */
  startsOn: string;
}

/** The value used most often; the earlier one on a tie. */
function mostCommon(values: readonly number[]): number | null {
  const count = new Map<number, number>();
  for (const v of values) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0]?.[0] ?? null;
}

export const nextMonday = (today: string) => time.addDays(time.startOfWeek(today), 7);

/** Mid-week with a running program: finish the week first. */
function defaultStart(a: Pick<SetupAccount, 'program' | 'today'>): SetupStart {
  const running = a.program !== null && workout.programEnd(a.program) >= a.today;
  return running && time.isoWeekday(a.today) !== 1 ? 'nextWeek' : 'today';
}

/** Training days before any change here: the current program's, else the survey's, else 3 days. */
export function defaultDays(a: Pick<SetupAccount, 'program' | 'surveyDays' | 'today'>): number[] {
  const current = a.program ? programWeekdays(a.program, a.today) : [];
  if (current.length > 0) return current;
  return a.surveyDays.length > 0 ? workout.normalizeWeekdays(a.surveyDays) : workout.defaultWeekdays(3);
}

/** Steps 2 and 3: the week and the program for the current choices. */
export function resolveSetup(draft: SetupDraft, sessions: readonly SetupSession[], a: SetupAccount): SetupPlan {
  const weekdays = workout.normalizeWeekdays(draft.weekdays ?? defaultDays(a));
  const ownProgram = a.program?.generatorVersion === workout.PERSONAL_VERSION;
  const source: ProgramSource = draft.source ?? (ownProgram || (draft.extras?.length ?? 0) > 0 || sessions.some((s) => s.origin === 'edited') ? 'own' : 'suggested');
  const suggestion = workout.suggestWeek({ weekdays, availableEquipment: a.equipment });
  const windowMin = draft.windowMin ?? a.program?.sessionMinutes ?? DEFAULT_WINDOW_MIN;

  // Times of the current program by weekday, until a common time is chosen here.
  const slots = a.program?.scheduleMode === 'weekday' ? scheduleSlots(a.program, a.today) : [];
  const programStart = new Map(
    slots.flatMap((s) => {
      const min = clockToMin(s.session?.startTime);
      return s.dayOfWeek !== null && min !== null ? [[s.dayOfWeek, min] as const] : [];
    })
  );
  const startMin = draft.startMin ?? mostCommon([...programStart.values()]) ?? a.usualStart ?? DEFAULT_START_MIN;
  const startOf = (day: number) => draft.dayStart[day] ?? (draft.startMin === null ? programStart.get(day) : undefined) ?? startMin;
  const remind =
    draft.remind ?? (programStart.size > 0 ? slots.some((s) => s.session?.startTime && s.session.remindBeforeMin !== null) : true);
  const toDay = (dayOfWeek: number, tag: SplitTag, split: workout.PersonalSplit | null, exercises: workout.PlannedExercise[]): SetupDay => ({
    dayOfWeek,
    tag,
    split,
    exercises,
    minutes: workout.estimateSessionMinutes(exercises),
    startMin: startOf(dayOfWeek),
    ownStart: draft.dayStart[dayOfWeek] !== undefined || startOf(dayOfWeek) !== startMin,
  });
  const start = draft.start ?? defaultStart(a);
  const startsOn = start === 'nextWeek' ? nextMonday(a.today) : a.today;
  const common = { weekdays, source, suggestion, startMin, windowMin, remind, start, startsOn };

  if (source === 'suggested') {
    const loads = fixedLoads(sessions);
    const generated = workout.generateProgram({
      goal: a.goal,
      level: a.level ?? workout.getTemplate(suggestion.templateSlug).level,
      daysPerWeek: suggestion.weekdays.length,
      sessionMinutes: windowMin,
      availableEquipment: a.equipment,
      templateSlug: suggestion.templateSlug,
      scheduleMode: 'weekday',
      weekdays: suggestion.weekdays,
    });
    const program: workout.ProgramDraft = {
      ...generated,
      weeks: generated.weeks.map((w) => ({
        ...w,
        sessions: w.sessions.map((s) => ({ ...s, exercises: workout.fillLoads(trained(s.exercises), loads) })),
      })),
    };
    const days = program.weeks[0]!.sessions.flatMap((s) => {
      const focus = suggestion.days.find((d) => d.dayOfWeek === s.dayOfWeek)?.focus;
      return s.dayOfWeek !== null && focus ? [toDay(s.dayOfWeek, focusTag(focus), null, s.exercises)] : [];
    });
    return { ...common, days, program };
  }

  // Own program: the current week's sessions while the days are unchanged, else the default layout.
  const byLayout = workout.layoutPersonalWeek(weekdays);
  const current = new Map(
    slots.flatMap((s) => (s.dayOfWeek !== null && s.session && a.program ? [[s.dayOfWeek, splitTag(s.session, a.program.split)] as const] : []))
  );
  const has = (split: SplitTag | null | undefined): split is workout.PersonalSplit => sessions.some((s) => s.split === split);
  const keepCurrent = workout.sameWeekdays([...current.keys()], weekdays) && [...current.values()].every(has);
  const days = weekdays.map((d) => {
    const picked = draft.assign[d];
    const currentTag = current.get(d);
    const split = has(picked) ? picked : keepCurrent && has(currentTag) ? currentTag : byLayout[d]!;
    return toDay(d, split, split, sessions.find((s) => s.split === split)?.exercises ?? []);
  });
  const program = workout.buildPersonalProgram({
    goal: a.goal,
    sessionMinutes: windowMin,
    days: days.map((d) => ({ dayOfWeek: d.dayOfWeek, split: d.split!, exercises: d.exercises })),
  });
  return { ...common, days, program };
}

/** Start time and reminder saved for each weekday. */
export function startTimes(plan: Pick<SetupPlan, 'days' | 'remind'>): Record<number, { startTime: string; remindBeforeMin: number | null }> {
  return Object.fromEntries(
    plan.days.map((d) => [d.dayOfWeek, { startTime: minToClock(d.startMin), remindBeforeMin: plan.remind ? REMIND_MIN : null }] as const)
  );
}

/**
 * Changes to lay the current week with before copying it. The saved changes apply to the copy again,
 * which does nothing for a session already skipped or moved, but would undo a swap.
 */
export function overridesForLead(overrides: readonly workout.CalendarOverride[], today: string): workout.CalendarOverride[] {
  const monday = time.startOfWeek(today);
  return overrides.filter((o) => o.action !== 'swap' || o.localDate < monday);
}

/** This week's sessions (Monday … Sunday, laid out with `overridesForLead`), to keep when starting next week. */
export function leadSessions(week: readonly workout.CalendarDay[], sessionById: ReadonlyMap<string, PlanSession>): LeadSession[] {
  return week.flatMap((d) => {
    const s = d.session ? sessionById.get(d.session.id) : undefined;
    if (!s) return [];
    const { name, isDeload, exercises, startTime, remindBeforeMin } = s;
    return [{ dayOfWeek: time.isoWeekday(d.date), name, isDeload, exercises, startTime, remindBeforeMin }];
  });
}

/** The program as it will be read back after saving, for the preview calendar of step 3. */
export function previewProgram(
  plan: SetupPlan,
  today: string,
  sessionName: (rotationIndex: number) => string,
  lead: readonly LeadSession[] | null = null
): ActiveProgram {
  const shift = lead ? 1 : 0;
  const times = startTimes(plan);
  const sessions: PlanSession[] = plan.program.weeks.flatMap((w) =>
    w.sessions.map((s) => ({
      id: `draft-${s.weekNo}-${s.sessionNo}`,
      weekNo: s.weekNo + shift,
      dayOfWeek: s.dayOfWeek,
      name: sessionName(s.rotationIndex),
      isDeload: s.isDeload,
      rotationIndex: s.rotationIndex,
      startTime: s.dayOfWeek === null ? null : (times[s.dayOfWeek]?.startTime ?? null),
      remindBeforeMin: s.dayOfWeek === null ? null : (times[s.dayOfWeek]?.remindBeforeMin ?? null),
      exercises: s.exercises,
    }))
  );
  return {
    id: 'draft',
    split: plan.program.split,
    daysPerWeek: plan.program.daysPerWeek,
    totalWeeks: plan.program.totalWeeks + shift,
    startedOn: lead ? time.startOfWeek(today) : today,
    scheduleMode: 'weekday',
    nextRotationIndex: 0,
    generatorVersion: plan.program.generatorVersion,
    sessionMinutes: plan.program.sessionMinutes,
    sessions: [
      ...(lead ?? []).map((s) => ({ ...s, id: `draft-lead-${s.dayOfWeek}`, weekNo: 1, rotationIndex: null })),
      ...sessions,
    ],
  };
}

/** What still needs attention before using the schedule. */
export interface SetupChecks {
  /** Days whose session has no exercises (own program). */
  emptyDays: SetupDay[];
  /** Exercises without a fixed load, each counted once. */
  noLoad: number;
  /** Days longer than the training window. */
  tooLong: SetupDay[];
}

export function checkSetup(plan: SetupPlan): SetupChecks {
  const seen = new Map(plan.days.flatMap((d) => d.exercises.map((e) => [e.exerciseSlug, e] as const)));
  return {
    emptyDays: plan.days.filter((d) => d.exercises.length === 0),
    noLoad: workout.missingLoads([...seen.values()]),
    tooLong: plan.days.filter((d) => d.minutes > plan.windowMin),
  };
}
