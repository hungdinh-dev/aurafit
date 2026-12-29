/** Words of step 4 "Tuần tới đổi gì?" with its calorie card, and of the summary (HLT-07). Pure, tested. */
import type { coach } from '@aurafit/core';

import type { Formatter } from '@/features/coach/lib/format';
import { UNDO_HOURS } from '@/features/plan/calorieAnswer';
import type { OfferWhy } from '@/features/plan/calorieCards';
import type { MeetingChoice } from '@/features/week/meeting';
import type { TaskText } from '@/features/week/taskText';

import type { NextWeekChoice, NextWeekChoices } from './model';
import { thinTaskText, uncapital, when, type WeeklyT } from './text';

type Num = Pick<Formatter, 'num'>;

// Step 4 ---------------------------------------------------------------------------------------

export function tallyText(t: WeeklyT, { done, target }: { done: number; target: number }, late: boolean): string {
  if (done === 0) return t('meeting.nextWeek.tallyNone', when(late));
  return t(done >= target ? 'meeting.nextWeek.tallyAll' : 'meeting.nextWeek.tally', { done, target });
}

/** Title and effect of one choice; null when it is not offered. */
export function choiceText(
  t: WeeklyT,
  task: TaskText,
  choices: NextWeekChoices,
  choice: NextWeekChoice,
  late: boolean,
): { title: string; text: string } | null {
  const { keep, add, lighter } = choices;
  if (choice === 'keep') {
    const count = keep.tasks;
    const text = keep.sameTargets ? t('meeting.nextWeek.keepSame', { count }) : t('meeting.nextWeek.keepPlan', { ...when(late), count });
    return { title: t('meeting.nextWeek.keep', when(late)), text };
  }
  if (choice === 'add') {
    if (!add) return null;
    return {
      title: t('meeting.nextWeek.add', { task: uncapital(task.title(add.task)) }),
      text: t(add.fromFinding ? 'meeting.nextWeek.addFinding' : 'meeting.nextWeek.addHow', { amount: task.amount(add.task) }),
    };
  }
  if (!lighter) return null;
  const text =
    lighter.least === 0
      ? t('meeting.nextWeek.lessSome', { count: lighter.tasks })
      : t(lighter.most === 1 ? 'meeting.nextWeek.lessOne' : 'meeting.nextWeek.lessMore');
  return { title: t('meeting.nextWeek.lighter'), text };
}

export type CalorieOffer = {
  fromKcal: number;
  toKcal: number;
  losing: boolean;
  /** What the scale shows; null when it does not explain the change, then the measured burn does. */
  why: OfferWhy | null;
};

/** Kg a week off the plan that still is "a little" (our own rule); further off the text leaves the word out. */
const LITTLE_KG = 0.2;

const isClear = (why: OfferWhy): boolean => Math.abs(why.rateKg - ('planKg' in why ? why.planKg : 0)) > LITTLE_KG;

/** The proposal in one question and one sentence. */
export function offerText(
  t: WeeklyT,
  f: Num,
  { fromKcal, toKcal, losing, why }: CalorieOffer,
  hideNumbers: boolean,
): { title: string; text: string; accept: string; keep: string; acceptLabel: string; keepLabel: string } {
  const up = toKcal > fromKcal;
  const from = f.num(fromKcal);
  const to = f.num(toKcal);
  const change = hideNumbers ? '' : t(up ? 'meeting.calories.changeUp' : 'meeting.calories.changeDown', { from, to });
  const reason = why?.key ?? (!up ? 'lower' : losing ? 'higherLosing' : 'higher');
  const text = t(`meeting.calories.why.${reason}`, { change, context: why && isClear(why) ? 'clear' : undefined });
  if (hideNumbers) {
    const accept = t('meeting.calories.acceptHidden');
    const keep = t('meeting.calories.keepHidden');
    return { title: t(up ? 'meeting.calories.higherHidden' : 'meeting.calories.lowerHidden'), text, accept, keep, acceptLabel: accept, keepLabel: keep };
  }
  return {
    title: t(up ? 'meeting.calories.higher' : 'meeting.calories.lower', { kcal: f.num(Math.abs(toKcal - fromKcal)) }),
    text,
    accept: t('meeting.calories.accept', { kcal: to }),
    keep: t('meeting.calories.keep', { kcal: from }),
    acceptLabel: t('meeting.calories.acceptLabel', { kcal: to }),
    keepLabel: t('meeting.calories.keepLabel', { kcal: from }),
  };
}

export type CalorieAnswer = { decision: 'accepted' | 'declined'; kcal: number; from: string | null };

export function answeredText(t: WeeklyT, f: Num, answer: CalorieAnswer, today: string, hideNumbers: boolean): { title: string; text: string } {
  const kcal = f.num(answer.kcal);
  const later = answer.from !== null && answer.from > today;
  const title =
    answer.decision === 'declined'
      ? t(hideNumbers ? 'meeting.calories.keptHidden' : 'meeting.calories.kept', { kcal })
      : later
        ? t(hideNumbers ? 'meeting.calories.fromTomorrowHidden' : 'meeting.calories.fromTomorrow', { kcal })
        : t(hideNumbers ? 'meeting.calories.fromTodayHidden' : 'meeting.calories.fromToday', { kcal });
  return { title, text: t('meeting.calories.undoText', { hours: UNDO_HOURS }) };
}

// Summary --------------------------------------------------------------------------------------

const TOPIC: Readonly<Partial<Record<coach.WeeklyTaskCode, 'food' | 'sleep' | 'water' | 'walk'>>> = {
  protein_days: 'food',
  meals_days: 'food',
  fiber_days: 'food',
  bedtime: 'sleep',
  water_days: 'water',
  walk_20: 'walk',
};

const THIN_TASKS: readonly coach.WeeklyTaskCode[] = ['lunch_days', 'checkin_days', 'any_sessions'];

/** A task of the new week. `thin`: worded as it was picked, with the amount in the title. */
export function doneTask(
  t: WeeklyT,
  text: TaskText,
  task: coach.WeeklyTask,
  { thin, sessions }: { thin: boolean; sessions: readonly string[] },
): { title: string; amount: string | null } {
  // The task may have been changed on the Plan tab since.
  if (thin && THIN_TASKS.includes(task.code)) return { title: thinTaskText(t, task, sessions).title, amount: null };
  return { title: text.title(task), amount: task.code === 'any_sessions' ? null : text.amount(task) };
}

/** "Từ mai ăn 1.970 kcal. Tuần tới thêm một việc về giấc ngủ." `late`: that week is already running. */
export function doneText(
  t: WeeklyT,
  f: Num,
  done: { choice: MeetingChoice; added: coach.WeeklyTaskCode | null; late: boolean; calories: CalorieAnswer | null },
  today: string,
  hideNumbers: boolean,
): string {
  const { choice, added } = done;
  const calories = done.calories && choice !== 'thin' ? caloriesDone(t, f, done.calories, today, hideNumbers) : null;
  const late = when(done.late);
  const topic = added ? TOPIC[added] : undefined;
  const week =
    choice !== 'add'
      ? t(`meeting.done.${choice}`, late)
      : topic
        ? t('meeting.done.add', { ...late, topic: t(`meeting.done.topic.${topic}`) })
        : t('meeting.done.addOne', late);
  return [calories, week].filter(Boolean).join(' ');
}

function caloriesDone(t: WeeklyT, f: Num, answer: CalorieAnswer, today: string, hideNumbers: boolean): string | null {
  const later = answer.from !== null && answer.from > today;
  if (hideNumbers) return answer.decision === 'accepted' && later ? t('meeting.done.kcalTomorrowHidden') : null;
  const kcal = f.num(answer.kcal);
  if (answer.decision === 'declined') return t('meeting.done.kcalKept', { kcal });
  return t(later ? 'meeting.done.kcalTomorrow' : 'meeting.done.kcalNow', { kcal });
}
