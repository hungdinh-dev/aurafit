/**
 * Recovery hero of the Train tab (WRK-25, PO 12/12: "vào trang tập là phải xem được cơ bắp phục
 * hồi"): the 9c front / back figure of the recovery screen at a compact size with the same overlay
 * numbers (days since the last workout, recovered parts x/37), the flip button, the most fatigued
 * part (opens its detail), the legend, readiness and today's suggested focus. A tap on a muscle
 * opens `/recovery/[muscle]`; "Chi tiết" opens the full recovery screen, which lists every part as
 * rows (the accessible way to reach each muscle).
 */
import { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ErrorCard } from '@/features/workout/components/common';
import { useCatalogNames } from '@/features/workout/catalog';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import { Card, FadeIn, GlassButton, RollingNumber, SkeletonText, Text, radii, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { RECOVERY_BANDS, daysSinceLastSet, useRecovery, useRecoveryColors } from '../useRecovery';
import { MuscleMap, viewForHead, type MuscleMapValue, type MuscleMapView } from './MuscleMap';
import { MuscleMapSkeleton } from './MuscleMapSkeleton';
import { SwatchLegend } from './RecoveryParts';

const TOTAL = workout.MUSCLE_HEAD_CODES.length;
/** Compact figure (the recovery screen uses 396). */
const FIGURE_HEIGHT = 320;

export interface HeroReadiness {
  loading: boolean;
  score: number | null;
  band: workout.ReadinessBand;
}

export function RecoveryHero({ readiness }: { readiness: HeroReadiness }) {
  const { t } = useTranslation(['workout', 'coach']);
  const { colors } = useTheme();
  const rc = useRecoveryColors();
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const recovery = useRecovery();
  const readinessRing = useFocusRing(colors.tint);
  const [view, setView] = useState<MuscleMapView>('front');

  const heads = recovery.heads;
  const values = useMemo(() => {
    const out: Partial<Record<workout.MuscleHeadCode, MuscleMapValue>> = {};
    for (const code of workout.MUSCLE_HEAD_CODES) out[code] = { percent: heads[code].recoveryPct, color: rc[heads[code].band] };
    return out;
  }, [heads, rc]);
  const tired = useMemo(
    () =>
      workout.MUSCLE_HEAD_CODES.filter((h) => heads[h].band !== 'ready').sort((a, b) => heads[a].recoveryPct - heads[b].recoveryPct),
    [heads]
  );
  const worst = tired[0] ?? null;
  const days = daysSinceLastSet(recovery.sets);
  const ready = recovery.readyGroups.map((g) => names.group(g));

  const openDetail = (head: workout.MuscleHeadCode) =>
    router.push({ pathname: '/recovery/[muscle]', params: { muscle: workout.muscleOfHead(head), head } });

  const sideName = view === 'front' ? t('recovery.front') : t('recovery.back');
  const sideTired = tired
    .filter((h) => viewForHead(h, view) === view)
    .slice(0, 4)
    .map((h) => `${names.headFull(h)} ${Math.round(heads[h].recoveryPct)} %`);
  const figureA11y = sideTired.length
    ? t('recovery.figureA11y', { side: sideName, total: TOTAL, list: sideTired.join(', ') })
    : t('recovery.figureA11yReady', { side: sideName });
  const levelText = (h: workout.HeadRecovery) =>
    h.lastTrainedAt === null
      ? t('recovery.notTrained')
      : t('recovery.chipLevel', { level: t(`recovery.band.${h.band}`), pct: Math.round(h.recoveryPct) });
  const freshValue = t('recovery.freshCount', { ready: TOTAL - tired.length, total: TOTAL });
  const daysValue = days === null ? '–' : fmt.num(days, 0);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          {t('train.hero.title')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('train.hero.detailA11y')}
          hitSlop={8}
          onPress={() => router.push('/recovery')}
          style={({ pressed }) => [styles.headLink, { opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="subheadline" color="tint">
            {t('train.hero.detail')} ›
          </Text>
        </Pressable>
      </View>

      {recovery.isError ? <ErrorCard onRetry={recovery.refetch} /> : null}

      <Card padding={0} style={[styles.stage, { backgroundColor: colors.surface }]}>
        <View style={styles.figure}>
          {recovery.isLoading ? (
            <MuscleMapSkeleton view={view} height={FIGURE_HEIGHT} />
          ) : (
            <FadeIn>
              <MuscleMap
                view={view}
                values={values}
                selected={worst}
                onPressHead={openDetail}
                height={FIGURE_HEIGHT}
                accessibilityLabel={figureA11y}
              />
            </FadeIn>
          )}
        </View>
        <View style={[styles.stat, styles.statLeft]} pointerEvents="none">
          {recovery.isLoading ? (
            <SkeletonText variant="metric" width={36} />
          ) : (
            <RollingNumber value={daysValue} variant="metric" accessibilityLabel={`${daysValue} ${t('recovery.statDays')}`} />
          )}
          <Text variant="caption" weight="600" color="secondary" style={styles.statLabel}>
            {t('recovery.statDays')}
          </Text>
        </View>
        <View style={[styles.stat, styles.statRight]} pointerEvents="none">
          {recovery.isLoading ? (
            <SkeletonText variant="metric" width={64} />
          ) : (
            <RollingNumber value={freshValue} variant="metric" accessibilityLabel={`${freshValue} ${t('recovery.statFresh')}`} />
          )}
          <Text variant="caption" weight="600" color="secondary" align="right" style={styles.statLabel}>
            {t('recovery.statFresh')}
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
        {worst && !recovery.isLoading ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('recovery.openDetail', { name: names.headFull(worst), level: levelText(heads[worst]) })}
            onPress={() => openDetail(worst)}
            style={({ pressed }) => [
              styles.chip,
              { backgroundColor: colors.surfaceNested, borderColor: colors.separator, opacity: pressed ? 0.7 : 1 },
            ]}>
            <Text variant="caption" color="secondary" align="right">
              {t('train.hero.mostTired')}
            </Text>
            <Text variant="footnote" weight="600" align="right" numberOfLines={2}>
              {names.headFull(worst)}
            </Text>
            <View style={styles.chipLevel}>
              <View style={[styles.dot, { backgroundColor: rc[heads[worst].band] }]} />
              <Text variant="caption" color="secondary" numberOfLines={1}>
                {levelText(heads[worst])}
              </Text>
            </View>
          </Pressable>
        ) : null}
      </Card>

      <SwatchLegend items={RECOVERY_BANDS.map((b) => ({ key: b, color: rc[b], label: t(`recovery.band.${b}`) }))} />

      <View style={styles.foot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            readiness.loading
              ? t('state.loading')
              : readiness.score === null
                ? t('plan.readinessNone')
                : t('plan.readinessA11y', { score: readiness.score })
          }
          accessibilityHint={t('coach:readinessInfo.hint')}
          accessibilityState={{ busy: readiness.loading }}
          hitSlop={8}
          onFocus={readinessRing.onFocus}
          onBlur={readinessRing.onBlur}
          onPress={() => router.push('/coach/readiness')}
          style={({ pressed }) => [
            styles.pill,
            { backgroundColor: readiness.band === 'low' ? colors.warningSoft : colors.tintSoft, opacity: pressed ? 0.6 : 1 },
            readinessRing.style,
          ]}>
          {readiness.loading ? (
            <SkeletonText variant="footnote" width={88} />
          ) : (
            <Text variant="footnote" weight="600" color={readiness.band === 'low' ? 'warning' : 'tint'}>
              {readiness.score === null ? t('plan.readinessNone') : `${t('plan.readiness')} ${readiness.score}`} ›
            </Text>
          )}
        </Pressable>
        <Text variant="footnote" color="secondary" style={styles.flex}>
          {ready.length ? t('recovery.readyToday', { groups: ready.join(' · ') }) : t('recovery.noneReady')}
        </Text>
      </View>

      {recovery.sets.length === 0 && !recovery.isLoading ? (
        <Text variant="footnote" color="secondary">
          {t('train.hero.empty')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headLink: { minHeight: 44, justifyContent: 'center' },
  stage: { height: FIGURE_HEIGHT + 44, borderRadius: radii.group, overflow: 'hidden' },
  figure: { position: 'absolute', top: 10, left: 0, right: 0, alignItems: 'center' },
  stat: { position: 'absolute', top: 16, gap: 2, maxWidth: 104 },
  statLeft: { left: 16 },
  statRight: { right: 16, alignItems: 'flex-end' },
  statLabel: { textTransform: 'uppercase', letterSpacing: 0.4 },
  flip: { position: 'absolute', left: 14, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chip: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    maxWidth: 150,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 1,
  },
  chipLevel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  pill: { minHeight: 32, borderRadius: radii.pill, paddingHorizontal: spacing.md, justifyContent: 'center' },
});
