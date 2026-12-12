/**
 * Train tab v2 small cards (WRK-25 FR-5): volume this week with the 8-week line, sets this week by
 * day, and the weight trend. Each opens the matching detail sheet.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { GrowIn, PressScale, RollingNumber, SkeletonText, SymbolIcon, Text, radii, spacing, staggerDelay, useTheme, type SFSymbol } from '@/ui';

import type { TrainFormat } from '../format';
import type { ThisWeek, WeekStat, WeightStats } from '../stats';
import { SheetLine } from './Charts';

function CardTitle({ symbol, title }: { symbol: SFSymbol; title: string }) {
  return (
    <View style={styles.title}>
      <SymbolIcon name={symbol} size={15} color="label" />
      <Text variant="footnote" weight="600" numberOfLines={1} style={styles.flex}>
        {title}
      </Text>
    </View>
  );
}

export function VolumeMini({
  weeks,
  loading,
  fmt,
  onPress,
}: {
  weeks: readonly WeekStat[];
  loading: boolean;
  fmt: TrainFormat;
  onPress: () => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const current = weeks[weeks.length - 1];
  const value = fmt.tonnes(current?.tonnageKg ?? 0);
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={t('train.mini.volumeA11y', { value })}
      accessibilityHint={t('train.tile.hint')}
      onPress={onPress}
      style={[styles.card, styles.half, { backgroundColor: colors.surface }]}>
      <CardTitle symbol="dumbbell" title={t('train.mini.volume')} />
      <Text variant="caption" color="secondary">
        {t('train.mini.volumeSub')}
      </Text>
      {loading ? (
        <SkeletonText variant="headline" width="50%" />
      ) : (
        <View style={styles.value}>
          <RollingNumber value={value} variant="metric" textStyle={styles.miniValue} />
          <Text variant="caption" color="secondary">
            {t('train.mini.tonnes')}
          </Text>
        </View>
      )}
      <View style={styles.chart}>
        {loading ? null : (
          <SheetLine values={weeks.map((w) => w.tonnageKg)} height={52} color={colors.secondaryLabel} dots={false} delay={400} />
        )}
      </View>
    </PressScale>
  );
}

export function SetsWeekMini({
  week,
  delta,
  loading,
  fmt,
  onPress,
}: {
  week: ThisWeek;
  /** "+18 %" vs the same days of last week, or null. */
  delta: string | null;
  loading: boolean;
  fmt: TrainFormat;
  onPress: () => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const max = Math.max(1, ...week.days.map((d) => d.workingSets));
  const value = fmt.int(week.workingSets);
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={t('train.mini.setsA11y', { value })}
      accessibilityHint={t('train.tile.hint')}
      onPress={onPress}
      style={[styles.card, styles.half, { backgroundColor: colors.surface }]}>
      <CardTitle symbol="checklist" title={t('train.mini.sets')} />
      {loading ? (
        <SkeletonText variant="headline" width="50%" />
      ) : (
        <View style={styles.valueRow}>
          <View style={styles.value}>
            <RollingNumber value={value} variant="metric" textStyle={styles.miniValue} />
            <Text variant="caption" color="secondary">
              {t('train.mini.setsUnit')}
            </Text>
          </View>
          {delta ? (
            <Text variant="caption" weight="600" color="tint">
              {delta}
            </Text>
          ) : null}
        </View>
      )}
      <View key={loading ? 'loading' : 'ready'} style={styles.weekBars} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {week.days.map((d, i) => (
          <View key={d.date} style={styles.weekCol}>
            {d.isToday && d.workingSets === 0 ? (
              <View style={[styles.weekBar, { height: 44, borderWidth: 1.5, borderColor: colors.tint }]} />
            ) : (
              <GrowIn
                delay={420 + staggerDelay(i, 55)}
                style={[
                  styles.weekBar,
                  {
                    height: d.workingSets > 0 && !loading ? Math.max(4, Math.round((d.workingSets / max) * 44)) : 4,
                    backgroundColor: d.workingSets > 0 && !loading ? colors.label : colors.fill,
                  },
                ]}
              />
            )}
            <Text variant="caption" color="secondary" style={styles.weekDay}>
              {fmt.weekdayNarrow(d.date)}
            </Text>
          </View>
        ))}
      </View>
    </PressScale>
  );
}

export function WeightCard({
  weight,
  loading,
  fmt,
  onPress,
  onLog,
}: {
  weight: WeightStats | null;
  loading: boolean;
  fmt: TrainFormat;
  onPress: () => void;
  /** No weigh-ins yet: open the weight log instead of the sheet. */
  onLog: () => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const value = weight ? fmt.one(weight.trendKg) : '';
  const sub =
    weight && weight.targetKg !== null && weight.leftKg !== null
      ? t('train.mini.weightGoal', { target: fmt.one(weight.targetKg), left: fmt.one(weight.leftKg) })
      : t('train.mini.weightNoGoal');
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={weight ? `${t('train.mini.weightA11y', { value })}, ${sub}` : t('train.mini.weightEmpty')}
      accessibilityHint={weight ? t('train.tile.hint') : undefined}
      onPress={weight ? onPress : onLog}
      style={[styles.card, styles.weight, { backgroundColor: colors.surface }]}>
      <View style={[styles.flex, styles.weightText]}>
        <CardTitle symbol="scalemass" title={t('train.mini.weight')} />
        {loading ? (
          <SkeletonText variant="headline" width="60%" />
        ) : weight ? (
          <View style={styles.value}>
            <RollingNumber value={value} variant="metric" textStyle={styles.miniValue} />
            <Text variant="caption" color="secondary" numberOfLines={2} style={styles.flex}>
              {sub}
            </Text>
          </View>
        ) : (
          <Text variant="footnote" color="tint">
            {t('train.mini.weightEmpty')} ›
          </Text>
        )}
      </View>
      {weight && weight.points.length > 1 ? (
        <View style={styles.weightChart}>
          <SheetLine values={weight.points.map((p) => p.trendKg)} height={44} color={colors.tint} dots={false} area={false} delay={650} />
        </View>
      ) : null}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { borderRadius: radii.inner + 4, padding: spacing.md, gap: 2 },
  half: { flex: 1, minWidth: 0, minHeight: 150 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  value: { flexDirection: 'row', alignItems: 'baseline', gap: 4, flexShrink: 1 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 4 },
  miniValue: { fontSize: 22, lineHeight: 26 },
  chart: { marginTop: 'auto', paddingTop: spacing.sm },
  weekBars: { marginTop: 'auto', paddingTop: spacing.sm, flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 66 },
  weekCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  weekBar: { width: '100%', borderRadius: 4 },
  weekDay: { fontSize: 10, lineHeight: 12 },
  weight: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 14 },
  weightText: { gap: 4 },
  weightChart: { width: 96 },
});
