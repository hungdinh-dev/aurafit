import { time } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { WeightLogSheet } from '@/features/health/components/WeightLogSheet';
import { WeightFewCard, WeightHero, WeightTiles, WeightWeeks, WeightWhy } from '@/features/health/components/WeightTrendParts';
import { WeightTrendChart } from '@/features/health/components/WeightTrendChart';
import { useWeightFormat } from '@/features/health/components/weightBits';
import { useWeightTrend } from '@/features/health/useWeightTrend';
import { WEIGHT_RANGES, rangeStart, type WeightRange } from '@/features/health/weightChart';
import { useCanSync } from '@/features/workout/api';
import { ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import {
  Card,
  FadeIn,
  GlassButton,
  Screen,
  SegmentedControl,
  SkeletonCard,
  SkeletonGroup,
  Skeleton,
  Text,
  radii,
  spacing,
  useTheme,
} from '@/ui';

/**
 * Xu hướng cân nặng (PRG-08, WeightTrend board): trend weight vs the last scale reading, 7 / 30-day
 * change, weekly rate against the 0.5–1 % band, distance and ETA to the goal, a 7 days … 1 year
 * chart with the plan line, weekly rows and why the scale moves. "+" opens the weigh-in sheet.
 * Reads `health_samples` directly (not `daily_summaries`, which only has closed days).
 */
export default function WeightTrendScreen() {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const fmt = useWeightFormat();
  const canSync = useCanSync();
  const data = useWeightTrend();
  const { view } = data;
  const [range, setRange] = useState<WeightRange>('30');
  const [sheet, setSheet] = useState<{ open: boolean; key: number }>({ open: false, key: 0 });
  const openSheet = () => setSheet((s) => ({ open: true, key: s.key + 1 }));

  const accent = view.tone === 'warn' ? colors.warning : colors.tint;
  const accentSoft = view.tone === 'warn' ? colors.warningSoft : colors.tintSoft;
  const from = rangeStart(range, view.today, view.first);
  const caption = `${fmt.dm(view.first && view.first > from ? view.first : from)} – ${fmt.dm(view.today)}`;
  const note =
    view.first && range === '90' && view.first > from
      ? t('weightTrend.chart.note90', { date: fmt.dm(view.first) })
      : view.first && range === '365' && view.first > time.addDays(view.today, -364)
        ? t('weightTrend.chart.note365', { days: time.diffDays(view.first, view.today) + 1, date: fmt.dm(view.first) })
        : null;

  return (
    <Screen
      eyebrow={t('weightTrend.eyebrow')}
      title={t('weightTrend.title')}
      headerRight={<GlassButton symbol="plus" accessibilityLabel={t('weightTrend.logA11y')} color={colors.tintText} onPress={openSheet} />}>
      <PushedHeader />
      {!canSync ? <PreviewNote text={t('weightTrend.preview')} /> : null}
      {data.isError ? <ErrorCard message={t('weightTrend.loadError')} onRetry={data.refetch} /> : null}

      {data.isLoading ? (
        <SkeletonGroup style={{ gap: spacing.lg }}>
          <SkeletonCard lines={4} />
          <View style={styles.row}>
            <Skeleton height={120} radius={18} style={styles.flex} />
            <Skeleton height={120} radius={18} style={styles.flex} />
          </View>
          <Skeleton height={320} radius={radii.group} />
        </SkeletonGroup>
      ) : (
        <FadeIn style={{ gap: spacing.lg }}>
          {view.hasTrend ? (
            <>
              <WeightHero view={view} accent={accent} accentSoft={accentSoft} fmt={fmt} />
              <WeightTiles view={view} fmt={fmt} />
            </>
          ) : (
            <WeightFewCard view={view} fmt={fmt} onLog={openSheet} canLog />
          )}

          <Card style={{ gap: spacing.md }}>
            <View style={styles.head}>
              <Text variant="title" accessibilityRole="header">
                {t('weightTrend.chart.title')}
              </Text>
              <Text variant="footnote" color="secondary">
                {caption}
              </Text>
            </View>
            <SegmentedControl
              accessibilityLabel={t('weightTrend.chart.rangeA11y')}
              options={WEIGHT_RANGES.map((r) => ({ value: r, label: t(`weightTrend.chart.range.${r}`) }))}
              value={range}
              onChange={setRange}
            />
            <WeightTrendChart view={view} range={range} accent={accent} fmt={fmt} />
            <View style={styles.legend}>
              <LegendItem swatch={<View style={[styles.dot, { backgroundColor: colors.tertiaryLabel }]} />}>
                {range === '90' || range === '365' ? t('weightTrend.chart.legendScaleWeek') : t('weightTrend.chart.legendScale')}
              </LegendItem>
              {view.hasTrend ? (
                <LegendItem swatch={<View style={[styles.line, { backgroundColor: accent }]} />}>{t('weightTrend.chart.legendTrend')}</LegendItem>
              ) : null}
              {view.hasTrend && view.plan ? (
                <LegendItem swatch={<View style={[styles.dash, { borderColor: colors.secondaryLabel }]} />}>
                  {t('weightTrend.chart.legendPlan', { from: fmt.dm(view.plan.from), goal: fmt.one(view.plan.toKg), to: fmt.dm(view.plan.to) })}
                </LegendItem>
              ) : null}
            </View>
            {note ? (
              <Text variant="caption" color="tertiary" weight="400">
                {note}
              </Text>
            ) : null}
          </Card>

          {view.hasTrend ? <WeightWeeks view={view} fmt={fmt} /> : null}
          <WeightWhy losing={view.goal?.towards !== 'up'} onOpenPlan={() => router.push('/plan/details' as Href)} />
        </FadeIn>
      )}

      <WeightLogSheet
        key={sheet.key}
        visible={sheet.open}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
        weighIns={data.weighIns}
        today={data.today}
        canSave={canSync}
      />
    </Screen>
  );
}

function LegendItem({ swatch, children }: { swatch: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={styles.legendItem}>
      {swatch}
      <Text variant="caption" color="secondary" weight="400">
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  line: { width: 16, height: 3, borderRadius: 2 },
  dash: { width: 16, borderTopWidth: 1.5, borderStyle: 'dashed' },
});
