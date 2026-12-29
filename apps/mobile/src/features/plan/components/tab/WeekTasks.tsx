import { coach } from '@aurafit/core';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { openCheckin } from '@/features/checkin/store';
import { useSaveWeekTasks } from '@/features/week/api';
import { TASK_SYMBOL } from '@/features/week/taskText';
import { swapTask } from '@/features/week/tasks';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { GroupedList, ListRow, Text, spacing } from '@/ui';

import type { ReadyPlan } from '../../usePlanTab';
import { swapOptions, taskPlace, taskReason } from '../../weekText';
import { LoadFailed, Section, TextButton } from './bits';
import { TaskRow } from './TaskRow';

type Tasks = NonNullable<ReadyPlan['tasks']>;

/**
 * "Tuần này" (board P6): the tasks of the week with their progress, the weekly meeting and the calendar.
 * "Đổi việc" shows what each task can become; a pick is saved at once and can be taken back.
 * Render it with `key={weekStart}`: what was changed is remembered for one week.
 */
export function WeekTasks({ tasks, meeting }: { tasks: Tasks; meeting: ReadyPlan['meeting'] }) {
  const { t } = useTranslation('plan');
  const router = useRouter();
  const { dayLabel } = useDayLabels();
  const save = useSaveWeekTasks();
  const [isEditing, setEditing] = useState(false);
  /** By place in the list: the task that was there before the first change. */
  const [before, setBefore] = useState<Readonly<Record<number, coach.WeeklyTask>>>({});
  const [changed, setChanged] = useState<readonly number[]>([]);
  // The tab stays open for days: "you just changed it" ends when the user leaves it.
  useFocusEffect(
    useCallback(
      () => () => {
        setEditing(false);
        setChanged([]);
      },
      [],
    ),
  );

  const list = tasks.progress.map((p) => p.task);
  const input = { plannedSessions: tasks.planned.count, bedtimes: tasks.bedtimes };
  const open = (code: coach.WeeklyTaskCode) => {
    const place = taskPlace(code);
    if (place === 'checkin') openCheckin();
    else if (place === '/train' || place === '/today') router.navigate(place);
    else router.push(place);
  };
  const pick = (index: number, next: coach.WeeklyTask) => {
    const now = list[index];
    if (!now || now.code === next.code) return;
    setBefore((b) => ({ ...b, [index]: b[index] ?? now }));
    setChanged((c) => [...c, index]);
    save.mutate({ weekStart: tasks.weekStart, tasks: swapTask(tasks.stored, list, index, next) });
  };
  const toggle = () => {
    if (save.isError) save.reset();
    setEditing(!isEditing);
  };
  const footnote = !tasks.isKnown
    ? undefined
    : tasks.isResting
      ? t('tab.week.resting')
      : tasks.obstacle
        ? t(`tab.week.obstacle.${tasks.obstacle}`)
        : undefined;
  const meetingSub = meeting.isDue
    ? t('tab.week.meetingDue')
    : meeting.next
      ? t('tab.week.meetingNext', { day: dayLabel(meeting.next) })
      : undefined;

  return (
    <Section
      title={t('tab.week.title')}
      label={t('tab.week.a11y')}
      right={
        tasks.isKnown ? (
          <TextButton title={t(isEditing ? 'tab.week.done' : 'tab.week.change')} isOn={isEditing} isAtEdge onPress={toggle} />
        ) : null
      }>
      {save.isError ? (
        <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.failed}>
          {t('tab.week.saveError')}
        </Text>
      ) : null}
      <GroupedList footer={footnote}>
        {tasks.isKnown ? null : (
          <View style={styles.unknown}>
            <LoadFailed text={t('tab.week.failed')} isRetrying={tasks.isLoading} onRetry={tasks.retry} />
          </View>
        )}
        {(tasks.isKnown ? tasks.progress : []).map((progress, i) => {
          const { code } = progress.task;
          const first = before[i] ?? progress.task;
          const reason = taskReason(code, {
            changed: changed.includes(i) && first.code !== code,
            focus: tasks.focus,
            sessionNames: tasks.planned.names,
            weighIns: tasks.counts.weighIns,
            loggedDays: tasks.counts.loggedDays,
            nights: tasks.bedtimes.length,
          });
          return (
            <TaskRow
              key={i}
              icon={TASK_SYMBOL[code]}
              progress={progress}
              reason={t(`tab.week.why.${reason.key}`, { names: 'names' in reason ? reason.names : '' })}
              options={isEditing ? swapOptions(list, i, first, input) : null}
              onOpen={() => open(code)}
              onPick={(next) => pick(i, next)}
            />
          );
        })}
        <ListRow
          icon="clock.arrow.circlepath"
          title={t('tab.week.meeting')}
          subtitle={meetingSub}
          accessibilityLabel={[t('tab.week.meeting'), meetingSub].filter(Boolean).join(', ')}
          onPress={() => router.push('/plan/meeting' as Href)}
        />
        <ListRow
          icon="calendar"
          title={t('tab.week.calendar')}
          subtitle={t('tab.week.calendarSub')}
          accessibilityLabel={`${t('tab.week.calendar')}, ${t('tab.week.calendarSub')}`}
          onPress={() => router.push('/calendar' as Href)}
        />
      </GroupedList>
    </Section>
  );
}

const styles = StyleSheet.create({
  failed: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  unknown: { padding: spacing.lg },
});
