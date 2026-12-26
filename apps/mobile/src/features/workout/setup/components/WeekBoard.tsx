/**
 * Thiết lập lịch, step 2 (WRK-40): the week as a calendar of seven columns. Each day shows its
 * session, start time and fixed sport; tapping a day changes it.
 */
import type { workout } from '@aurafit/core';
import { time } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { Card, PressScale, Text, radii, useTheme } from '@/ui';

import { SPLIT_GROUP } from '../../calendar/components/ScheduleWeekParts';
import { useDayLabels } from '../../calendar/useDayLabels';
import type { SetupPlan } from '../model';

const WEEK = [1, 2, 3, 4, 5, 6, 7] as const;

export function WeekBoard({
  plan,
  recurring,
  onDay,
}: {
  plan: SetupPlan;
  recurring: readonly workout.RecurringActivity[];
  onDay: (day: number) => void;
}) {
  const { t, palette, sportName, sportTag } = useDayLabels();
  const { colors } = useTheme();
  return (
    <Card padding={6} style={styles.row}>
      {WEEK.map((d) => {
        const day = plan.days.find((x) => x.dayOfWeek === d) ?? null;
        const sport = recurring.find((r) => r.weekday === d) ?? null;
        const weekday = t(`weekdayShort.${d}`);
        const tone = day ? palette[SPLIT_GROUP[day.tag]] : null;
        const name = day ? t(`calendar.tag.${day.tag}`) : t('calendar.tag.rest');
        const start = day ? time.formatTimeOfDay(day.startMin) : null;
        return (
          <PressScale
            key={d}
            accessibilityRole="button"
            accessibilityLabel={[t(`calendar.weekdayLong.${d}`), name, start, sport ? sportName(sport.sport) : null].filter(Boolean).join(', ')}
            accessibilityHint={t('setup.week.dayHint')}
            onPress={() => onDay(d)}
            style={styles.col}>
            <Text variant="caption" weight={day ? '600' : undefined} color={day ? 'label' : 'secondary'}>
              {weekday}
            </Text>
            <View style={[styles.cell, { backgroundColor: tone ? tone.soft : colors.fill }]}>
              <Text variant="caption" weight="700" numberOfLines={1} style={[styles.name, { color: tone ? tone.solid : colors.secondaryLabel }]}>
                {name}
              </Text>
              {start ? (
                <Text variant="caption" color="secondary" numberOfLines={1} style={styles.time}>
                  {start}
                </Text>
              ) : null}
            </View>
            {sport ? (
              <View style={[styles.sport, { backgroundColor: palette.sport.soft }]}>
                <Text variant="caption" numberOfLines={1} style={[styles.time, { color: palette.sport.solid }]}>
                  {sportTag(sport.sport)}
                </Text>
              </View>
            ) : null}
          </PressScale>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 3 },
  col: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4, paddingVertical: 6 },
  cell: { alignSelf: 'stretch', height: 64, borderRadius: radii.tile + 2, alignItems: 'center', justifyContent: 'center', gap: 3 },
  // Seven columns on a phone are about 46 px wide: "Upper" and "18:00" must fit.
  name: { fontSize: 12, lineHeight: 15 },
  time: { fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] },
  sport: { alignSelf: 'stretch', borderRadius: radii.tile, alignItems: 'center', paddingVertical: 3, paddingHorizontal: 2 },
});
