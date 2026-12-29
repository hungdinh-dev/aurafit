/**
 * "Điểm" part of the Tiến độ tab (PRG-11, board TD4): average daily score with the 18-week heat map
 * (PRG-03) and the week in review (PRG-04). A day without enough data is outlined and stays out of
 * every number.
 */
import { time } from '@aurafit/core';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import { todayLocal } from '@/features/workout/api';
import { ErrorCard } from '@/features/workout/components/common';
import { FadeIn, GroupedList, ListRow, Skeleton, SkeletonGroup, SkeletonText, Text, spacing, useTheme } from '@/ui';

import { useDailyScores } from '../api';
import { heatmapWeeks, weeklyReview } from '../chart';
import { BigNumber } from './BigNumber';
import { SectionHead } from './SectionHead';

const HEAT_WEEKS = 18;
/** Heatmap steps 1–4 as accent opacity over the theme fill (step 0 = empty fill). */
const HEAT_ALPHA = [0, 0.25, 0.45, 0.7, 1] as const;

export function ScoreProgress() {
  const { t } = useTranslation('progress');
  const { colors } = useTheme();
  const f = useFormat();
  const today = todayLocal();
  const heatFrom = time.addDays(time.startOfWeek(today), -7 * (HEAT_WEEKS - 1));
  const scores = useDailyScores(time.addDays(heatFrom, -7));
  const rows = scores.data;

  const heat = useMemo(() => heatmapWeeks(rows ?? [], today, HEAT_WEEKS), [rows, today]);
  const cells = heat.flat();
  const values = cells.flatMap((c) => (c.score === null ? [] : [c.score]));
  const incomplete = cells.filter((c) => c.incomplete).length;
  const avg = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;

  // This week, or last week while this one has no closed day yet.
  const thisWeek = time.startOfWeek(today);
  const lastWeek = time.addDays(thisWeek, -7);
  const current = weeklyReview(rows ?? [], thisWeek);
  const review = current ?? weeklyReview(rows ?? [], lastWeek);
  const reviewWeek = !current && review ? lastWeek : thisWeek;
  const prev = weeklyReview(rows ?? [], time.addDays(reviewWeek, -7));
  const delta = review && prev ? review.avg - prev.avg : null;
  const weekLabel = `${f.dayMonth(reviewWeek)} – ${f.dayMonth(time.addDays(reviewWeek, 6))}`;
  const cell = (level: number) => ({
    backgroundColor: level === 0 ? colors.fill : colors.tint,
    opacity: level === 0 ? 1 : HEAT_ALPHA[level],
  });
  const outline = { borderWidth: 1.5, borderColor: colors.separatorStrong };

  return (
    <View style={styles.wrap}>
      {scores.isError ? <ErrorCard message={t('error')} onRetry={() => void scores.refetch()} /> : null}

      <View style={styles.section}>
        <SectionHead title={t('tab.score.title')} />
        {scores.isLoading ? (
          <SkeletonGroup style={styles.section}>
            <SkeletonText variant="largeTitle" width="60%" />
            <View style={styles.heat}>
              {heat.map((week, w) => (
                <View key={w} style={styles.heatCol}>
                  {week.map((c) => (
                    <Skeleton key={c.date} height={15} radius={4} />
                  ))}
                </View>
              ))}
            </View>
          </SkeletonGroup>
        ) : (
          <FadeIn style={styles.section}>
            <BigNumber
              value={avg === null ? '–' : String(avg)}
              unit={avg === null ? t('tab.score.empty') : t('tab.score.avg', { count: values.length })}
            />
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={t('heatmapA11y', { weeks: HEAT_WEEKS, value: avg ?? '–' })}
              style={styles.heat}>
              {heat.map((week, w) => (
                <View key={w} style={styles.heatCol}>
                  {week.map((c) => (
                    <View key={c.date} style={[styles.cell, c.incomplete ? outline : cell(c.level)]} />
                  ))}
                </View>
              ))}
            </View>
          </FadeIn>
        )}
        <View style={styles.legend} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text variant="caption" color="secondary" style={styles.flex}>
            {t('tab.score.weeks', { weeks: HEAT_WEEKS })}
          </Text>
          <Text variant="caption" color="secondary">
            {t('heatmapLess')}
          </Text>
          {HEAT_ALPHA.map((_, i) => (
            <View key={i} style={[styles.legendCell, cell(i)]} />
          ))}
          <Text variant="caption" color="secondary">
            {t('heatmapMore')}
          </Text>
        </View>
        {incomplete > 0 ? (
          <View style={styles.legend}>
            <View style={[styles.legendCell, outline]} />
            <Text variant="caption" color="secondary" style={styles.flex}>
              {t('tab.score.incomplete', { count: incomplete })}
            </Text>
          </View>
        ) : null}
        <GroupedList plain>
          <ListRow title={t('heatmapHow')} onPress={() => router.push('/coach/score')} />
        </GroupedList>
      </View>

      <View style={styles.section}>
        <View>
          <Text variant="title" accessibilityRole="header">
            {t('tab.score.review')}
          </Text>
          <Text variant="footnote" color="secondary">
            {weekLabel}
          </Text>
        </View>
        {scores.isLoading ? (
          <SkeletonText lines={2} variant="subheadline" />
        ) : review ? (
          <FadeIn style={styles.section}>
            <View style={styles.facts}>
              <Fact value={String(review.avg)} label={t('tab.score.factAvg')} />
              <Fact value={`${review.passed}/${review.days}`} label={t('tab.score.factPassed')} />
              <Fact
                value={String(review.best.total)}
                label={t('tab.score.factBest', {
                  day: new Intl.DateTimeFormat(f.locale, { weekday: 'long' }).format(dateFromLocal(review.best.localDate)),
                })}
              />
            </View>
            {delta !== null ? (
              <Text variant="footnote" color="secondary">
                {t('reviewDelta', { delta: `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${Math.abs(delta)}` })}
              </Text>
            ) : null}
            {review.incomplete > 0 ? (
              <Text variant="footnote" color="secondary">
                {t('tab.score.reviewIncomplete', { count: review.incomplete })}
              </Text>
            ) : null}
          </FadeIn>
        ) : (
          <Text variant="footnote" color="secondary">
            {t('reviewEmpty')}
          </Text>
        )}
      </View>
    </View>
  );
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${value} ${label}`}>
      <Text variant="title" style={styles.tabular}>
        {value}
      </Text>
      <Text variant="footnote" color="secondary">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.section },
  section: { gap: spacing.md },
  flex: { flex: 1 },
  heat: { flexDirection: 'row', gap: 4 },
  heatCol: { flex: 1, gap: 4 },
  cell: { width: '100%', aspectRatio: 1, borderRadius: 4 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendCell: { width: 12, height: 12, borderRadius: 3 },
  facts: { flexDirection: 'row', gap: spacing.md },
  fact: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
});
