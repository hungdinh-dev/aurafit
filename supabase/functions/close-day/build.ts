// Raw rows of a window (types.ts `WindowRows`) → the facts of one day. Pure: no queries and no
// points, so exported rows can be run through it and compared with what the app shows. The targets
// come from the same core functions as in the app.
import { type DayFacts, isWeighInDue, usualWakeMin } from '../../../packages/core/src/coach/dayFacts.ts';
import type { QuestCode } from '../../../packages/core/src/coach/quests.ts';
import type { StatCode } from '../../../packages/core/src/coach/types.ts';
import { recommendedSleepRange } from '../../../packages/core/src/health/sleep.ts';
import { waterTargetMl } from '../../../packages/core/src/health/water.ts';
import { weightTrend } from '../../../packages/core/src/health/weightTrend.ts';
import { bmr, safetyFloorKcal, validateBodyProfile } from '../../../packages/core/src/nutrition/energy.ts';
import { sumNutrients } from '../../../packages/core/src/nutrition/nutrients.ts';
import type { Sex } from '../../../packages/core/src/nutrition/types.ts';
import { ageOn } from '../../../packages/core/src/time/dates.ts';
import { type OverrideAction, type OverrideKind, resolveCalendar } from '../../../packages/core/src/workout/calendar.ts';
import type { SessionHandling } from '../../../packages/core/src/workout/sports.ts';
import { isTrainingDay, parseSurveyTraining } from '../../../packages/core/src/workout/trainingDay.ts';
import { dayWeightKg, DEVICE_SOURCES, latest, preferred } from '../_shared/samples.ts';
import { addDays, isoWeekday, localDateOf, localTimeOf, minutesOfDay, startOfIsoWeek } from '../_shared/time.ts';
import { asObject, toRecord } from './stored.ts';
import type { LoadedDay, WindowRows } from './types.ts';

/** Weigh-ins the weight trend is built from: older ones no longer move it. */
export const WEIGH_IN_DAYS = 180;
/** Nights looked back for the usual wake-up time. */
export const SUMMARY_DAYS = 14;
/** Birth date unknown: the sleep target of an adult, like the app. */
const DEFAULT_AGE = 30;

type Sample = WindowRows['health_samples'][number];

const sum = (xs: readonly Sample[]) => xs.reduce((a, s) => a + Number(s.value), 0);
const toMin = (t: string | null) => (t === null ? null : minutesOfDay(t));

function samplesOn(rows: WindowRows, date: string, type: string): Sample[] {
  return rows.health_samples.filter((s) => s.type === type && s.local_date === date);
}

interface Night { minutes: number; quality: number | null; wakeTime: string | null; bedtime: string }

function nightOf(rows: WindowRows, date: string): Night | null {
  const all = samplesOn(rows, date, 'sleep_session');
  const device = all.filter((s) => DEVICE_SOURCES.has(s.source));
  const newest = latest(all, (s) => s.created_at);
  // Saving a night again adds a row, so the newest manual one is the correction (the app shows it too).
  const parts = device.length > 0 ? device : newest ? [newest] : [];
  if (parts.length === 0) return null;
  const woke = latest(parts.filter((s) => s.end_at !== null), (s) => s.end_at as string);
  const slept = parts.reduce((a, s) => (Date.parse(s.start_at) < Date.parse(a.start_at) ? s : a));
  const quality = parts.map((s) => Number(asObject(s.metadata).quality)).find((q) => Number.isInteger(q) && q >= 1 && q <= 5);
  return {
    minutes: Math.round(sum(parts)),
    quality: quality ?? null,
    wakeTime: woke ? localTimeOf(new Date(woke.end_at as string), rows.timezone) : null,
    bedtime: localTimeOf(new Date(slept.start_at), rows.timezone),
  };
}

/** The target that was in force on `date`. */
function targetOn(rows: WindowRows, date: string): WindowRows['nutrition_targets'][number] | undefined {
  return rows.nutrition_targets
    .filter((t) => t.effective_from <= date)
    .sort((a, b) => a.effective_from.localeCompare(b.effective_from) || Date.parse(a.created_at) - Date.parse(b.created_at))
    .at(-1);
}

/** Safety floor (NUT-01) without a plan that states it: max(BMR, 1200 ♀ / 1500 ♂). */
function bodyFloor(profile: WindowRows['profiles'], date: string, weightKg: number | null): number {
  const sex: Sex | null = profile?.sex === 'male' || profile?.sex === 'female' ? profile.sex : null;
  const heightCm = Number(profile?.height_cm ?? 0);
  if (!profile?.birth_date || !heightCm || !weightKg) return safetyFloorKcal(0, sex);
  const body = { sex, ageYears: ageOn(profile.birth_date, date), heightCm, weightKg };
  return safetyFloorKcal(validateBodyProfile(body).length > 0 ? 0 : bmr(body), sex);
}

const ACTIONS = new Set<string>(['replace', 'shift', 'lighter', 'keep', 'move', 'swap', 'instead']);
const actionOf = (a: string) => (ACTIONS.has(a) ? a : 'keep');

/** Training of the day, its week and the day after, from the same calendar as the Train tab. */
function trainingOn(rows: WindowRows, date: string) {
  const completed = rows.workout_sessions.filter((w) => w.local_date === date && w.status === 'completed').length;
  const p = rows.programs;
  if (!p || p.started_on > date) return { completed, scheduled: 0, thisWeek: 0, tomorrow: false, rotation: false };
  // Rotation (WRK-15): no fixed weekdays – a trained day counts as scheduled + done.
  if (p.schedule_mode === 'rotation') {
    return { completed, scheduled: completed, thisWeek: p.days_per_week, tomorrow: false, rotation: true };
  }
  const monday = startOfIsoWeek(date);
  const sunday = addDays(monday, 6);
  const next = addDays(date, 1);
  const days = resolveCalendar({
    program: {
      startedOn: p.started_on,
      totalWeeks: p.total_weeks ?? 8,
      scheduleMode: 'weekday',
      daysPerWeek: p.days_per_week,
      nextRotationIndex: p.next_rotation_index,
      sessions: rows.planned_sessions.map((s) => ({
        id: s.id, name: s.name, weekNo: s.week_no, dayOfWeek: s.day_of_week, rotationIndex: s.rotation_index,
        isDeload: s.is_deload, focus: 'full',
      })),
    },
    from: monday,
    to: next > sunday ? next : sunday,
    today: date,
    done: [],
    // Sports, notes and intensity only label the calendar cards; the layout does not read them.
    overrides: rows.training_day_overrides.filter((o) => o.local_date >= p.started_on).map((o) => ({
      id: o.id, localDate: o.local_date, kind: o.kind as OverrideKind, action: actionOf(o.action) as OverrideAction,
      toDate: o.to_date, replacementSessionId: o.replacement_session_id,
      sport: null, minutes: null, intensity: null, batchId: null, note: null,
    })),
    recurring: rows.recurring_activities.map((r) => ({
      id: r.id, weekday: r.weekday, action: actionOf(r.action) as SessionHandling, startsOn: r.starts_on, endsOn: r.ends_on,
      sport: '', minutes: 0, intensity: 'moderate',
    })),
  });
  const has = (d: string) => days.some((x) => x.date === d && x.session !== null);
  return {
    completed,
    scheduled: has(date) ? 1 : 0,
    thisWeek: days.filter((x) => x.date <= sunday && x.session !== null).length,
    tomorrow: has(next),
    rotation: false,
  };
}

export function buildDay(rows: WindowRows, date: string): LoadedDay {
  const tz = rows.timezone;
  const isClosed = (d: string) => rows.daily_scores.some((s) => s.local_date === d);
  const storedRow = rows.daily_scores.find((s) => s.local_date === date);
  // A closed day keeps the plan it was closed with (core `withStoredPlan`).
  const plan = storedRow ? toRecord(storedRow).criteria : null;

  // ---- food
  const meals = rows.meal_entries.filter((m) => m.local_date === date && m.meal_items.length > 0);
  const food = sumNutrients(meals.flatMap((m) => m.meal_items));
  const breakfast = meals.filter((m) => m.meal_slot === 'breakfast').flatMap((m) => m.meal_items);
  const target = targetOn(rows, date);

  // ---- health
  const water = samplesOn(rows, date, 'water');
  const waterMl = Math.round(sum(water));
  // A glass logged the next morning is not "before 10:00", whatever its clock time.
  const early = water.filter((s) => {
    const at = new Date(s.start_at);
    return localDateOf(at, tz) === date && localTimeOf(at, tz) < '10:00';
  });
  const night = nightOf(rows, date);
  const wakeTimes: number[] = [];
  for (let i = 1; i <= SUMMARY_DAYS; i++) {
    const d = addDays(date, -i);
    // Inside the window the night is read again: it can have been logged late.
    const wake = d >= rows.from && isClosed(d)
      ? nightOf(rows, d)?.wakeTime
      : rows.daily_summaries.find((s) => s.local_date === d)?.wake_time;
    if (wake) wakeTimes.push(minutesOfDay(wake));
  }
  const steps = preferred(samplesOn(rows, date, 'steps'));
  const active = preferred(samplesOn(rows, date, 'active_energy'));
  const hr = preferred(samplesOn(rows, date, 'resting_hr'));

  // ---- weight
  const weightOn = (d: string) => dayWeightKg(samplesOn(rows, d, 'weight'));
  const weighIns = rows.health_samples.filter(
    (s) => s.type === 'weight' && s.local_date <= date && s.local_date >= addDays(date, -WEIGH_IN_DAYS));
  const trendKg = weightTrend(weighIns.map((s) => ({ date: s.local_date, weightKg: Number(s.value) })), { fillGaps: false })
    .at(-1)?.trendKg ?? null;
  const weightKg = weightOn(date);
  const before = (n: number) => (isClosed(addDays(date, -n)) ? { weightKg: weightOn(addDays(date, -n)) } : null);

  // ---- training
  const training = trainingOn(rows, date);
  const lastWeighIn = Number(latest(weighIns, (s) => s.start_at)?.value ?? 0);
  const planned = (plan?.workoutsScheduled ?? training.scheduled) > 0;
  const trainingDay = isTrainingDay({
    day: date,
    trained: training.completed > 0,
    // A program that starts later has nothing planned yet, like in the app. A day closed with a workout
    // on its plan keeps it, also when that program has ended since.
    program: rows.programs || planned ? { planned } : null,
    survey: parseSurveyTraining(rows.survey_responses?.answers),
  });

  // ---- tasks
  const activeTasks = rows.task_definitions.filter((t) => t.is_active);
  const due = activeTasks.filter(
    (t) => t.days_of_week.includes(isoWeekday(date)) && localDateOf(new Date(t.created_at), tz) <= date);
  const dueIds = new Set(due.map((t) => t.id));
  const checked = rows.task_logs.filter((l) => l.local_date === date && l.is_completed);
  const doneNow = checked.filter((l) => dueIds.has(l.task_id)).length;
  // A task switched off after the day was closed still counts there while its check mark exists.
  const tasksDone = plan ? Math.max(doneNow, Math.min(plan.tasksCompleted, checked.length)) : doneNow;

  // ---- workout records of the day
  const records = rows.personal_records.filter((r) => localDateOf(new Date(r.achieved_at), tz) === date);

  const planFloor = Number(asObject(target?.explanation).floorKcal);
  const freeDay = rows.free_days.find((f) => f.local_date === date)?.kind;
  const facts: DayFacts = {
    mealsLogged: meals.length,
    kcalIn: food.kcal,
    proteinG: food.protein_g,
    sugarG: food.sugar_g,
    target: target ? { kcal: Number(target.kcal), proteinG: Number(target.protein_g), sugarG: Number(target.sugar_g) } : null,
    kcalFloor: planFloor > 0 ? planFloor : bodyFloor(rows.profiles, date, trendKg),
    sleepMin: night?.minutes ?? null,
    sleepTargetMin: recommendedSleepRange(rows.profiles?.birth_date ? ageOn(rows.profiles.birth_date, date) : DEFAULT_AGE).minMin,
    wakeTimeMin: toMin(night?.wakeTime ?? null),
    usualWakeMin: usualWakeMin(wakeTimes),
    bedtimeMin: toMin(night?.bedtime ?? null),
    waterMl,
    waterTargetMl: lastWeighIn > 0 ? waterTargetMl({ weightKg: lastWeighIn, isTrainingDay: trainingDay }) : null,
    workouts: { scheduled: training.scheduled, completed: training.completed },
    tasks: { scheduled: due.length, completed: tasksDone },
    weighInDue: isWeighInDue([before(1), before(2)]),
    weighed: weightKg !== null,
  };

  return {
    localDate: date,
    facts,
    rotation: training.rotation,
    scheduledThisWeek: training.thisWeek,
    activeTasks: activeTasks.length,
    freeDayRequest: freeDay === 'quota' || freeDay === 'shield' ? freeDay : 'none',
    restMode: rows.rest_periods.some((r) => r.start_date <= date && r.end_date >= date),
    quests: rows.quests.filter((q) => q.local_date === date).map((q) => ({
      quest: {
        code: q.code as QuestCode,
        stat: (q.stat ?? 'diet_discipline') as StatCode,
        xpReward: q.xp_reward,
        params: Object.fromEntries(
          Object.entries(asObject(q.params)).filter((e): e is [string, number] => typeof e[1] === 'number'),
        ),
      },
      completed: q.completed_at !== null,
    })),
    questFacts: {
      breakfastProteinG: breakfast.length > 0 ? sumNutrients(breakfast).protein_g : null,
      waterMlBefore10: Math.round(sum(early)),
      steps: steps.length > 0 ? Math.round(sum(steps)) : null,
    },
    newPrs: records.filter((r) => r.kind !== 'progression_level' && !r.is_first).length,
    calisthenicsLevelUps: records.filter((r) => r.kind === 'progression_level').length,
    tomorrow: {
      workoutScheduled: training.tomorrow,
      tasksScheduled: activeTasks.some((t) => t.days_of_week.includes(isoWeekday(addDays(date, 1)))),
      weighInDue: isWeighInDue([{ weightKg }, before(1)]),
    },
    summary: {
      kcal_in: food.kcal,
      protein_g: food.protein_g,
      carb_g: food.carb_g,
      fat_g: food.fat_g,
      sugar_g: food.sugar_g,
      kcal_target: target ? Number(target.kcal) : null,
      water_ml: waterMl,
      sleep_min: night?.minutes ?? null,
      sleep_quality: night?.quality ?? null,
      wake_time: night?.wakeTime ?? null,
      steps: steps.length > 0 ? Math.round(sum(steps)) : null,
      active_kcal: active.length > 0 ? Math.round(sum(active)) : null,
      resting_hr: hr.length > 0 ? Math.round(sum(hr) / hr.length) : null,
      weight_kg: weightKg,
      weight_trend_kg: trendKg,
    },
  };
}
