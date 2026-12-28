/** One exercise of a muscle in real numbers: "40 → 60 → 55 kg" and what changed (WRK-45). */
import { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { SymbolIcon, Text, haptics, spacing, useTheme } from '@/ui';

import { sequence, useReportFormat } from '../reportFormat';

export function ExerciseChangeRow({ progress }: { progress: workout.ExerciseProgress }) {
  const { t, names, mf, num, pct } = useReportFormat();
  const { colors } = useTheme();
  const { points, summary, slug } = progress;
  const status = workout.compareStatus(progress);
  // Loaded exercises show the heaviest set of each day, the others their reps or seconds.
  const shown: workout.ProgressMetric = status === 'unloaded' ? summary.metric : 'load';
  const values = points.map((p) => workout.metricValue(p, shown)).filter((v): v is number => v !== null);
  const last = values[values.length - 1];
  const series = last === undefined ? '' : sequence([...values.slice(0, -1).map((v) => num(v, 1)), mf.value(last, shown)]);
  const delta = values.length > 1 ? Math.round((last! - values[0]!) * 10) / 10 : null;
  const change = delta === null ? t('report.sessions', { count: summary.sessions }) : delta === 0 ? '±0' : mf.delta(delta, shown);
  const reason =
    status === 'used'
      ? summary.metric === 'one_rm' && summary.deltaPct !== null
        ? t('muscleReport.status.oneRm', { pct: pct(summary.deltaPct) })
        : t('report.sessions', { count: summary.sessions })
      : t(`muscleReport.status.${status}`);
  const local = names.exerciseLocal(slug);
  const color = delta === null || delta === 0 ? 'secondary' : delta > 0 ? 'success' : 'destructive';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[names.exerciseEn(slug), series, change, reason].filter(Boolean).join(', ')}
      onPress={() => {
        haptics.selection();
        router.push({ pathname: '/exercises/[slug]', params: { slug, tab: 'history' } });
      }}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceNested : 'transparent' }]}>
      <View style={styles.texts}>
        <Text variant="body" numberOfLines={2}>
          {names.exerciseEn(slug)}
        </Text>
        {local ? (
          <Text variant="footnote" color="secondary" numberOfLines={1}>
            {local}
          </Text>
        ) : null}
        {series ? <Text variant="footnote">{series}</Text> : null}
      </View>
      <View style={styles.change}>
        <Text variant="headline" color={color} numberOfLines={1}>
          {change}
        </Text>
        <Text variant="caption" color="secondary" align="right">
          {reason}
        </Text>
      </View>
      <SymbolIcon name="chevron.right" size={13} color="tertiary" weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 10, minHeight: 60 },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  change: { alignItems: 'flex-end', maxWidth: 116 },
});
