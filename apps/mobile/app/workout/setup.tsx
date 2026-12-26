import { workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useCanSync, useCreateProgram } from '@/features/workout/api';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { PlanStep } from '@/features/workout/setup/components/PlanStep';
import { ResultStep } from '@/features/workout/setup/components/ResultStep';
import { SessionsStep } from '@/features/workout/setup/components/SessionsStep';
import { StepHeader, type SetupStep } from '@/features/workout/setup/components/StepHeader';
import { previewProgram, startTimes } from '@/features/workout/setup/model';
import { useSetupStore } from '@/features/workout/setup/store';
import { useSetup } from '@/features/workout/setup/useSetup';
import { SPLIT_NAME } from '@/features/workout/split';
import { Button, Screen, SkeletonCard, SkeletonRows, Text, dialog, haptics, spacing } from '@/ui';

/**
 * Thiết lập lịch tập (WRK-40): 1 Buổi tập – exercises and fixed loads of Push, Pull, Legs, Upper,
 * Lower and the types the user adds (Full Body, Chest …); 2 Xếp lịch – training days, program, training window and fixed sports on a week calendar;
 * 3 Kết quả – the schedule on real dates, then "Dùng lịch này" starts it as the active program.
 * Lịch tập (`/workout/schedule`) only shows the result.
 */
export default function ScheduleSetupScreen() {
  const { t, names, dayLabel } = useDayLabels();
  const params = useLocalSearchParams<{ step?: string }>();
  const step: SetupStep = params.step === '2' ? 2 : params.step === '3' ? 3 : 1;
  const goTo = (next: SetupStep) => router.setParams({ step: String(next) });
  const canSync = useCanSync();
  const setup = useSetup();
  const create = useCreateProgram();
  const { plan, today, program } = setup;

  const own = plan.source === 'own';
  const slug = plan.suggestion.templateSlug;
  const sessionName = (index: number) => (own ? SPLIT_NAME[workout.PERSONAL_SPLITS[index]!] : names.templateSession(slug, index));
  const preview = previewProgram(plan, today, sessionName, setup.lead);
  const emptyDay = plan.days.length === 0 || plan.days.some((d) => d.exercises.length === 0);

  const use = async () => {
    if (program) {
      const ok = await dialog.confirm({
        title: t('schedule.suggest.replaceTitle'),
        message:
          plan.start === 'nextWeek' ? t('setup.start.replaceBody', { date: dayLabel(plan.startsOn) }) : t('schedule.suggest.replaceBody'),
        confirmLabel: t('schedule.suggest.replace'),
        cancelLabel: t('schedule.suggest.keep'),
      });
      if (!ok) return;
    }
    create.mutate(
      { program: plan.program, sessionName, equipmentProfileId: setup.equipmentProfileId, startTimes: startTimes(plan), lead: setup.lead },
      {
        onSuccess: () => {
          haptics.success();
          useSetupStore.getState().finish(plan.days.flatMap((d) => (d.split ? [d.split] : [])));
          router.dismissTo('/workout/schedule' as Href);
        },
        onError: () => haptics.error(),
      }
    );
  };

  return (
    // A new step starts at the top of the page.
    <Screen key={step} title={t('setup.title')}>
      <PushedHeader />
      <StepHeader step={step} onStep={goTo} />
      {!canSync ? <PreviewNote text={t('schedule.preview')} /> : null}
      {setup.isLoading ? (
        step === 1 ? (
          <SkeletonRows rows={5} subtitle />
        ) : (
          <SkeletonCard lines={6} />
        )
      ) : setup.isError ? (
        <ErrorCard onRetry={setup.refetch} />
      ) : (
        <>
          {step === 1 ? <SessionsStep sessions={setup.sessions} equipment={setup.equipment} /> : null}
          {step === 2 ? <PlanStep setup={setup} /> : null}
          {step === 3 ? <ResultStep setup={setup} preview={preview} onStep={goTo} /> : null}

          {create.isError ? (
            <Text variant="footnote" color="destructive">
              {t('templates.createError')}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {step > 1 ? <Button title={t('setup.back')} variant="gray" onPress={() => goTo((step - 1) as SetupStep)} style={styles.back} /> : null}
            {step < 3 ? (
              <Button title={step === 1 ? t('setup.next.1') : t('setup.next.2')} onPress={() => goTo((step + 1) as SetupStep)} style={styles.next} />
            ) : (
              <Button
                title={t('schedule.suggest.use')}
                symbol="checkmark.circle.fill"
                loading={create.isPending}
                disabled={!canSync || emptyDay}
                onPress={() => void use()}
                style={styles.next}
              />
            )}
          </View>
          <Text variant="footnote" color="secondary" align="center">
            {step === 3 ? t('setup.useNote') : t('setup.draftNote')}
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: spacing.sm },
  back: { flex: 1 },
  next: { flex: 2 },
});
