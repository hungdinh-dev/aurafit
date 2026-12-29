import { coach, time } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { useCalorieAnswer } from '@/features/plan/useCalorieAnswer';
import { useHideNumbers } from '@/features/rest/api';
import { usePlannedWeek } from '@/features/week/hooks';
import type { MeetingChoice } from '@/features/week/meeting';
import { TASK_SYMBOL, useTaskText } from '@/features/week/taskText';
import { Card, LineIcon, MIN_TOUCH, SkeletonRows, Text, spacing, useTheme } from '@/ui';

import { doneTask, doneText } from '../nextText';
import { dayName, when } from '../text';
import { MeetingFooter, MeetingFrame } from './MeetingFrame';
import { StepTitle } from './StepTitle';

/** Step 5 "Xong tuần 4": what was agreed. Also what the page shows until the next meeting opens. */
export function DonePage({ weekStart, planStart, doneWeeks, choice, added, tasks, onClose }: {
  /** Monday of the week looked back on. */
  weekStart: string;
  planStart: string;
  doneWeeks: readonly string[];
  choice: MeetingChoice;
  added: coach.WeeklyTaskCode | null;
  /** Tasks of the week after it; null while they load. */
  tasks: readonly coach.WeeklyTask[] | null;
  onClose: () => void;
}) {
  const { t } = useTranslation('weekly');
  const { colors } = useTheme();
  const router = useRouter();
  const f = useFormat();
  const taskText = useTaskText();
  const today = localToday();
  const nextStart = time.addDays(weekStart, 7);
  const { names } = usePlannedWeek(nextStart);
  const { answered } = useCalorieAnswer();
  // Hidden until known: a number the user does not want to see must not flash up.
  const { hideNumbers, isLoading: hideUnknown } = useHideNumbers();

  const late = today >= nextStart;
  const thin = choice === 'thin';
  const steps = thin ? 1 : 4;
  const weekOf = (monday: string) => coach.planWeekOf(planStart, monday).week;
  const next = coach.nextMeetingDate({ today, planStart, doneWeeks: [...doneWeeks, weekStart] });
  return (
    <MeetingFrame
      week={weekOf(weekStart)}
      progress={{ step: steps, steps }}
      page="done"
      done
      onClose={onClose}
      footer={<MeetingFooter title={t('meeting.done.openPlan', { week: weekOf(nextStart) })} onPress={() => router.dismissTo('/plan' as Href)} />}>
      <LineIcon name="checkmark" size={44} strokeWidth={2.4} color="tint" style={styles.check} />
      <StepTitle
        title={t('meeting.done.title', { week: weekOf(weekStart) })}
        text={doneText(t, f, { choice, added, late, calories: answered }, today, hideNumbers || hideUnknown)}
      />
      {tasks === null ? <SkeletonRows rows={3} icon value style={styles.tasks} /> : null}
      {tasks && tasks.length > 0 ? (
        <Card padding={0} role="list" aria-label={t('meeting.done.tasks', when(late))} style={styles.tasks}>
          {tasks.map((task, i) => {
            const { title, amount } = doneTask(t, taskText, task, { thin, sessions: names });
            return (
              <View key={task.code} accessible role="listitem" accessibilityLabel={[title, amount].filter(Boolean).join(', ')} style={styles.row}>
                {i > 0 ? <View style={[styles.line, { backgroundColor: colors.separator }]} /> : null}
                <LineIcon name={TASK_SYMBOL[task.code]} />
                <Text variant="body" weight="600" style={styles.title}>
                  {title}
                </Text>
                {amount ? (
                  <Text variant="subheadline" color="secondary">
                    {amount}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </Card>
      ) : null}
      <Text variant="footnote" color="secondary" style={styles.note}>
        {t('meeting.done.nextMeeting', { day: dayName(t, f, next) })}
      </Text>
    </MeetingFrame>
  );
}

const styles = StyleSheet.create({
  // The glyph keeps some room around itself: this lines it up with the text.
  check: { marginTop: spacing.md, marginBottom: spacing.md, marginLeft: -7 },
  tasks: { marginTop: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH + 8,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  // Starts under the text: 16 + 24 + 12.
  line: { position: 'absolute', top: 0, left: 52, right: 0, height: StyleSheet.hairlineWidth },
  title: { flex: 1, minWidth: 0 },
  note: { marginTop: 14, marginHorizontal: spacing.xs },
});
