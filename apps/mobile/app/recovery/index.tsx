import { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { MuscleMap, viewForHead, type MuscleMapValue, type MuscleMapView } from '@/features/recovery/components/MuscleMap';
import { MuscleMapSkeleton } from '@/features/recovery/components/MuscleMapSkeleton';
import { HeadRow, RegionChips, SwatchLegend } from '@/features/recovery/components/RecoveryParts';
import {
  RECOVERY_BANDS,
  RECOVERY_REGIONS,
  daysSinceLastSet,
  regionOfHead,
  useRecovery,
  useRecoveryColors,
  type RecoveryRegion,
} from '@/features/recovery/useRecovery';
import { useCanSync } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import { Card, FadeIn, GlassButton, GroupedList, ListRow, Screen, SkeletonRows, Text, radii, spacing, useTheme } from '@/ui';

const TOTAL = workout.MUSCLE_HEAD_CODES.length;
const FIGURE_HEIGHT = 396;

/** Phục hồi – mockup 9c: anatomical figure (41 zones → 37 heads), most fatigued, by region (WRK-10). */
export default function RecoveryScreen() {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const rc = useRecoveryColors();
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const canSync = useCanSync();
  const recovery = useRecovery();
  const [view, setView] = useState<MuscleMapView>('front');
  const [picked, setPicked] = useState<workout.MuscleHeadCode | null>(null);
  const [region, setRegion] = useState<RecoveryRegion | null>(null);

  const heads = recovery.heads;
  const values: Partial<Record<workout.MuscleHeadCode, MuscleMapValue>> = {};
  for (const code of workout.MUSCLE_HEAD_CODES) {
    values[code] = { percent: heads[code].recoveryPct, color: rc[heads[code].band] };
  }
  const tired = workout.MUSCLE_HEAD_CODES.filter((h) => heads[h].band !== 'ready').sort(
    (a, b) => heads[a].recoveryPct - heads[b].recoveryPct
  );
  const selected = picked ?? tired[0] ?? 'chest_upper';
  const activeRegion = region ?? regionOfHead(selected);
  const sel = heads[selected];
  const days = daysSinceLastSet(recovery.sets);
  const ready = recovery.readyGroups.map((g) => names.group(g));

  const choose = (head: workout.MuscleHeadCode) => {
    setPicked(head);
    setRegion(regionOfHead(head));
    setView((v) => viewForHead(head, v));
  };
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

  return (
    <Screen
      title={t('recovery.title')}
      eyebrow={ready.length ? t('recovery.readyToday', { groups: ready.join(' · ') }) : t('recovery.noneReady')}
      headerRight={
        <GlassButton
          symbol="list.bullet.rectangle"
          accessibilityLabel={t('recovery.map')}
          onPress={() => router.push('/recovery/map')}
        />
      }>
      <PushedHeader />
      {!canSync ? <PreviewNote /> : null}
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
                selected={selected}
                onPressHead={choose}
                height={FIGURE_HEIGHT}
                accessibilityLabel={figureA11y}
              />
            </FadeIn>
          )}
        </View>
        <View style={[styles.stat, styles.statLeft]} pointerEvents="none">
          <Text variant="metric">{days === null ? '–' : fmt.num(days, 0)}</Text>
          <Text variant="caption" weight="600" color="secondary" style={styles.statLabel}>
            {t('recovery.statDays')}
          </Text>
        </View>
        <View style={[styles.stat, styles.statRight]} pointerEvents="none">
          <Text variant="metric" align="right">
            {t('recovery.freshCount', { ready: TOTAL - tired.length, total: TOTAL })}
          </Text>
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('recovery.openDetail', { name: names.headFull(selected), level: levelText(sel) })}
          accessibilityLiveRegion="polite"
          onPress={() => openDetail(selected)}
          style={({ pressed }) => [
            styles.selChip,
            { backgroundColor: colors.surfaceNested, borderColor: colors.separator, opacity: pressed ? 0.7 : 1 },
          ]}>
          <Text variant="footnote" weight="600" align="right" numberOfLines={2}>
            {names.headFull(selected)}
          </Text>
          <View style={styles.selLevel}>
            <View style={[styles.dot, { backgroundColor: rc[sel.band] }]} />
            <Text variant="caption" color="secondary" numberOfLines={1}>
              {levelText(sel)}
            </Text>
          </View>
        </Pressable>
      </Card>

      <SwatchLegend
        items={RECOVERY_BANDS.map((b) => ({ key: b, color: rc[b], label: t(`recovery.band.${b}`) }))}
      />
      {recovery.sets.length === 0 && !recovery.isLoading ? (
        <Text variant="footnote" color="secondary">
          {t('recovery.empty')}
        </Text>
      ) : null}

      {recovery.isLoading ? (
        <SkeletonRows rows={3} header icon subtitle value />
      ) : (
        <FadeIn>
          <GroupedList header={t('recovery.mostTired')} footer={tired.length ? undefined : t('recovery.allReady')}>
            {tired.slice(0, 5).map((h) => (
              <HeadRow
                key={h}
                head={heads[h]}
                title={names.headFull(h)}
                subtitle={names.muscle(heads[h].muscle)}
                color={rc[heads[h].band]}
                selected={h === selected}
                onPress={() => choose(h)}
              />
            ))}
          </GroupedList>
        </FadeIn>
      )}

      <View style={{ gap: spacing.sm }}>
        <Text variant="title" accessibilityRole="header">
          {t('recovery.byRegion')}
        </Text>
        <RegionChips
          value={activeRegion}
          onChange={setRegion}
          dotColor={(r) => {
            const worst = RECOVERY_REGIONS[r].reduce((a, h) => Math.min(a, heads[h].recoveryPct), 100);
            return rc[workout.recoveryBand(worst)];
          }}
        />
      </View>
      <GroupedList>
        {RECOVERY_REGIONS[activeRegion].map((h) => (
          <HeadRow
            key={h}
            head={heads[h]}
            title={names.headFull(h)}
            subtitle={names.muscle(heads[h].muscle)}
            color={rc[heads[h].band]}
            selected={h === selected}
            onPress={() => choose(h)}
            onLongPress={() => openDetail(h)}
          />
        ))}
      </GroupedList>
      <Text variant="footnote" color="secondary">
        {t('recovery.hint')}
      </Text>

      <GroupedList>
        <ListRow
          icon="figure.arms.open"
          iconColor={colors.icon.indigo}
          title={t('recovery.map')}
          subtitle={t('recovery.mapSubtitle')}
          onPress={() => router.push('/recovery/map')}
        />
        <ListRow
          icon="chart.line.uptrend.xyaxis"
          iconColor={colors.icon.green}
          title={t('report.title')}
          subtitle={t('report.entrySubtitle')}
          onPress={() => router.push('/progress/strength')}
        />
        <ListRow
          icon="chart.bar.fill"
          iconColor={colors.icon.teal}
          title={t('recovery.volumeZones')}
          onPress={() => router.push('/recovery/volume')}
        />
      </GroupedList>

      <Text variant="caption" color="tertiary">
        {t('recovery.disclaimer')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: { height: FIGURE_HEIGHT + 44, borderRadius: radii.group, overflow: 'hidden' },
  figure: { position: 'absolute', top: 10, left: 0, right: 0, alignItems: 'center' },
  stat: { position: 'absolute', top: 16, gap: 2, maxWidth: 110 },
  statLeft: { left: 16 },
  statRight: { right: 16, alignItems: 'flex-end' },
  statLabel: { textTransform: 'uppercase', letterSpacing: 0.4 },
  flip: { position: 'absolute', left: 14, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  selChip: {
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
    gap: 2,
  },
  selLevel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
