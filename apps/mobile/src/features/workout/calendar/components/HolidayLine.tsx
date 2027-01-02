import { time } from '@aurafit/core';

import { Text, spacing } from '@/ui';

import type { DayLabels } from '../useDayLabels';

/** "Nghỉ lễ: Tết Âm lịch 4/2 – 10/2" for the days shown (WRK-48); nothing without a holiday in them. */
export function HolidayLine({ from, to, labels }: { from: string; to: string; labels: DayLabels }) {
  const { t, f, holidayName } = labels;
  const holidays = time.holidaysIn(from, to);
  if (holidays.length === 0) return null;
  const list = holidays
    .map((h) => `${holidayName(h.code)} (${h.from === h.to ? f.dayMonth(h.from) : `${f.dayMonth(h.from)} – ${f.dayMonth(h.to)}`})`)
    .join(', ');
  return (
    <Text variant="footnote" color="secondary" style={{ paddingHorizontal: spacing.xs }}>
      {t('calendar.holidays', { list })}
    </Text>
  );
}
