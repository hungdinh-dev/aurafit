import { coach, time, workout } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { openCheckin } from '@/features/checkin/store';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { displaySessionName } from '@/features/workout/split';
import { Button, GroupedList, LineIcon, Text, radii, spacing, useTheme } from '@/ui';

import type { ReadyPlan } from '../../usePlanTab';
import { LoadFailed, Section, rowButton } from './bits';

const CIRCLE = 32;

/** "7 ngày đầu" (ONB-06, board P6): one small step after another, "Mở" on the one to do now. */
export function FirstWeek({ first, meeting, today }: {
  first: NonNullable<ReadyPlan['firstSteps']>;
  meeting: ReadyPlan['meeting'];
  today: string;
}) {
  const { t } = useTranslation('plan');
  const router = useRouter();
  const { dayLabel } = useDayLabels();
  const calendar = useTrainingCalendar(today, time.addDays(today, 6), today);

  const nextDay = calendar.days.find((d) => d.session && d.status !== 'done');
  const session = nextDay?.session ? calendar.sessionById.get(nextDay.session.id) : undefined;
  const subtitles: Partial<Record<coach.FirstWeekStep, string>> = {
    first_workout: session
      ? t('tab.first.session', { name: displaySessionName(session.name), minutes: workout.estimateSessionMinutes(session.exercises) })
      : undefined,
    first_meeting: meeting.isDue
      ? t('tab.week.meetingDue')
      : meeting.next
        ? t('tab.week.meetingNext', { day: dayLabel(meeting.next) })
        : undefined,
  };
  const open: Record<coach.FirstWeekStep, () => void> = {
    first_food: () => router.push('/food/add'),
    first_checkin: openCheckin,
    first_workout: () => router.navigate('/train'),
    three_meals: () => router.push('/diary'),
    equipment: () => router.push('/workout/gym'),
    waist: () => router.push('/health/measures'),
    first_meeting: () => router.push('/plan/meeting' as Href),
  };

  return (
    <Section title={t('tab.first.title')} label={t('tab.first.a11y')}>
      <GroupedList>
        {first.isKnown ? null : (
          <View style={styles.unknown}>
            <LoadFailed text={t('tab.week.failed')} isRetrying={first.isLoading} onRetry={first.retry} />
          </View>
        )}
        {(first.isKnown ? first.steps : []).map(({ step, done, current }, i) => (
          <StepRow
            key={step}
            n={i + 1}
            title={t(`tab.first.steps.${step}`)}
            subtitle={done ? undefined : subtitles[step]}
            isDone={done}
            isCurrent={current}
            // The meeting opens on its own day, whatever else is still to do.
            onOpen={!done && (step === 'first_meeting' ? meeting.isDue : current) ? open[step] : null}
          />
        ))}
      </GroupedList>
    </Section>
  );
}

function StepRow({ n, title, subtitle, isDone, isCurrent, onOpen }: {
  n: number;
  title: string;
  subtitle?: string;
  isDone: boolean;
  isCurrent: boolean;
  onOpen: (() => void) | null;
}) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {isDone ? (
        <View accessible accessibilityRole="image" accessibilityLabel={t('tab.first.done')} style={[styles.circle, { backgroundColor: colors.tint }]}>
          <LineIcon name="checkmark" size={16} strokeWidth={2.6} color="onTint" />
        </View>
      ) : (
        <View style={[styles.circle, { borderWidth: isCurrent ? 2 : 1.5, borderColor: isCurrent ? colors.tint : colors.separator }]}>
          <Text variant="footnote" weight="600" color={isCurrent ? 'label' : 'secondary'}>
            {n}
          </Text>
        </View>
      )}
      <View style={styles.texts}>
        <Text weight={isCurrent ? '600' : '400'}>{title}</Text>
        {subtitle ? (
          <Text variant="footnote" color="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {onOpen ? (
        <Button
          title={t('tab.first.open')}
          accessibilityLabel={t('tab.first.openA11y', { step: title })}
          variant="tinted"
          size="small"
          onPress={onOpen}
          style={rowButton}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  unknown: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, minWidth: 0 },
});
