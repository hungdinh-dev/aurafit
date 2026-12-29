/**
 * Bars of one metric for the Tiến độ tab (PRG-02 / PRG-11): labels, average and the number of logged
 * days for a range. kcal and protein come from the meals (`intake_series`), today as a provisional
 * bar. Water and sleep are the server's closed days, so today shows there once it is closed.
 */
import { time } from '@aurafit/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import { useDailySummaries } from '@/features/health/api';
import { useAccountStart } from '@/features/today/useSelectedDay';
import { todayLocal } from '@/features/workout/api';

import { useIntakeSeries, useSeries } from './api';
import { buildBars, loggedCount, thisWeekPoints, type BarInput, type Metric, type TabRange } from './chart';
import { intakePoints, intakeWindow } from './intake';

/**
 * @param target line across the bars; `null` = none. For kcal the closed days' own targets are
 *   averaged when they have one, so an old range keeps the target it was eaten against.
 */
export function useMetricBars(range: TabRange, metric: Metric, target: number | null = null) {
  const { t } = useTranslation('workout');
  const { locale } = useFormat();
  const today = todayLocal();
  const minDay = useAccountStart();
  const field = metric === 'kcal' ? 'kcal' : metric === 'protein' ? 'protein_g' : null;
  const win = useMemo(() => intakeWindow(range, today, minDay), [range, today, minDay]);
  const intake = useIntakeSeries(win.from, win.to, win.bucket, field !== null);
  const closed = useDailySummaries(win.from, win.to, metric === 'kcal' && win.bucket === 'day');
  const summary = useSeries(range === 'thisWeek' ? 'day' : range, metric === 'kcal' || metric === 'protein' ? null : metric, today);

  const eaten = intake.data;
  const targets = closed.data;
  const closedDays = summary.data;
  const shaped = useMemo(() => {
    const label = (key: string) => {
      const d = dateFromLocal(key);
      if (range === 'thisWeek') return t(`weekdayShort.${time.isoWeekday(key)}` as 'weekdayShort.1');
      if (range === 'day') return String(d.getDate());
      if (range === 'week') return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric' }).format(d);
      if (range === 'month') return new Intl.DateTimeFormat(locale, { month: 'narrow' }).format(d);
      return String(d.getFullYear());
    };
    const bars = (points: readonly Omit<BarInput, 'label'>[]) => points.map((p) => ({ ...p, label: label(p.key) }));
    const past = (points: readonly { key: string }[]) => points.filter((p) => p.key <= today).length;
    if (field === null) {
      const points = range === 'thisWeek' ? thisWeekPoints(closedDays ?? [], today) : (closedDays ?? []);
      return { chart: buildBars(bars(points), target), target, logged: loggedCount(points), total: past(points) };
    }
    const { points, avg } = intakePoints(eaten ?? [], field, win, today);
    const own = (targets ?? []).flatMap((r) => (r.kcal_target === null ? [] : [r.kcal_target]));
    const line = own.length ? own.reduce((a, b) => a + b, 0) / own.length : target;
    return {
      chart: { ...buildBars(bars(points), line), avg },
      target: line,
      logged: (eaten ?? []).reduce((days, r) => days + r.days, 0),
      total: past(points),
    };
  }, [closedDays, eaten, targets, field, win, range, target, today, locale, t]);

  const source = field === null ? summary : intake;
  return {
    ...shaped,
    isLoading: source.isLoading || closed.isLoading,
    isError: source.isError,
    refetch: () => void source.refetch(),
  };
}
