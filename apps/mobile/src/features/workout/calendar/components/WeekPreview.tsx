/**
 * The 7 days of a week after a change, the changed ones ringed (T1f): "Đổi buổi hôm nay" and "Tập bù"
 * show it before saving. One accessible image: the days are read as one sentence.
 */
import { time, type workout } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { Text, useTheme } from '@/ui';

import { SPLIT_SHORT, displaySessionName } from '../../split';
import { useDayLabels } from '../useDayLabels';
import type { TrainingCalendar } from '../useTrainingCalendar';

export function WeekPreview({
  days,
  changed,
  tags,
  cardioOn = null,
}: {
  days: readonly workout.CalendarDay[];
  changed: ReadonlySet<string>;
  tags: TrainingCalendar['tagBySession'];
  /** Date shown as cardio (picked, saved in the next step). */
  cardioOn?: string | null;
}) {
  const { t, sportTag } = useDayLabels();
  const { colors } = useTheme();
  const label = (d: workout.CalendarDay): { text: string; rest: boolean } => {
    if (d.date === cardioOn) return { text: t('swapToday.cardio'), rest: false };
    if (d.session) {
      const tag = tags.get(d.session.id);
      return { text: tag ? SPLIT_SHORT[tag] : displaySessionName(d.session.name), rest: false };
    }
    if (d.activities[0]) return { text: sportTag(d.activities[0].sport), rest: false };
    return { text: t('calendar.tag.rest'), rest: true };
  };
  const weekday = (d: workout.CalendarDay) => t(`weekdayShort.${time.isoWeekday(d.date)}` as 'weekdayShort.1');
  return (
    <View
      style={styles.week}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('swapToday.weekA11y', { days: days.map((d) => `${weekday(d)} ${label(d).text}`).join(', ') })}>
      {days.map((d) => {
        const { text, rest } = label(d);
        const ring = changed.has(d.date);
        return (
          <View key={d.date} style={[styles.cell, { backgroundColor: colors.surfaceNested, borderColor: ring ? colors.tint : 'transparent' }]}>
            <Text variant="caption" color="secondary" style={styles.num}>
              {weekday(d)} {Number(d.date.slice(8))}
            </Text>
            <Text variant="caption" weight="700" numberOfLines={1} color={rest ? colors.tertiaryLabel : ring ? colors.tintText : colors.label}>
              {text}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', gap: 4 },
  cell: {
    flex: 1,
    minWidth: 0,
    minHeight: 62,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  num: { fontVariant: ['tabular-nums'], textAlign: 'center' },
});
