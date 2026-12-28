/**
 * Bars of one health metric for the Tiến độ tab (PRG-02 / PRG-11): labels, average and the number of
 * logged bars for a range. Values are the server's closed days, so today shows once it is closed.
 */
import { time } from '@aurafit/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import { todayLocal } from '@/features/workout/api';

import { useSeries } from './api';
import { buildBars, loggedCount, thisWeekPoints, type Metric, type TabRange } from './chart';

/**
 * @param target line across the bars; `null` = none. For kcal the closed days' own targets are
 *   averaged when they have one, so an old range keeps the target it was eaten against.
 */
export function useMetricBars(range: TabRange, metric: Metric, target: number | null = null) {
  const { t } = useTranslation('workout');
  const f = useFormat();
  const today = todayLocal();
  const series = useSeries(range === 'thisWeek' ? 'day' : range, metric, today);

  const { locale } = f;
  const data = series.data;
  const shaped = useMemo(() => {
    const all = data ?? [];
    const points = range === 'thisWeek' ? thisWeekPoints(all, today) : all;
    const label = (key: string) => {
      const d = dateFromLocal(key);
      if (range === 'thisWeek') return t(`weekdayShort.${time.isoWeekday(key)}` as 'weekdayShort.1');
      if (range === 'day') return String(d.getDate());
      if (range === 'week') return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric' }).format(d);
      if (range === 'month') return new Intl.DateTimeFormat(locale, { month: 'narrow' }).format(d);
      return String(d.getFullYear());
    };
    const shown = new Set(points.map((p) => p.key));
    const ownTargets = metric === 'kcal' ? all.flatMap((p) => (p.target !== null && shown.has(p.key) ? [p.target] : [])) : [];
    const line = ownTargets.length ? ownTargets.reduce((a, b) => a + b, 0) / ownTargets.length : target;
    return {
      chart: buildBars(points.map((p) => ({ key: p.key, label: label(p.key), value: p.value })), line),
      target: line,
      logged: loggedCount(points),
      total: range === 'thisWeek' ? points.filter((p) => p.key <= today).length : points.length,
    };
  }, [data, range, metric, target, today, locale, t]);

  return { ...shaped, isLoading: series.isLoading, isError: series.isError, refetch: () => void series.refetch() };
}
