import { time, workout } from '@aurafit/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { TrendChart } from '@/features/progress/components/TrendChart';
import { ExerciseChangeRow } from '@/features/progress/components/ExerciseChangeRow';
import { MAX_WEEKS, WeekBars } from '@/features/progress/components/WeekBars';
import { SectionHead } from '@/features/progress/components/WeekReportSections';
import { useReportFormat } from '@/features/progress/reportFormat';
import { RANGE_DAYS, asReportRange, rangeWindow } from '@/features/progress/strength';
import { useCompletedSets } from '@/features/progress/useWeekReport';
import { useTimeZone } from '@/features/recovery/useTrainingReport';
import { todayLocal, useCanSync } from '@/features/workout/api';
import { EmptyCard, ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { Button, Card, Chip, FadeIn, GroupedList, Screen, SkeletonCard, SkeletonRows, Text, spacing } from '@/ui';

const asMuscle = (v: unknown): workout.MuscleCode => workout.MUSCLE_CODES.find((m) => m === v) ?? 'chest';

/**
 * Sự phát triển nhóm cơ (WRK-45, board BT2): strength of one muscle over the range of the strength
 * report, its sets per week and every exercise in real kg. The chest can be read part by part.
 * `?m=` muscle, `?range=` 4w / 3m / 6m / 1y.
 */
export default function MuscleProgressScreen() {
  const f = useReportFormat();
  const { t, names, mf } = f;
  const params = useLocalSearchParams<{ m?: string; range?: string }>();
  const muscle = asMuscle(params.m);
  const range = asReportRange(params.range);
  const canSync = useCanSync();
  const tz = useTimeZone();
  const today = todayLocal();
  const [part, setPart] = useState<workout.MuscleHeadCode | null>(null);
  const [day, setDay] = useState<string | null>(null);
  // A few days more: the first week of the range is counted from its Monday.
  const { sets, isLoading, isError, refetch } = useCompletedSets(RANGE_DAYS[range] + 7);

  const data = useMemo(
    () => workout.muscleStrength(sets, muscle, part, rangeWindow(range, today), tz),
    [sets, muscle, part, range, today, tz]
  );
  const parts = workout.MUSCLE_PARTS[muscle];
  const title = names.muscle(muscle);
  const scope = part ? names.headFull(part) : title;

  const monday = time.startOfWeek(today);
  // The running week only shows once it has sets: an empty bar would read as a drop.
  const weeks = data.weeks.filter((w) => w.week !== monday || w.sets > 0).slice(-MAX_WEEKS);
  const lastWeek = weeks[weeks.length - 1];
  const { setsMin, setsMax } = workout.defaultVolumeTarget(muscle);

  // Why there is no strength number: nothing to compare yet, only assisting sets, or never trained.
  const why = data.exercises.length ? 'compare' : data.assisting.length ? 'exercise' : 'untrained';

  const points = data.points.map((p) => ({ date: p.date, value: p.pct }));
  const found = points.findIndex((p) => p.date === day);
  const index = found >= 0 ? found : points.length - 1;
  const point = points[index];
  const color = !point || Math.round(point.value) === 0 ? 'label' : point.value > 0 ? 'success' : 'destructive';
  const spoken = (p: { date: string; value: number }) => `${f.dayMonth(p.date)}: ${f.pct(p.value)}`;

  return (
    <Screen title={title}>
      <PushedHeader />
      {!canSync ? <PreviewNote /> : null}
      {parts ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow} contentContainerStyle={styles.chips}>
          {[null, ...parts].map((p) => (
            <Chip
              key={p ?? 'all'}
              label={p ? names.headFull(p) : t('muscleReport.whole', { muscle: title.toLowerCase() })}
              selected={p === part}
              onPress={() => {
                setPart(p);
                setDay(null);
              }}
            />
          ))}
        </ScrollView>
      ) : null}

      {isLoading ? (
        <>
          <SkeletonCard lines={7} />
          <SkeletonRows rows={4} subtitle />
        </>
      ) : isError ? (
        <ErrorCard onRetry={refetch} />
      ) : (
        <FadeIn key={part ?? 'all'} style={styles.page}>
          {point ? (
            <Card style={styles.card}>
              <View style={styles.hero}>
                <View style={styles.flex}>
                  <Text variant="footnote" color="secondary">
                    {t('muscleReport.strength')} · {t(`muscleReport.range.${range}`)}
                  </Text>
                  <View style={styles.value}>
                    <Text variant="metricLarge" color={color} numberOfLines={1} style={styles.number}>
                      {f.pct(point.value)}
                    </Text>
                    <Text variant="subheadline" color="secondary">
                      {t(index === 0 ? 'muscleReport.start' : 'muscleReport.until', { date: f.dayMonth(point.date) })}
                    </Text>
                  </View>
                </View>
                <View style={styles.used}>
                  <Text variant="headline">
                    {data.usedCount}/{data.exercises.length}
                  </Text>
                  <Text variant="caption" color="secondary">
                    {t('muscleReport.used')}
                  </Text>
                </View>
              </View>
              <TrendChart
                key={`${muscle}-${part}`}
                points={points}
                selected={index}
                onSelect={(i) => setDay(points[i]!.date)}
                formatY={f.pct}
                formatX={f.dayMonth}
                minStep={5}
                accessibilityLabel={t('report.chartA11y', { name: scope, values: points.map(spoken).join(', ') })}
                valueText={spoken(point)}
              />
              {points.length < 5 ? (
                <Text variant="footnote" color="secondary">
                  {t('muscleReport.early', { count: points.length })}
                </Text>
              ) : null}
            </Card>
          ) : (
            <EmptyCard
              symbol="chart.line.uptrend.xyaxis"
              title={t(`muscleReport.none.${why}`, { muscle: scope.toLowerCase() })}
              body={t(`muscleReport.none.${why}Body`)}>
              {data.exercises.length ? null : (
                <Button title={t('muscleReport.none.library')} variant="gray" onPress={() => router.push('/exercises')} />
              )}
            </EmptyCard>
          )}

          {lastWeek ? (
            <View style={styles.section}>
              <SectionHead
                title={t('muscleReport.weeks.title')}
                note={[
                  t(lastWeek.week === monday ? 'muscleReport.weeks.current' : 'muscleReport.weeks.latest', {
                    week: f.week(lastWeek.week),
                    sets: f.num(lastWeek.sets, 1),
                  }),
                  lastWeek.sets >= setsMin && lastWeek.sets <= setsMax ? t('muscleReport.weeks.inTarget') : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
              />
              <Card style={styles.card}>
                <WeekBars
                  weeks={weeks}
                  label={f.dayMonth}
                  value={(v) => f.num(v, 1)}
                  accessibilityLabel={weeks.map((w) => `${f.week(w.week)}: ${f.num(w.sets, 1)}`).join(', ')}
                />
                <Text variant="caption" color="secondary">
                  {t('muscleReport.weeks.note', { total: mf.tonnage(data.tonnageKg) })}
                </Text>
              </Card>
            </View>
          ) : null}

          {data.exercises.length || data.assisting.length ? (
            <View style={styles.section}>
              <SectionHead
                title={t(data.exercises.length ? 'muscleReport.exercises.title' : 'muscleReport.exercises.assisting')}
                note={t(data.exercises.length ? 'muscleReport.exercises.note' : 'muscleReport.exercises.assistingNote')}
              />
              <GroupedList>
                {(data.exercises.length ? data.exercises : data.assisting).map((e) => (
                  <ExerciseChangeRow key={e.slug} progress={e} />
                ))}
              </GroupedList>
            </View>
          ) : null}

          <Text variant="caption" color="secondary">
            {t('muscleReport.rule')}
          </Text>
        </FadeIn>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 28 },
  section: { gap: spacing.md },
  card: { gap: spacing.md },
  // Bleeds to the screen edge, so a cut chip shows that the row scrolls.
  chipsRow: { marginHorizontal: -spacing.gutter, flexGrow: 0 },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.gutter },
  hero: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  value: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.sm },
  number: { fontSize: 40, lineHeight: 48 },
  used: { alignItems: 'flex-end' },
});
