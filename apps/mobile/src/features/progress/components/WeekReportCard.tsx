/** Entry of the weekly report at the top of Tiến độ › Tập (WRK-44, board TD1b). */
import { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { todayLocal } from '@/features/workout/api';
import { Card, PressScale, SkeletonText, SymbolIcon, Text, haptics, spacing } from '@/ui';

import { useReportFormat } from '../reportFormat';
import { useWeekReport } from '../useWeekReport';

export function WeekReportCard() {
  const f = useReportFormat();
  const { t } = f;
  const week = workout.defaultReportWeek(todayLocal());
  const { report, isLoading, isError } = useWeekReport(week);
  const { totals, planned } = report;
  const untrained = report.muscles.filter((m) => m.level === 'none').map((m) => m.muscle);
  const low = report.muscles.filter((m) => m.level === 'low').length;

  const headline =
    totals.sessions === 0
      ? t(report.running ? 'weekReport.empty.running' : 'weekReport.empty.past')
      : planned
        ? t('weekReport.card.planned', { sessions: totals.sessions, sets: totals.sets, planned: planned.sets })
        : t('weekReport.card.free', { sessions: totals.sessions, sets: totals.sets });
  const note =
    totals.sessions === 0
      ? t('weekReport.card.open')
      : untrained.length > 0
        ? t('weekReport.card.untrained', { muscles: f.muscles(untrained) })
        : low > 0
          ? t('weekReport.card.low', { count: low })
          : t('weekReport.card.allIn');
  const eyebrow = `${t('weekReport.title')} · ${f.week(week)}`;

  // The page shows its own error card for the same data.
  if (isError) return null;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={isLoading ? eyebrow : `${eyebrow}, ${headline}, ${note}`}
      onPress={() => {
        haptics.selection();
        router.push('/progress/week');
      }}>
      <Card style={styles.card}>
        <View style={styles.texts}>
          <Text variant="footnote" color="secondary">
            {eyebrow}
          </Text>
          {isLoading ? <SkeletonText variant="headline" width="70%" /> : <Text variant="headline">{headline}</Text>}
          {isLoading ? (
            <SkeletonText variant="footnote" width="50%" />
          ) : (
            <Text variant="footnote" color="secondary">
              {note}
            </Text>
          )}
        </View>
        <SymbolIcon name="chevron.right" size={14} color="tertiary" weight="semibold" />
      </Card>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  texts: { flex: 1, minWidth: 0, gap: 2 },
});
