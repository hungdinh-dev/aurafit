import { time } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormat } from '@/features/coach/lib/format';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useGoalStarts, useMeetings, type MeetingRow } from '@/features/week/api';
import { usePlanWeek, useWeekTasks, useWeeklyMeeting } from '@/features/week/hooks';
import type { MeetingChoice } from '@/features/week/meeting';
import { useAuth } from '@/lib/auth';
import { useGoBack } from '@/lib/useGoBack';
import { useRetryFailed } from '@/lib/useRetryFailed';

import { DonePage } from './components/DonePage';
import { FailedPage, InfoPage, LoadingPage } from './components/MeetingPages';
import { MeetingFlow } from './MeetingFlow';
import { addedTask, meetingView } from './model';
import { closedText } from './text';

/**
 * The weekly meeting (HLT-07, boards HT1 – HT6): about two minutes on Sunday evening, open until
 * Wednesday. Outside that time the page shows what was agreed last, or when the next one opens.
 */
export function MeetingScreen() {
  const { t } = useTranslation('weekly');
  const { user, initialized } = useAuth();
  // Opened from a notification there is no page behind this one.
  const close = useGoBack('/plan' as Href);
  useDocumentTitle(t('meeting.title'));
  if (!initialized) return <LoadingPage onClose={close} />;
  // Another account starts from nothing.
  return user ? <Account key={user.id} userId={user.id} onClose={close} /> : <NoPlan onClose={close} />;
}

function Account({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { today, start, week: planWeek } = usePlanWeek();
  const goals = useGoalStarts();
  const meetings = useMeetings();
  const { due } = useWeeklyMeeting();
  const retry = useRetryFailed();
  // The meeting stays open after it was saved, when it is no longer due.
  const [week, setWeek] = useState<string | null>(null);
  if (week === null && due) setWeek(due.weekStart);

  const known = goals.data !== undefined && meetings.data !== undefined;
  const isLoading = !known && (goals.isFetching || meetings.isFetching);
  const rows = meetings.data ?? [];
  const doneWeeks = rows.map((m) => m.week_start);
  // Not known and not on its way: it failed, or there is no connection.
  const view = meetingView({ isLoading, failed: !known && !isLoading, today, planStart: start, week, doneWeeks });

  const row = view.kind === 'done' ? rows.find((m) => m.week_start === view.weekStart) : undefined;
  if (row && start) return <Finished row={row} planStart={start} doneWeeks={doneWeeks} onClose={onClose} />;
  if (view.kind === 'meeting' && start) {
    return <MeetingFlow userId={userId} weekStart={view.weekStart} planStart={start} doneWeeks={doneWeeks} onClose={onClose} />;
  }
  if (view.kind === 'closed') return <Closed date={view.date} today={today} onClose={onClose} />;
  if (view.kind === 'noPlan') return <NoPlan onClose={onClose} />;
  if (view.kind === 'error') return <FailedPage onRetry={retry} onClose={onClose} />;
  return <LoadingPage week={planWeek?.week} onClose={onClose} />;
}

const CHOICES: readonly MeetingChoice[] = ['keep', 'add', 'lighter', 'thin'];

/** A meeting that is over: its choice, with the tasks of the week as they are now. */
function Finished({ row, ...rest }: { row: MeetingRow; planStart: string; doneWeeks: readonly string[]; onClose: () => void }) {
  const next = useWeekTasks(time.addDays(row.week_start, 7));
  // Without the saved plans there would only be default tasks: better none than wrong ones.
  const tasks = next.isLoading ? null : next.isKnown ? next.tasks : [];
  return (
    <DonePage
      {...rest}
      weekStart={row.week_start}
      choice={CHOICES.find((c) => c === row.choice) ?? 'keep'}
      added={addedTask(row.facts)}
      tasks={tasks}
    />
  );
}

function Closed({ date, today, onClose }: { date: string; today: string; onClose: () => void }) {
  const { t } = useTranslation('weekly');
  const router = useRouter();
  const f = useFormat();
  return (
    <InfoPage
      {...closedText(t, f, date, today)}
      action={t('meeting.closed.plan')}
      onAction={() => router.dismissTo('/plan' as Href)}
      onClose={onClose}
    />
  );
}

function NoPlan({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('weekly');
  const router = useRouter();
  return (
    <InfoPage
      title={t('meeting.title')}
      text={t('meeting.noPlan.text')}
      action={t('meeting.noPlan.survey')}
      onAction={() => router.push('/survey')}
      onClose={onClose}
    />
  );
}
