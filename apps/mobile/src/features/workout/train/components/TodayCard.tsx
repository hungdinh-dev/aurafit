/**
 * Today's session card of the Train tab (WRK-02 / WRK-06 / WRK-25 FR-1): session name, muscles,
 * time / exercises / place, readiness advice, start button and the program line. Moved out of the
 * route file unchanged in behaviour; the readiness score itself now sits in the recovery hero.
 * Under the start button: "Ghi buổi đã tập" (WRK-26) and "Ghi cardio" (HLT-09).
 */
import { workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useCatalogNames } from '@/features/workout/catalog';
import { PlanExerciseList } from '@/features/workout/components/PlanExerciseList';
import { Button, Card, Chip, FadeIn, Skeleton, SkeletonCard, SkeletonText, SymbolIcon, Text, radii, spacing, useTheme, type SFSymbol } from '@/ui';

/** Muscles named under the session title ("Ngực · Vai · Tay sau"). */
const MAX_MUSCLES = 4;

export interface TodayCardProps {
  /** "Hôm nay · Thứ Bảy". */
  dateLabel: string;
  title: string;
  kindLabel: string;
  exercises: readonly workout.PlannedExercise[];
  replacedCount: number;
  isRestDay: boolean;
  /** Hide the session block on a rest day without a next session. */
  showSession: boolean;
  recommendation: workout.ReadinessRecommendation | null;
  lighter: boolean;
  onToggleLighter: () => void;
  startError: boolean;
  starting: boolean;
  startDisabled: boolean;
  onStart: () => void;
  /** "Lộ trình 8 tuần · …", null without a program (then the template picker shows). */
  programMeta: string | null;
  onPickTemplate: () => void;
  /** WRK-26: "Ghi buổi đã tập" (past-workout form). Hidden when absent. */
  onLogPast?: () => void;
  /** HLT-09: "Ghi cardio" (cardio log screen). Hidden when absent. */
  onLogCardio?: () => void;
  /**
   * Inside today's day card under the week strip (T1b): no card, date or rest-day block of its own –
   * the day card shows those. The session title shows only when `showTitle` (rest day: next session).
   */
  bare?: boolean;
  showTitle?: boolean;
}

export function TodayCard(p: TodayCardProps) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const names = useCatalogNames();
  const muscles = [...new Set(p.exercises.flatMap((e) => workout.getExercise(e.exerciseSlug)?.primaryMuscle ?? []))]
    .slice(0, MAX_MUSCLES)
    .map((m) => names.muscle(m));
  const meta: { key: string; symbol: SFSymbol; label: string }[] = [
    { key: 'time', symbol: 'clock', label: t('train.today.minutes', { value: workout.estimateSessionMinutes(p.exercises) }) },
    { key: 'count', symbol: 'checklist', label: t('train.today.exercises', { count: p.exercises.length }) },
    { key: 'place', symbol: 'dumbbell', label: p.kindLabel },
  ];

  const Wrap = p.bare ? View : Card;
  return (
    <Wrap style={styles.card}>
      {p.bare ? null : (
        <Text variant="footnote" color="secondary">
          {p.dateLabel}
        </Text>
      )}

      {p.showSession ? (
        <View style={styles.block}>
          {!p.bare || p.showTitle ? <Text variant={p.bare ? 'headline' : 'title'}>{p.title}</Text> : null}
          {muscles.length ? (
            <Text variant="subheadline" color="secondary">
              {muscles.join(' · ')}
            </Text>
          ) : null}
          <View style={styles.meta}>
            {meta.map((m) => (
              <View key={m.key} style={[styles.pill, { backgroundColor: colors.fill }]}>
                <SymbolIcon name={m.symbol} size={15} color="label" />
                <Text variant="footnote">{m.label}</Text>
              </View>
            ))}
          </View>
          {p.isRestDay ? null : <PlanExerciseList exercises={p.exercises} />}
          {p.replacedCount > 0 ? (
            <Text variant="footnote" color="secondary">
              {t('plan.replaced', { count: p.replacedCount })}
            </Text>
          ) : null}
        </View>
      ) : null}

      {p.isRestDay && !p.bare ? (
        <View style={styles.block}>
          <Text variant="headline">{t('plan.restDay')}</Text>
          <Text variant="footnote" color="secondary">
            {t('plan.restDayBody')}
          </Text>
        </View>
      ) : null}

      {p.recommendation ? (
        <FadeIn style={styles.advice}>
          <Text variant="footnote" color="secondary">
            {t(`plan.advice.${p.recommendation}`)}
          </Text>
          {p.recommendation === 'lighter_session' ? (
            <Chip
              label={p.lighter ? t('plan.lighterOn') : t('plan.applyLighter')}
              selected={p.lighter}
              symbol="minus.circle"
              onPress={p.onToggleLighter}
            />
          ) : null}
        </FadeIn>
      ) : null}

      {p.startError ? (
        <Text variant="footnote" color="destructive">
          {t('plan.startError')}
        </Text>
      ) : null}

      <Button
        title={p.isRestDay ? t('plan.trainAnyway') : t('start')}
        symbol="figure.strengthtraining.traditional"
        variant={p.isRestDay ? 'tinted' : 'filled'}
        loading={p.starting}
        disabled={p.startDisabled}
        onPress={p.onStart}
      />

      {p.onLogPast || p.onLogCardio ? (
        <View style={styles.secondary}>
          {p.onLogPast ? (
            <Button
              title={t('pastLog.entry.logPast')}
              variant="gray"
              size="medium"
              block
              style={styles.flex}
              onPress={p.onLogPast}
            />
          ) : null}
          {p.onLogCardio ? (
            <Button
              title={t('pastLog.entry.logCardio')}
              variant="gray"
              size="medium"
              block
              style={styles.flex}
              onPress={p.onLogCardio}
            />
          ) : null}
        </View>
      ) : null}

      {p.programMeta ? (
        <Text variant="footnote" color="secondary">
          {p.programMeta}
        </Text>
      ) : (
        <View style={styles.advice}>
          <Text variant="footnote" color="secondary">
            {t('plan.noProgramBody')}
          </Text>
          <Button title={t('plan.pickTemplate')} variant="gray" size="medium" onPress={p.onPickTemplate} />
        </View>
      )}
    </Wrap>
  );
}

/**
 * First load of today's session card: the date label stays, the title, muscles, meta pills, start
 * button and program line pulse in their places.
 */
export function TodayCardSkeleton({ dateLabel }: { dateLabel: string }) {
  return (
    <SkeletonCard style={styles.card}>
      <Text variant="footnote" color="secondary">
        {dateLabel}
      </Text>
      <View style={styles.block}>
        <SkeletonText variant="title" width="55%" />
        <SkeletonText variant="subheadline" width="45%" />
        <View style={styles.meta}>
          {[84, 64, 96].map((w) => (
            <Skeleton key={w} width={w} height={30} radius={15} />
          ))}
        </View>
      </View>
      {/* Large Button: 56 pt pill. */}
      <Skeleton height={56} radius={radii.pill} />
      {/* "Ghi buổi đã tập" / "Ghi cardio": medium 44-pt buttons. */}
      <Skeleton height={44} radius={radii.pill} />
      <SkeletonText variant="footnote" width="55%" />
    </SkeletonCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  block: { gap: spacing.xs },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.xs },
  pill: { height: 30, borderRadius: 15, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  advice: { gap: spacing.sm },
  secondary: { flexDirection: 'row', gap: spacing.sm },
  /** Two buttons share the row: tighter padding than a lone medium button, no icon, so the labels fit. */
  flex: { flex: 1, minWidth: 0, paddingHorizontal: spacing.sm },
});
