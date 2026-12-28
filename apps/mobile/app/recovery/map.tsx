import { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { buildBars } from '@/features/progress/chart';
import { BarChart } from '@/features/progress/components/BarChart';
import { MuscleMapSkeleton } from '@/features/recovery/components/MuscleMapSkeleton';
import { MuscleMap, viewForHead, type MuscleMapValue, type MuscleMapView } from '@/features/recovery/components/MuscleMap';
import { PeriodPicker } from '@/features/recovery/components/PeriodPicker';
import { SwatchLegend } from '@/features/recovery/components/RecoveryParts';
import {
  VOLUME_STEPS,
  daysNeededFor,
  useSetsCovering,
  usePeriodLabel,
  useTimeZone,
  useVolumeColors,
  volumeRangeLabel,
  volumeStep,
} from '@/features/recovery/useTrainingReport';
import { BODY_ORDER } from '@/features/recovery/useRecovery';
import { todayLocal, useCanSync } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { ErrorCard, LoadingCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { formatShortDate } from '@/features/workout/format';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import {
  Card,
  FadeIn,
  GlassButton,
  GroupedList,
  ListRow,
  MIN_TOUCH,
  ProgressBar,
  Screen,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const FIGURE_HEIGHT = 380;

/**
 * Bản đồ cơ – the 9c figure coloured by the sets of a day / week / month (replaces mockups 13–14).
 * Tap a muscle → sessions, exercises, sets and load for that muscle in the period, vs the one before.
 */
export default function MuscleMapScreen() {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const canSync = useCanSync();
  const tz = useTimeZone();
  const label = usePeriodLabel();
  const vc = useVolumeColors();
  const [period, setPeriod] = useState<workout.Period>(() => workout.periodOf('week', todayLocal()));
  const [view, setView] = useState<MuscleMapView>('front');
  const [selected, setSelected] = useState<workout.MuscleHeadCode>('chest_upper');
  /** null = whole muscle, otherwise one head of it. */
  const [headOnly, setHeadOnly] = useState<workout.MuscleHeadCode | null>(null);
  const training = useSetsCovering(daysNeededFor(period));

  const muscle = workout.muscleOfHead(selected);
  const muscleHeads = workout.MUSCLE_HEADS_BY_MUSCLE[muscle];
  const prevPeriod = workout.shiftPeriod(period, -1);

  const { headSets, activity, previous, byMuscle, total } = useMemo(() => {
    const focusHeads = headOnly ? [headOnly] : workout.MUSCLE_HEADS_BY_MUSCLE[muscle];
    const before = workout.shiftPeriod(period, -1);
    const headSets = workout.headSetsInPeriod(training.sets, period, tz);
    // Same counting as the detail card: each set once, weighted by its largest stimulus on the muscle.
    const byMuscle = BODY_ORDER.map((m) => ({
      muscle: m,
      sets: workout.muscleActivity(training.sets, workout.MUSCLE_HEADS_BY_MUSCLE[m], period, tz).weightedSets,
    })).sort((a, b) => b.sets - a.sets);
    return {
      headSets,
      byMuscle,
      activity: workout.muscleActivity(training.sets, focusHeads, period, tz),
      previous: workout.muscleActivity(training.sets, focusHeads, before, tz),
      total: workout.muscleActivity(training.sets, workout.MUSCLE_HEAD_CODES, period, tz),
    };
  }, [training.sets, period, headOnly, muscle, tz]);

  const values: Partial<Record<workout.MuscleHeadCode, MuscleMapValue>> = {};
  const maxSets = Math.max(1, ...Object.values(headSets));
  for (const code of workout.MUSCLE_HEAD_CODES) {
    values[code] = { percent: (headSets[code] / maxSets) * 100, color: vc[volumeStep(headSets[code], period.kind)] };
  }

  const choose = (head: workout.MuscleHeadCode) => {
    setSelected(head);
    setHeadOnly(null);
    setView((v) => viewForHead(head, v));
  };
  const chooseMuscle = (m: workout.MuscleCode) => {
    const heads = workout.MUSCLE_HEADS_BY_MUSCLE[m];
    const best = heads.reduce((a, h) => (headSets[h] > headSets[a] ? h : a), heads[0] as workout.MuscleHeadCode);
    choose(best);
  };

  const setsDelta = Math.round((activity.weightedSets - previous.weightedSets) * 10) / 10;
  const chart = buildBars(
    activity.buckets.map((b) => ({ key: b.date, label: label.bucket(b.date, period.kind), value: b.sets }))
  );
  const sideName = view === 'front' ? t('recovery.front') : t('recovery.back');
  const focusName = headOnly ? names.headFull(headOnly) : names.muscle(muscle);
  const tonnage = (kg: number) =>
    kg >= 1000 ? t('report.tonnes', { value: fmt.num(kg / 1000, 1) }) : t('units.kg', { value: fmt.num(kg, 0) });

  return (
    <Screen title={t('map.title')}>
      <PushedHeader />
      {!canSync ? <PreviewNote /> : null}
      {training.isError ? <ErrorCard onRetry={training.refetch} /> : null}

      <PeriodPicker value={period} onChange={setPeriod} />

      <Card padding={0} style={[styles.stage, { backgroundColor: colors.surface }]}>
        <View style={styles.figure}>
          {training.isLoading ? (
            <MuscleMapSkeleton view={view} height={FIGURE_HEIGHT} />
          ) : (
            <FadeIn>
              <MuscleMap
                view={view}
                values={values}
                pick="max"
                selected={selected}
                onPressHead={choose}
                height={FIGURE_HEIGHT}
                accessibilityLabel={t('map.figureA11y', {
                  side: sideName,
                  period: label.title(period),
                  list: byMuscle
                    .filter((m) => m.sets > 0)
                    .slice(0, 4)
                    .map((m) => `${names.muscle(m.muscle)} ${fmt.num(m.sets, 1)}`)
                    .join(', ') || t('map.nothing'),
                })}
              />
            </FadeIn>
          )}
        </View>
        <View style={[styles.stat, styles.statLeft]} pointerEvents="none">
          <Text variant="metric">{fmt.num(total.sessions, 0)}</Text>
          <Text variant="caption" weight="600" color="secondary" style={styles.statLabel}>
            {t('map.statSessions')}
          </Text>
        </View>
        <View style={[styles.stat, styles.statRight]} pointerEvents="none">
          <Text variant="metric" align="right">
            {fmt.num(total.workingSets, 0)}
          </Text>
          <Text variant="caption" weight="600" color="secondary" align="right" style={styles.statLabel}>
            {t('map.statSets')}
          </Text>
        </View>
        <View style={styles.flip}>
          <GlassButton
            symbol="arrow.triangle.2.circlepath"
            accessibilityLabel={view === 'front' ? t('recovery.flipToBack') : t('recovery.flipToFront')}
            onPress={() => setView((v) => (v === 'front' ? 'back' : 'front'))}
          />
          <Text variant="caption" color="secondary">
            {sideName}
          </Text>
        </View>
      </Card>

      <SwatchLegend
        items={VOLUME_STEPS.map((s) => ({
          key: s,
          color: vc[s],
          label:
            s === 'none'
              ? t('map.volumeNone')
              : `${t(`map.volumeBand.${s}`)} ${volumeRangeLabel(s, period.kind)}`,
        }))}
      />
      <Text variant="caption" color="tertiary" align="center">
        {t('map.legendUnit')}
      </Text>
      {training.isLoading ? <LoadingCard /> : null}

      {/* Selected muscle: what was trained in the period */}
      <Card style={{ gap: spacing.md }}>
        <View style={styles.detailHead}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="title" accessibilityRole="header">
              {focusName}
            </Text>
            <Text variant="footnote" color="secondary">
              {activity.lastAt
                ? t('map.lastTrained', { when: formatShortDate(activity.lastAt, fmt.language) })
                : t('map.notTrainedIn', { period: label.title(period).toLowerCase() })}
            </Text>
          </View>
          <View style={[styles.swatch, { backgroundColor: vc[volumeStep(activity.weightedSets, period.kind)] }]} />
        </View>

        {muscleHeads.length > 1 ? (
          <View style={styles.headChips} accessibilityRole="radiogroup">
            {[null, ...muscleHeads].map((h) => {
              const on = h === headOnly;
              return (
                <Pressable
                  key={h ?? 'all'}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    haptics.selection();
                    setHeadOnly(h);
                    if (h) setSelected(h);
                  }}
                  style={({ pressed }) => [
                    styles.headChip,
                    { backgroundColor: on ? colors.label : colors.surfaceNested, opacity: pressed ? 0.75 : 1 },
                  ]}>
                  <Text variant="footnote" weight="600" color={on ? colors.background : colors.label} numberOfLines={1}>
                    {h ? names.head(h) : t('map.wholeMuscle', { name: names.muscle(muscle) })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={styles.tiles}>
          <StatTile label={t('map.tileSessions')} value={fmt.num(activity.sessions, 0)} />
          <StatTile label={t('map.tileExercises')} value={fmt.num(activity.exercises.length, 0)} />
          <StatTile label={t('map.tileSets')} value={fmt.num(activity.weightedSets, 1)} />
          <StatTile label={t('map.tileLoad')} value={tonnage(activity.tonnageKg)} />
        </View>
        <Text variant="footnote" color="secondary">
          {previous.workingSets === 0 && activity.workingSets === 0
            ? t('map.compareNone', { period: t(`period.previous.${period.kind}`).toLowerCase() })
            : t(setsDelta > 0 ? 'map.compareUp' : setsDelta < 0 ? 'map.compareDown' : 'map.compareSame', {
                delta: fmt.num(Math.abs(setsDelta), 1),
                period: label.title(prevPeriod).toLowerCase(),
                sets: fmt.num(previous.weightedSets, 1),
              })}
        </Text>

        {period.kind !== 'day' && activity.workingSets > 0 ? (
          <BarChart
            chart={chart}
            accessibilityLabel={t('map.chartA11y', {
              name: focusName,
              values: activity.buckets
                .filter((b) => b.sets > 0)
                .map((b) => `${label.bucket(b.date, period.kind)}: ${fmt.num(b.sets, 1)}`)
                .join(', '),
            })}
          />
        ) : null}
      </Card>

      <GroupedList
        header={t('map.exercisesHeader', { count: activity.exercises.length })}
        footer={activity.exercises.length ? t('map.exercisesFooter') : t('map.exercisesEmpty')}>
        {activity.exercises.map((e) => (
          <ListRow
            key={e.slug}
            icon="dumbbell.fill"
            iconColor={colors.icon.indigo}
            title={names.exerciseEn(e.slug)}
            subtitleLines={3}
            subtitle={names.exerciseSub(
              e.slug,
              t('units.sets', { count: e.sets }),
              e.bestLoadKg !== null ? t('map.best', { load: fmt.kg(e.bestLoadKg) }) : t('session.bodyweight'),
              e.days > 1 ? t('map.days', { count: e.days }) : null,
              e.stimulus < 1 ? t('map.secondary') : null,
            )}
            value={e.tonnageKg > 0 ? tonnage(e.tonnageKg) : undefined}
            chevron
            onPress={() => router.push({ pathname: '/exercises/[slug]', params: { slug: e.slug, tab: 'history' } })}
          />
        ))}
      </GroupedList>

      <GroupedList header={t('map.byMuscleHeader', { period: label.title(period).toLowerCase() })}>
        {byMuscle.map((m) => {
          return (
            <Pressable
              key={m.muscle}
              accessibilityRole="button"
              accessibilityState={{ selected: m.muscle === muscle }}
              accessibilityLabel={t('map.muscleRowA11y', { name: names.muscle(m.muscle), sets: fmt.num(m.sets, 1) })}
              onPress={() => chooseMuscle(m.muscle)}
              style={({ pressed }) => [
                styles.muscleRow,
                { backgroundColor: m.muscle === muscle ? colors.fill : 'transparent', opacity: pressed ? 0.7 : 1 },
              ]}>
              <View style={[styles.dot, { backgroundColor: vc[volumeStep(m.sets, period.kind)] }]} />
              <Text variant="body" style={{ width: 110 }} numberOfLines={1}>
                {names.muscle(m.muscle)}
              </Text>
              <View style={{ flex: 1 }}>
                <ProgressBar progress={Math.min(1, m.sets / maxSetsOf(byMuscle))} color={colors.tint} height={6} />
              </View>
              <Text variant="metric" align="right" style={{ minWidth: 44 }}>
                {fmt.num(m.sets, 1)}
              </Text>
            </Pressable>
          );
        })}
      </GroupedList>
      <Text variant="caption" color="tertiary">
        {t('map.footnote')}
      </Text>
    </Screen>
  );
}

function maxSetsOf(list: readonly { sets: number }[]): number {
  return Math.max(1, ...list.map((m) => m.sets));
}

function StatTile({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.surfaceNested }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="metric" numberOfLines={1}>
        {value}
      </Text>
      <Text variant="caption" color="secondary" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { height: FIGURE_HEIGHT + 44, borderRadius: radii.group, overflow: 'hidden' },
  figure: { position: 'absolute', top: 10, left: 0, right: 0, alignItems: 'center' },
  stat: { position: 'absolute', top: 16, gap: 2, maxWidth: 100 },
  statLeft: { left: 16 },
  statRight: { right: 16, alignItems: 'flex-end' },
  statLabel: { textTransform: 'uppercase', letterSpacing: 0.4 },
  flip: { position: 'absolute', left: 14, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  detailHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  swatch: { width: 14, height: 14, borderRadius: 4, marginTop: 8 },
  headChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  headChip: { minHeight: MIN_TOUCH, paddingHorizontal: spacing.md, borderRadius: radii.pill, justifyContent: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexBasis: '47%', flexGrow: 1, borderRadius: radii.inner, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, gap: 2 },
  muscleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH + 4,
    paddingHorizontal: spacing.lg,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
