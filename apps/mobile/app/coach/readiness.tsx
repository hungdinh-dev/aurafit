import { workout } from '@aurafit/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { FactorRow, InfoRow, StatusPill, type PillTone } from '@/features/coach/components/ScoreParts';
import { localToday } from '@/features/coach/lib/clock';
import { readinessCoverage, readinessFactorRows } from '@/features/coach/readiness';
import { useTodayReadiness } from '@/features/coach/useTodayReadiness';
import { useTrainingDay } from '@/features/energy/useTrainingDay';
import { useCatalogNames } from '@/features/workout/catalog';
import { useWorkoutStore } from '@/features/workout/store';
import { isShortOn } from '@/features/workout/train/shortVersion';
import {
  Button,
  Card,
  Chip,
  FadeIn,
  GroupedList,
  Screen,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Text,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

const BAND_TONE: Record<workout.ReadinessBand, PillTone> = { low: 'warning', normal: 'neutral', high: 'tint' };
const BAND_ICON: Record<workout.ReadinessBand, SFSymbol> = {
  low: 'exclamationmark.circle',
  normal: 'minus.circle',
  high: 'checkmark.circle.fill',
};

/**
 * Sẵn sàng tập – cách tính (screen 66, WRK-06): every readiness signal with its value, 0–100
 * score and share, the ones not counted today, and what the result means for today's session.
 * Too few signals: no number, only what is known and what is still needed.
 */
export default function ReadinessScreen() {
  const { t } = useTranslation(['coach', 'workout', 'today']);
  const router = useRouter();
  const { colors } = useTheme();
  const names = useCatalogNames();
  const today = localToday();
  const lighter = useWorkoutStore((s) => s.lighter);
  const setLighter = useWorkoutStore((s) => s.setLighter);

  const readiness = useTodayReadiness(today);
  const { result, input, plan, muscles } = readiness;
  // The 20-minute version is easy enough: "lighter" does nothing on top of it (Train tab, HLT-02).
  const isShort = isShortOn(useWorkoutStore((s) => s.shortDate), today, plan.exercises);
  const { trainingDay, isLoading: trainingLoading } = useTrainingDay(today);
  const isLoading = readiness.isLoading || trainingLoading;
  const known = result.score !== null;
  const rows = readinessFactorRows(result, input);
  const counted = rows.filter((r) => r.counted);
  const missing = rows.filter((r) => !r.counted);
  const coverage = readinessCoverage(result);
  const band = t(`coach:readinessInfo.band.${result.band}`);

  const sessionName =
    plan.done?.name ??
    plan.target?.name ??
    names.templateSession(plan.sample.templateSlug, plan.sample.rotationIndex);
  const muscleList = muscles
    .map((m) => t('coach:readinessInfo.muscle', { name: names.muscle(m.code), pct: m.recoveryPct }))
    .join(' · ');

  return (
    <>
      <BackHeader />
      <Screen title={t('coach:readinessInfo.title')}>
        <Card style={styles.card}>
          {isLoading ? (
            <SkeletonGroup style={styles.card}>
              <View style={styles.skeletonScoreLine}>
                <SkeletonText variant="metricLarge" width={72} />
                <Skeleton width={96} height={28} radius={radii.pill} />
              </View>
              <SkeletonText variant="subheadline" width="80%" />
              <SkeletonText variant="footnote" width="60%" />
            </SkeletonGroup>
          ) : (
            <FadeIn style={styles.card}>
              {result.score === null ? (
                <View style={styles.gapSm}>
                  <Text variant="headline">{t('coach:readinessInfo.none')}</Text>
                  <Text variant="subheadline" color="secondary">
                    {t('coach:readinessInfo.noneBody', { min: workout.READINESS_MIN_FACTORS })}
                  </Text>
                </View>
              ) : (
                <>
                  <View
                    accessible
                    accessibilityLabel={t('coach:readinessInfo.scoreA11y', { score: result.score, band })}
                    style={styles.scoreLine}>
                    <Text variant="metricLarge">{result.score}</Text>
                    <Text variant="headline" color="secondary">
                      {t('today:scoreOutOf')}
                    </Text>
                    <View style={styles.pillWrap}>
                      <StatusPill label={band} tone={BAND_TONE[result.band]} icon={BAND_ICON[result.band]} />
                    </View>
                  </View>
                  <Text variant="subheadline" weight="600">
                    {t(`workout:plan.advice.${result.recommendation}`)}
                  </Text>
                </>
              )}
              <Text variant="footnote" color="secondary">
                {known
                  ? [
                      t(`coach:readinessInfo.confidence.${coverage.confidence}`),
                      t('coach:readinessInfo.coverage', { counted: coverage.counted, total: coverage.total, pct: coverage.pct }),
                    ].join(' · ')
                  : t('coach:readinessInfo.known', { counted: coverage.counted, total: coverage.total })}
              </Text>
            </FadeIn>
          )}
        </Card>

        {isLoading ? (
          <SkeletonGroup>
            <GroupedList header={t('coach:readinessInfo.whyHeader')}>
              {FACTOR_SKELETON_WIDTHS.map((w, i) => (
                <View key={i} style={[styles.factor, styles.factorSkeleton]}>
                  <Skeleton width={30} height={30} radius={radii.tile} />
                  <View style={styles.factorSkeletonBody}>
                    <View style={styles.factorSkeletonTitle}>
                      <SkeletonText width={w} style={styles.flex} />
                      <SkeletonText variant="metric" width={40} />
                    </View>
                    <Skeleton height={6} radius={3} />
                    <SkeletonText variant="footnote" width="85%" />
                    <SkeletonText variant="footnote" width="55%" />
                  </View>
                </View>
              ))}
            </GroupedList>
          </SkeletonGroup>
        ) : counted.length > 0 || missing.length > 0 ? (
          <FadeIn style={styles.block}>
            {counted.length > 0 ? (
              <GroupedList
                header={t(known ? 'coach:readinessInfo.whyHeader' : 'coach:readinessInfo.knownHeader')}
                footer={known ? t('coach:readinessInfo.whyFooter') : undefined}>
                {counted.map((row) => (
                  <View key={row.code} style={styles.factor}>
                    <FactorRow row={row} showShare={known} />
                  </View>
                ))}
              </GroupedList>
            ) : null}

            {missing.length > 0 ? (
              <GroupedList header={t('coach:readinessInfo.missingHeader')} footer={t('coach:readinessInfo.missingFooter')}>
                {missing.map((row) => (
                  <InfoRow
                    key={row.code}
                    icon="questionmark.circle"
                    iconColor={colors.icon.gray}
                    title={t(`coach:readinessInfo.factors.${row.code}`)}
                    body={row.missing ? t(`coach:readinessInfo.missing.${row.missing}`) : undefined}
                    onPress={
                      row.missing === 'no_sleep' || row.missing === 'no_quality' ? () => router.push('/health/log') : undefined
                    }
                  />
                ))}
              </GroupedList>
            ) : null}
          </FadeIn>
        ) : null}

        <Card style={styles.card}>
          <Text variant="headline" accessibilityRole="header">
            {t('coach:readinessInfo.planHeader')}
          </Text>
          {isLoading ? (
            <SkeletonGroup style={styles.card}>
              <SkeletonText variant="subheadline" width="75%" />
              <SkeletonText lines={2} variant="footnote" />
            </SkeletonGroup>
          ) : (
            <FadeIn style={styles.card}>
              <Text variant="subheadline">
                {trainingDay
                  ? t('coach:readinessInfo.session', { name: sessionName })
                  : t('coach:readinessInfo.restDay', { name: sessionName })}
              </Text>
              {muscleList ? (
                <Text variant="footnote" color="secondary">
                  {t('coach:readinessInfo.muscles', { list: muscleList })}
                </Text>
              ) : null}
            </FadeIn>
          )}
          {known ? (
            <Text variant="footnote" color="secondary">
              {t('coach:readinessInfo.bands', {
                low: workout.READINESS_LOW,
                highMinus: workout.READINESS_HIGH - 1,
                high: workout.READINESS_HIGH,
              })}
            </Text>
          ) : null}
          {!isLoading && result.recommendation === 'lighter_session' && !isShort ? (
            <Chip
              label={lighter ? t('workout:plan.lighterOn') : t('workout:plan.applyLighter')}
              selected={lighter}
              symbol="minus.circle"
              onPress={() => setLighter(!lighter)}
            />
          ) : null}
          <View style={styles.actions}>
            <Button
              title={t('coach:readinessInfo.openTrain')}
              symbol="figure.strengthtraining.traditional"
              size="medium"
              onPress={() => router.dismissTo('/train')}
            />
            <Button
              title={t('coach:readinessInfo.openRecovery')}
              symbol="bolt.heart.fill"
              variant="gray"
              size="medium"
              onPress={() => router.push('/recovery')}
            />
          </View>
        </Card>
      </Screen>
    </>
  );
}

const FACTOR_SKELETON_WIDTHS = ['46%', '58%', '38%'] as const;

const styles = StyleSheet.create({
  /** Same gap as the Screen's direct children (default 20). */
  block: { gap: 20 },
  flex: { flex: 1 },
  card: { gap: spacing.md },
  skeletonScoreLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  factorSkeleton: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  factorSkeletonBody: { flex: 1, minWidth: 0, gap: spacing.xs },
  factorSkeletonTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  gapSm: { gap: spacing.sm },
  scoreLine: { flexDirection: 'row', alignItems: 'baseline', gap: 2, flexWrap: 'wrap' },
  pillWrap: { marginLeft: spacing.md, alignSelf: 'center' },
  factor: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
