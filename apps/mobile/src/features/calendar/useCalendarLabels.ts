import { workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';

import { dateFromLocal } from '@/features/coach/lib/format';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import type { SplitTag } from '@/features/workout/split';

import type { TimeBlock } from './blocks';
import { viewDates, type TimeSpan } from './grid';
import type { NoteBlock } from './model';

const MAX_MUSCLES = 3;

/** Words of the shared calendar: names, dates, and what a screen reader says for a block. */
export function useCalendarLabels() {
  const { t } = useTranslation('calendar');
  const { t: th } = useTranslation('health');
  const { t: tw, f, names, sportTag, dayLabel } = useDayLabels();

  const dateParts = (date: string) => ({
    day: Number(date.slice(8)),
    month: Number(date.slice(5, 7)),
    year: Number(date.slice(0, 4)),
    monthName: new Intl.DateTimeFormat(f.locale, { month: 'long' }).format(dateFromLocal(date)),
  });
  /** "29 tháng 12". */
  const dayMonth = (date: string) => t('dayMonth', dateParts(date));

  /** "Thứ Ba, 29 tháng 12" · "29 đến 31 tháng 12" · "28 tháng 12 đến 3 tháng 1" · "Tháng 12, 2026". */
  const rangeText = (anchor: string, span: TimeSpan) => {
    if (span === 'month') return t('range.month', dateParts(anchor));
    const dates = viewDates(anchor, span);
    const from = dates[0]!;
    const to = dates[dates.length - 1]!;
    if (from === to) return f.longDate(from);
    if (from.slice(0, 7) !== to.slice(0, 7)) return t('range.months', { from: dayMonth(from), to: dayMonth(to) });
    return t('range.days', { ...dateParts(to), from: Number(from.slice(8)), to: Number(to.slice(8)) });
  };

  /** "Push", "Legs". */
  const tagName = (tag: SplitTag) => tw(`calendar.tag.${tag}`);
  /** "Push", or the cardio activity ("Đi bộ"). */
  const blockName = (b: Pick<TimeBlock, 'tag' | 'activity'>) =>
    b.tag ? tagName(b.tag) : th(`activity.${b.activity ?? 'other'}` as 'activity.other');

  return {
    t,
    f,
    dayLabel,
    dayMonth,
    rangeText,
    sportTag,
    tagName,
    blockName,
    restName: tw('calendar.tag.rest'),
    /** "T3". */
    weekday: (weekday: number) => tw(`weekdayShort.${weekday}` as 'weekdayShort.1'),
    /** "Ngực · Vai · 5 bài · 16 hiệp"; empty for cardio. */
    detailOf: (b: TimeBlock) =>
      b.exerciseSlugs.length === 0
        ? ''
        : t('detail', {
            muscles: workout
              .sessionMuscles(b.exerciseSlugs)
              .slice(0, MAX_MUSCLES)
              .map((m) => names.muscle(m))
              .join(' · '),
            count: b.exerciseSlugs.length,
            sets: b.sets,
          }),
    sessionA11y: (b: TimeBlock) =>
      [
        blockName(b),
        dayLabel(b.date),
        b.minutes > 0 ? t('a11y.time', { from: f.timeOfDay(b.startMin), to: f.timeOfDay(b.startMin + b.minutes) }) : f.timeOfDay(b.startMin),
        t(`state.${b.state}`),
        ...(b.estimated ? [t('a11y.estimated')] : []),
      ].join(', '),
    noteA11y: ({ note, date, startMin }: NoteBlock) =>
      [t('a11y.note', { title: note.title }), dayLabel(date), f.timeOfDay(startMin), ...(note.doneAt ? [t('a11y.done')] : [])].join(', '),
  };
}

export type CalendarLabels = ReturnType<typeof useCalendarLabels>;
