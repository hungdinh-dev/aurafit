/** Shared bits of the strength report screens (range windows, delta / value formatting). */
import { time, workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';

import { todayLocal } from '@/features/workout/api';
import { useWorkoutFormat } from '@/features/workout/useFormat';

export type ReportRange = '4w' | '3m' | '6m' | '1y';
export const REPORT_RANGES: readonly ReportRange[] = ['4w', '3m', '6m', '1y'];
export const RANGE_DAYS: Readonly<Record<ReportRange, number>> = { '4w': 28, '3m': 91, '6m': 182, '1y': 365 };

export const asReportRange = (v: unknown): ReportRange =>
  typeof v === 'string' && (REPORT_RANGES as readonly string[]).includes(v) ? (v as ReportRange) : '3m';

/** Inclusive local-date window of a range ending today. */
export function rangeWindow(range: ReportRange, today: string = todayLocal()): { from: string; to: string } {
  return { from: time.addDays(today, -(RANGE_DAYS[range] - 1)), to: today };
}

/** "82,5 kg", "12 rep", "45 s" and signed deltas for a progress metric. */
export function useMetricFormat() {
  const { t } = useTranslation('workout');
  const fmt = useWorkoutFormat();
  const value = (v: number, metric: workout.ProgressMetric): string =>
    metric === 'reps'
      ? t('units.reps', { value: fmt.num(v, 0) })
      : metric === 'time'
        ? t('report.seconds', { value: fmt.num(v, 0) })
        : t('units.kg', { value: fmt.num(v, 1) });
  const delta = (v: number, metric: workout.ProgressMetric): string => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${value(Math.abs(v), metric)}`;
  const tonnage = (kg: number): string =>
    kg >= 1000 ? t('report.tonnes', { value: fmt.num(kg / 1000, 1) }) : t('units.kg', { value: fmt.num(kg, 0) });
  return { value, delta, tonnage, fmt };
}
