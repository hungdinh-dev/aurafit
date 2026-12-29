/** Words of step 2 "Khá hơn ở đâu?" and step 3 "Một điều đáng chú ý" (HLT-07). Pure, tested. */
import type { coach } from '@aurafit/core';

import type { Formatter } from '@/features/coach/lib/format';

import { when, type WeeklyT } from './text';

type Num = Pick<Formatter, 'num'>;

// Step 2 ---------------------------------------------------------------------------------------

export type LiftWords = {
  /** "50 kg", "12 rep", "45 s" */
  value: (value: number, metric: 'load' | 'reps' | 'time') => string;
  name: (slug: string) => string;
};

/** "7 giờ 05" */
function sleepText(t: WeeklyT, minutes: number): string {
  const h = Math.floor(minutes / 60);
  const min = minutes % 60;
  return min === 0 ? t('meeting.compare.hours', { h }) : t('meeting.compare.hoursMin', { h, min: String(min).padStart(2, '0') });
}

export function compareRowText(
  t: WeeklyT,
  f: Num,
  lift: LiftWords,
  row: coach.CompareRow,
  late: boolean,
): { name: string; now: string; line: string; label: string } {
  const value = (v: number): string => {
    if (row.lift) return lift.value(v, row.lift.metric);
    if (row.code === 'weight') return t('meeting.compare.kg', { value: f.num(v, 1) });
    return row.code === 'sleep' ? sleepText(t, v) : t('units.day', { count: v });
  };
  const isLift = row.code === 'lift';
  const name = row.code === 'lift' ? lift.name(row.lift?.slug ?? '') : t(`meeting.compare.name.${row.code}`);
  const now = value(row.now);
  // A lift is compared with the last time it was done, which may be longer ago than last week.
  const line = [
    row.before === null
      ? null
      : isLift
        ? t('meeting.compare.lastTime', { value: value(row.before) })
        : t('meeting.compare.lastWeek', { ...when(late), value: value(row.before) }),
    row.first === null ? null : t(isLift ? 'meeting.compare.firstTime' : 'meeting.compare.firstWeek', { value: value(row.first) }),
  ]
    .filter(Boolean)
    .join(' ');
  const said = row.tone === 'better' ? t('meeting.compare.better', { value: now }) : now;
  return { name, now, line, label: [`${name}: ${said}.`, line].filter(Boolean).join(' ') };
}

/** What the rows are compared with. */
export function againstText(t: WeeklyT, rows: readonly coach.CompareRow[], late: boolean): string {
  const before = rows.some((r) => r.before !== null);
  const first = rows.some((r) => r.first !== null);
  if (before) return t(first ? 'meeting.compare.both' : 'meeting.compare.before', when(late));
  return t(first ? 'meeting.compare.first' : 'meeting.compare.alone');
}

/** The sentence under the rows. `good` = something to be glad about. */
export function noteText(
  t: WeeklyT,
  rows: readonly coach.CompareRow[],
  note: coach.CompareNote,
  { goal, late }: { goal: string | null; late: boolean },
): { text: string; good: boolean } {
  const what = t(`meeting.compare.what.${rows.find((r) => r.lift)?.lift?.metric ?? 'load'}`);
  switch (note) {
    case 'strength_up_weight_down':
    case 'strength_up':
      return { text: t(`meeting.compare.note.${note}`, { what }), good: true };
    case 'weight_on_course':
      return { text: t(goal === 'maintain' ? 'meeting.compare.note.weight_steady' : 'meeting.compare.note.weight_on_course'), good: true };
    case 'protein_up':
    case 'sleep_up':
      return { text: t(`meeting.compare.note.${note}`, when(late)), good: true };
    case 'nothing_yet':
      // Core has no sentence about training days; without one the line would contradict the row above.
      if (rows.some((r) => r.code === 'workouts' && r.tone === 'better')) return { text: t('meeting.compare.note.workouts_up', when(late)), good: true };
      if (rows.length === 0) return { text: t('meeting.compare.note.no_numbers'), good: false };
      if (rows.every((r) => r.before === null)) return { text: t('meeting.compare.note.first_numbers'), good: false };
      return { text: t('meeting.compare.note.nothing_yet', when(late)), good: false };
  }
}

// Step 3 ---------------------------------------------------------------------------------------

export type FindingBar = { label: string; value: string | null; share: number };
export type FindingText = { title: string; amount: string | null; bars: [FindingBar, FindingBar]; barsLabel: string | null; sure: string };

/** Calories are shown to the ten: a food log is not finer than that. */
const shown = (code: coach.WeekFindingCode, mean: number): number => (code === 'sleep_kcal' || code === 'weekend_kcal' ? Math.round(mean / 10) * 10 : mean);

function findingTitle(t: WeeklyT, { code, a, b }: coach.WeekFinding): string {
  const more = a.mean > b.mean;
  if (code === 'training_protein') return t(more ? 'meeting.finding.training_protein.more' : 'meeting.finding.training_protein.less');
  if (code === 'training_sleep') return t(more ? 'meeting.finding.training_sleep.more' : 'meeting.finding.training_sleep.less');
  return t(`meeting.finding.${code}.more`);
}

/** Two averages side by side: what goes together, never what causes what. */
export function findingText(t: WeeklyT, f: Num, finding: coach.WeekFinding, hideNumbers: boolean): FindingText {
  const { code } = finding;
  const night = code === 'training_sleep';
  const a = shown(code, finding.a.mean);
  const b = shown(code, finding.b.mean);
  // Calories and grams of protein are the numbers a user can hide; hours of sleep stay.
  const hidden = hideNumbers && !night;
  const unit = night ? 'meeting.finding.minutes' : code === 'training_protein' ? 'meeting.finding.gram' : 'meeting.finding.kcal';
  const value = (v: number): string => (night ? sleepText(t, v) : t(unit, { value: f.num(v) }));
  const most = Math.max(a, b, 1);
  const bars: [FindingBar, FindingBar] = [
    { label: t(`meeting.finding.${code}.a`), value: hidden ? null : value(a), share: a / most },
    { label: t(`meeting.finding.${code}.b`), value: hidden ? null : value(b), share: b / most },
  ];
  return {
    title: findingTitle(t, finding),
    amount: hidden ? null : t(night ? 'meeting.finding.perNight' : 'meeting.finding.perDay', { amount: t(unit, { value: f.num(Math.abs(a - b)) }) }),
    bars,
    barsLabel: hidden ? null : t('meeting.finding.bars', { a: bars[0].label, aValue: bars[0].value, b: bars[1].label, bValue: bars[1].value }),
    sure: `${t(`meeting.finding.${finding.certainty}`)} ${t(`meeting.finding.${code}.basis`, { a: finding.a.days, b: finding.b.days })}`,
  };
}

/** What happens with the answer. Only a short night has a reminder behind it (the check-in reply). */
export function answerNote(t: WeeklyT, code: coach.WeekFindingCode, answer: 'yes' | 'no' | null): string {
  if (answer === null) return t('meeting.finding.noteOpen');
  if (answer === 'no') return t('meeting.finding.noteNo');
  return t(code === 'sleep_kcal' ? 'meeting.finding.noteSleep' : 'meeting.finding.noteYes');
}
