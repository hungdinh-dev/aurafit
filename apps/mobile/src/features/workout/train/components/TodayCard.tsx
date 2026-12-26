/**
 * Today's session block of the Train tab (WRK-02 / WRK-06 / WRK-25 FR-1), inside the week strip's
 * day card, which shows the date and the session name. Kept short (PO 26/12): one line with the
 * time, length, exercises and the place (tap to change it for today only), the muscles, "Bắt đầu
 * buổi tập", the exercises, then three text actions: "Đổi buổi" (swap sheet, WRK-36), "Sửa bài" and
 * "Khác" (move the day – screen 69, log a past workout – WRK-26, log cardio – HLT-09). Readiness
 * advice shows only when it asks for something other than training as planned.
 */
import { time, workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useCatalogNames } from '@/features/workout/catalog';
import { PlanExerciseList } from '@/features/workout/components/PlanExerciseList';
import { Button, Chip, FadeIn, PressScale, SymbolIcon, Text, dialog, spacing } from '@/ui';

import { clockToMin } from '../../calendar/timeGrid';

/** Muscles named under the session title ("Ngực · Vai · Tay sau"). */
const MAX_MUSCLES = 4;

export interface TodayCardProps {
  /** Name of the session offered when the day card does not show it (rest day, no program). */
  title: string | null;
  /** Planned start ("18:00:00"), null when none is set. */
  startTime: string | null;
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
  /** Without a program the template picker shows. */
  hasProgram: boolean;
  onPickTemplate: () => void;
  /** Where you train today (today only). */
  onChangePlace: () => void;
  /** Swap sheet. Hidden when absent (today is done). */
  onSwapToday?: () => void;
  /** Exercises and loads of today's session. */
  onEdit?: () => void;
  onChangeDay: () => void;
  onLogPast: () => void;
  onLogCardio: () => void;
}

export function TodayCard(p: TodayCardProps) {
  const { t } = useTranslation('workout');
  const names = useCatalogNames();
  const muscles = [...new Set(p.exercises.flatMap((e) => workout.getExercise(e.exerciseSlug)?.primaryMuscle ?? []))]
    .slice(0, MAX_MUSCLES)
    .map((m) => names.muscle(m));
  const start = clockToMin(p.startTime);
  const facts = [
    start === null ? null : time.formatTimeOfDay(start),
    t('train.today.minutes', { value: workout.estimateSessionMinutes(p.exercises) }),
    t('train.today.exercises', { count: p.exercises.length }),
  ].filter(Boolean);
  const advice = p.recommendation === 'as_planned' ? null : p.recommendation;

  const openMore = async () => {
    const pick = await dialog.choose<'day' | 'past' | 'cardio'>({
      options: [
        { label: t('train.today.moreDay'), value: 'day' },
        { label: t('pastLog.entry.logPast'), value: 'past' },
        { label: t('pastLog.entry.logCardio'), value: 'cardio' },
      ],
      cancelLabel: t('state.cancel'),
    });
    if (pick === 'day') p.onChangeDay();
    else if (pick === 'past') p.onLogPast();
    else if (pick === 'cardio') p.onLogCardio();
  };

  return (
    <View style={styles.card}>
      {p.showSession ? (
        <View style={styles.block}>
          {p.title ? <Text variant="headline">{p.title}</Text> : null}
          <View style={styles.facts}>
            <Text variant="subheadline" color="secondary" style={styles.num}>
              {facts.join(' · ')}
            </Text>
            <PressScale
              accessibilityRole="button"
              accessibilityLabel={t('train.today.placeA11y', { place: p.kindLabel })}
              hitSlop={12}
              onPress={p.onChangePlace}
              style={styles.place}>
              <Text variant="subheadline" color="tint" numberOfLines={1}>
                {p.kindLabel}
              </Text>
              <SymbolIcon name="chevron.down" size={12} color="tint" />
            </PressScale>
          </View>
          {muscles.length ? (
            <Text variant="subheadline" color="secondary">
              {muscles.join(' · ')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {advice ? (
        <FadeIn style={styles.advice}>
          <Text variant="footnote" color="secondary">
            {t(`plan.advice.${advice}`)}
          </Text>
          {advice === 'lighter_session' ? (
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
        symbol="play.fill"
        variant={p.isRestDay ? 'tinted' : 'filled'}
        loading={p.starting}
        disabled={p.startDisabled}
        onPress={p.onStart}
      />

      {p.showSession && !p.isRestDay ? <PlanExerciseList exercises={p.exercises} /> : null}
      {p.showSession && p.replacedCount > 0 ? (
        <Text variant="footnote" color="secondary">
          {t('plan.replaced', { count: p.replacedCount })}
        </Text>
      ) : null}

      {p.hasProgram ? null : (
        <View style={styles.advice}>
          <Text variant="footnote" color="secondary">
            {t('plan.noProgramBody')}
          </Text>
          <Button title={t('plan.pickTemplate')} variant="tinted" size="medium" onPress={p.onPickTemplate} />
        </View>
      )}

      <View style={styles.actions}>
        {p.onSwapToday ? <Button title={t('train.today.swap')} variant="plain" size="medium" style={styles.action} onPress={p.onSwapToday} /> : null}
        {p.onEdit ? <Button title={t('train.today.edit')} variant="plain" size="medium" style={styles.action} onPress={p.onEdit} /> : null}
        <Button title={t('train.today.more')} variant="plain" size="medium" style={styles.action} onPress={() => void openMore()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  block: { gap: 2 },
  facts: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  num: { fontVariant: ['tabular-nums'] },
  advice: { gap: spacing.sm },
  actions: { flexDirection: 'row', marginBottom: -spacing.sm },
  action: { flex: 1, paddingHorizontal: spacing.xs },
});
