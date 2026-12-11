/**
 * Data + colour helpers for the muscle map filters and the strength report (sets of any range,
 * shared fetch windows, period labels, volume colour ramp).
 */
import { time, workout } from '@aurafit/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { setWindowFor, todayLocal, useTrainingSets } from '@/features/workout/api';
import { localeOf } from '@/features/workout/format';
import { useLanguage } from '@/i18n';
import { deviceTimeZone } from '@/lib/locale';
import { composite, parseColor, useTheme, type ThemeColors } from '@/ui';

/** Sets covering at least `days` back from today (server, or this device in preview mode). */
export function useSetsCovering(days: number) {
  return useTrainingSets(setWindowFor(days));
}

export function useTimeZone(): string {
  return deviceTimeZone();
}

// ---------------------------------------------------------------------------------------------
// Volume ramp (map coloured by sets in the selected period): one mint hue, 4 steps over the
// neutral figure colour – a sequential scale, always shown with its legend.

export type VolumeStep = 'none' | workout.VolumeMapBand;
export const VOLUME_STEPS: readonly VolumeStep[] = ['none', 'low', 'moderate', 'high', 'very_high'];

/** Lower bounds of moderate / high / very high, in weighted sets, per period length. */
export const VOLUME_THRESHOLDS: Readonly<Record<workout.PeriodKind, readonly [number, number, number]>> = {
  day: [3, 6, 9],
  week: [6, 12, 18],
  month: [26, 52, 78],
};

export function volumeStep(sets: number, kind: workout.PeriodKind): VolumeStep {
  if (sets <= 0) return 'none';
  const [a, b, c] = VOLUME_THRESHOLDS[kind];
  return sets < a ? 'low' : sets < b ? 'moderate' : sets < c ? 'high' : 'very_high';
}

const ALPHA: Readonly<Record<VolumeStep, number>> = { none: 0, low: 0.35, moderate: 0.6, high: 0.82, very_high: 1 };

function withAlpha(hex: string, alpha: number): string {
  const c = parseColor(hex);
  if (!c) return hex;
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}

export function volumeColors(colors: ThemeColors): Readonly<Record<VolumeStep, string>> {
  const base = colors.recovery.ready;
  const out = {} as Record<VolumeStep, string>;
  for (const s of VOLUME_STEPS) out[s] = s === 'none' ? base : composite(withAlpha(colors.tint, ALPHA[s]), base);
  return out;
}

export function useVolumeColors(): Readonly<Record<VolumeStep, string>> {
  const { colors } = useTheme();
  return useMemo(() => volumeColors(colors), [colors]);
}

/** "< 6", "6–11", "12–17", "≥ 18" for the legend of a period kind. */
export function volumeRangeLabel(step: VolumeStep, kind: workout.PeriodKind): string {
  const [a, b, c] = VOLUME_THRESHOLDS[kind];
  switch (step) {
    case 'none':
      return '0';
    case 'low':
      return `< ${a}`;
    case 'moderate':
      return `${a}–${b - 1}`;
    case 'high':
      return `${b}–${c - 1}`;
    default:
      return `≥ ${c}`;
  }
}

// ---------------------------------------------------------------------------------------------
// Period labels

export function usePeriodLabel() {
  const { t } = useTranslation('workout');
  const [language] = useLanguage();
  const loc = localeOf(language);
  const date = (d: string) => new Date(`${d}T00:00:00`);
  const dm = (d: string) => new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'numeric' }).format(date(d));
  const today = todayLocal();
  return {
    /** "Tuần này", "Tuần trước", "Tháng 11 2026", "Th 5, 10/12" … */
    title(p: workout.Period): string {
      const current = workout.periodOf(p.kind, today);
      const prev = workout.shiftPeriod(current, -1);
      if (p.start === current.start) return t(`period.current.${p.kind}`);
      if (p.start === prev.start) return t(`period.previous.${p.kind}`);
      if (p.kind === 'day') return new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', month: 'numeric' }).format(date(p.start));
      if (p.kind === 'week') return `${dm(p.start)} – ${dm(p.end)}`;
      return new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric' }).format(date(p.start));
    },
    /** Date range under the title ("7/12 – 13/12", "1/12 – 31/12", "Thứ Năm, 10/12"). */
    range(p: workout.Period): string {
      if (p.kind === 'day') return new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'numeric' }).format(date(p.start));
      return `${dm(p.start)} – ${dm(p.end)}`;
    },
    /** Short bucket label under a bar: weekday letter (week), "1/12" (month buckets). */
    bucket(d: string, kind: workout.PeriodKind): string {
      if (kind === 'week') return new Intl.DateTimeFormat(loc, { weekday: 'narrow' }).format(date(d));
      return dm(d);
    },
    isCurrentOrFuture(p: workout.Period): boolean {
      return p.end >= today;
    },
    today,
  };
}

/** Whole days back from today to the start of `p` (and the previous period, for comparison). */
export function daysNeededFor(p: workout.Period, today: string = todayLocal()): number {
  return workout.daysBackTo(workout.shiftPeriod(p, -1), today);
}

/** Local date helpers re-exported for screens. */
export const addDays = time.addDays;
