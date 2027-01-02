import { time, workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';

import { useFormat } from '@/features/coach/lib/format';
import { useCatalogNames } from '@/features/workout/catalog';
import { useTheme } from '@/ui';

import { displaySessionName, type SplitTag } from '../split';

/** Calendar colours by day type (mockup 68–71: up / low / sport); `soft` = 16 % alpha. */
export function useCalendarPalette() {
  const { colors } = useTheme();
  const soft = (hex: string) => (hex.startsWith('#') && hex.length === 7 ? `${hex}29` : hex);
  const kind = (solid: string) => ({ solid, soft: soft(solid) });
  return {
    upper: kind(colors.tint),
    lower: kind(colors.data.carb),
    full: kind(colors.data.protein),
    sport: kind(colors.data.sugar),
    mobility: kind(colors.data.water),
    onSolid: colors.onTint,
    missed: colors.destructive,
    changed: colors.warning,
    rest: colors.tertiaryLabel,
  };
}

export type CalendarPalette = ReturnType<typeof useCalendarPalette>;

export interface DayVisual {
  /** Short pill text ("Trên", "Bóng", "Lỡ", "Nghỉ" or ""). */
  tag: string;
  /** Pill fill / text / border. */
  bg: string;
  fg: string;
  border: string | null;
  dashed: boolean;
  /** A sport on a day that also has a session. */
  sportDot: string | null;
}

/** Labels and colours shared by the week strip, the month grid and the day card. */
export function useDayLabels() {
  const { t } = useTranslation('workout');
  const { t: tn } = useTranslation('notifications');
  const f = useFormat();
  const names = useCatalogNames();
  const palette = useCalendarPalette();

  const sportName = (code: string) =>
    code === workout.MOBILITY || workout.isSportCode(code) ? t(`calendar.sport.${code}` as 'calendar.sport.other') : code;
  const sportTag = (code: string) =>
    code === workout.MOBILITY || workout.isSportCode(code) ? t(`calendar.sportTag.${code}` as 'calendar.sportTag.other') : code;
  const intensity = (i: workout.SportIntensity | null) => (i ? t(`calendar.intensity.${i}`) : '');
  const weekdayLong = (date: string) => t(`calendar.weekdayLong.${time.isoWeekday(date)}` as 'calendar.weekdayLong.1');
  const weekdayEvery = (weekday: number) => t(`calendar.weekdayEvery.${weekday}` as 'calendar.weekdayEvery.1');
  /** "Thứ Bảy 12/12". */
  const dayLabel = (date: string) => t('calendar.dayLabel', { weekday: weekdayLong(date), date: f.dayMonth(date) });
  /** Public holidays (WRK-48), same names as in the reminder. */
  const holidayName = (code: time.HolidayCode) => tn(`holidays.${code}`);
  const focusName = (focus: workout.BodyFocus) => t(`calendar.focus.${focus}`);

  /** `tags`: split tag by session id, so the pill says Push / Pull / Legs instead of the body focus. */
  const visual = (day: workout.CalendarDay, opts: { restTag: boolean; tags?: ReadonlyMap<string, SplitTag> }): DayVisual => {
    const activity = day.activities[0] ?? null;
    const sportColors = activity ? (activity.sport === workout.MOBILITY ? palette.mobility : palette.sport) : null;
    const base: DayVisual = { tag: '', bg: 'transparent', fg: palette.rest, border: null, dashed: false, sportDot: null };
    if (day.session) {
      const c = palette[day.session.focus];
      const split = opts.tags?.get(day.session.id);
      const v: DayVisual = { ...base, tag: t(`calendar.tag.${split ?? day.session.focus}`), sportDot: sportColors?.solid ?? null };
      if (day.status === 'done') return { ...v, bg: c.solid, fg: palette.onSolid };
      if (day.status === 'missed') return { ...v, tag: t('calendar.tag.missed'), fg: palette.missed, border: palette.missed };
      return { ...v, bg: c.soft, fg: c.solid, border: day.session.isDeload ? c.solid : null, dashed: day.session.isDeload };
    }
    if (activity && sportColors) {
      return { ...base, tag: sportTag(activity.sport), bg: sportColors.soft, fg: sportColors.solid };
    }
    if (day.status === 'done') return { ...base, tag: t('calendar.tag.done'), bg: palette.upper.solid, fg: palette.onSolid };
    if (opts.restTag && day.status !== 'none') return { ...base, tag: t('calendar.tag.rest') };
    return base;
  };

  /** VoiceOver text of a day: "Thứ Bảy 12/12, Thân dưới, sắp tới, đã đổi". */
  const a11y = (day: workout.CalendarDay, today: string) => {
    const what = day.session
      ? displaySessionName(day.session.name)
      : day.activities[0]
        ? sportName(day.activities[0].sport)
        : day.status === 'none'
          ? t('calendar.a11y.none')
          : day.status === 'done'
            ? t('calendar.badge.done')
            : t('calendar.tag.rest');
    const holiday = time.holidayOn(day.date);
    const parts = [dayLabel(day.date), ...(holiday ? [holidayName(holiday.code)] : []), what];
    if (day.session?.isDeload) parts.push(t('calendar.badge.deload').toLocaleLowerCase(f.locale));
    if (day.session && day.activities[0]) parts.push(sportName(day.activities[0].sport));
    if (day.status === 'done') parts.push(t('calendar.a11y.done'));
    else if (day.status === 'missed') parts.push(t('calendar.a11y.missed'));
    else if (day.date === today) parts.push(t('calendar.a11y.today'));
    else if (day.status === 'upcoming') parts.push(t('calendar.a11y.upcoming'));
    if (day.marked) parts.push(t('calendar.a11y.changed'));
    return parts.join(', ');
  };

  return { t, f, names, palette, sportName, sportTag, intensity, weekdayLong, weekdayEvery, dayLabel, holidayName, focusName, visual, a11y };
}

export type DayLabels = ReturnType<typeof useDayLabels>;
