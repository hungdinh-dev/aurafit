import { coach, time } from '@aurafit/core';
import { onlineManager, useIsFetching } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsOnline } from '@/features/pwa/useIsOnline';
import { useHideNumbers } from '@/features/rest/api';
import { useRunWeekReview, useSaveMeeting } from '@/features/week/api';
import { usePlannedWeek } from '@/features/week/hooks';
import { tasksOfChoice, type MeetingChoice } from '@/features/week/meeting';
import { sfx } from '@/lib/sfx';
import { useRetryFailed } from '@/lib/useRetryFailed';
import { haptics } from '@/ui';

import { CompareStep } from './components/CompareStep';
import { DaysStep } from './components/DaysStep';
import { DonePage } from './components/DonePage';
import { FindingStep } from './components/FindingStep';
import { MeetingFooter, MeetingFrame } from './components/MeetingFrame';
import { FailedPage, LoadingPage } from './components/MeetingPages';
import { NextWeekStep } from './components/NextWeekStep';
import { ThinStep } from './components/ThinStep';
import { useCalorieCard, useMealCounts, useReviewedWeek, type ReviewedWeek } from './hooks';
import {
  answeredNo,
  daysLeft,
  isOffered,
  meetingFacts,
  meetingPage,
  nextWeekChoices,
  stillOpen,
  thinTasks,
  type MeetingStep,
  type NextWeekChoice,
} from './model';
import { clearDraft, draftKey, draftOf, updateDraft, useMeetingStore } from './store';
import { when } from './text';

type Props = {
  userId: string;
  /** Monday of the week looked back on. */
  weekStart: string;
  planStart: string;
  doneWeeks: readonly string[];
  onClose: () => void;
};

/** The open meeting: first everything it needs, then the steps. */
export function MeetingFlow(props: Props) {
  const data = useReviewedWeek(props.weekStart);
  const meals = useMealCounts(data.weekEnd, data.today);
  const { hideNumbers, isLoading } = useHideNumbers();
  const online = useIsOnline();
  const retry = useRetryFailed();
  const fetching = useIsFetching() > 0;
  // Once open it stays open: a refresh that fails keeps what is on screen.
  const [open, setOpen] = useState(false);
  // Rows that are not there look like days without food: offline, and for a moment after it, requests
  // wait without "loading". Every day has an entry in `meals` once the rows are here.
  const known = online && meals.size > 0 && !data.isLoading && !data.isError && !isLoading;
  if (!open && known) setOpen(true);

  if (open) return <Steps {...props} data={data} meals={meals} hideNumbers={hideNumbers} />;
  if (!fetching && (data.isError || !online)) return <FailedPage onRetry={retry} onClose={props.onClose} />;
  return <LoadingPage week={data.planWeek?.week} onClose={props.onClose} />;
}

function Steps({ userId, weekStart, planStart, doneWeeks, onClose, data, meals, hideNumbers }: Props & {
  data: ReviewedWeek;
  /** Date → meals with food. */
  meals: ReadonlyMap<string, number>;
  hideNumbers: boolean;
}) {
  const { t } = useTranslation('weekly');
  const router = useRouter();
  const key = draftKey(userId, weekStart);
  const draft = useMeetingStore((s) => draftOf(s, key));
  // A day that is still open comes first when the meeting is opened again, whatever was answered later.
  const [step, setStep] = useState<MeetingStep>(() => (daysLeft(data.days) > 0 ? 1 : draft.step));
  const page = meetingPage(step, data);
  const [failed, setFailed] = useState(false);
  const go = (next: MeetingStep) => {
    setFailed(false);
    setStep(next);
    updateDraft(key, { step: next });
  };

  const review = useRunWeekReview();
  const calories = useCalorieCard({ reviewing: review.isPending, shown: page === 'next' });
  const nextStart = time.addDays(weekStart, 7);
  // On Tuesday or Wednesday that week is already running: only the sessions still ahead are named.
  const { names } = usePlannedWeek(nextStart, time.maxDate(nextStart, data.today));

  // Step 1: the answers must be on the server before it measures the week.
  const saving = useRef(new Set<Promise<boolean>>());
  const reviewed = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const track = (saved: Promise<boolean>) => {
    saving.current.add(saved);
    void saved.finally(() => saving.current.delete(saved));
  };
  const leaveWeek = async (then: () => void) => {
    if (saving.current.size > 0 && onlineManager.isOnline()) {
      setLeaving(true);
      const saved = await Promise.all(saving.current);
      setLeaving(false);
      // The card of that day says what was not saved.
      if (saved.includes(false)) return;
    }
    if (!reviewed.current) {
      reviewed.current = true;
      review.mutate(data.weekEnd);
    }
    then();
  };

  // Steps 3 and 4.
  const { finding, storedTasks, plannedNext } = data;
  const answer = finding && draft.finding?.code === finding.code ? draft.finding.answer : null;
  const choices = nextWeekChoices({
    stored: storedTasks,
    current: data.progress.map((p) => p.task),
    plannedNext,
    tally: data.tally,
    finding: answeredNo(answer) ? null : (finding?.code ?? null),
    bedtimes: data.bedtimes,
  });
  const choice = isOffered(choices, draft.choice) ? draft.choice : null;
  const answerFinding = (value: 'yes' | 'no' | null) => {
    if (!finding) return;
    updateDraft(key, {
      finding: value ? { code: finding.code, answer: value } : null,
      // The task on offer may be another one now: it is chosen again, never silently swapped.
      choice: choice === 'add' ? null : choice,
    });
  };
  const small = thinTasks(plannedNext, nextStart, data.today);
  const thinTask = small.find((task) => task.code === draft.thin) ?? null;

  // Saving.
  const save = useSaveMeeting();
  const [saved, setSaved] = useState<{ choice: MeetingChoice; added: coach.WeeklyTaskCode | null; tasks: coach.WeeklyTask[] } | null>(null);
  const finish = async (how: MeetingChoice) => {
    const thin = how === 'thin';
    const added = how === 'add' ? (choices.add?.task ?? null) : null;
    const nextTasks = tasksOfChoice({ choice: how, tasks: storedTasks, added, thin: thin ? thinTask : null, plannedNext });
    try {
      // Offline a request would wait in silence instead of failing.
      if (!onlineManager.isOnline()) throw new Error('offline');
      await save.mutateAsync({
        weekStart,
        choice: how,
        // After a thin week nothing was shown.
        finding: thin ? null : (finding?.code ?? null),
        findingAnswer: thin ? null : answer,
        facts: meetingFacts(data, added?.code ?? null),
        nextTasks,
      });
    } catch {
      setFailed(true);
      return;
    }
    clearDraft();
    haptics.light();
    sfx.play('pop');
    setSaved({ choice: how, added: added?.code ?? null, tasks: coach.resolveWeeklyTasks(nextTasks, plannedNext) });
  };

  if (saved) return <DonePage {...saved} weekStart={weekStart} planStart={planStart} doneWeeks={doneWeeks} onClose={onClose} />;

  const back = step > 1 ? () => go((step - 1) as MeetingStep) : undefined;
  const open = stillOpen(choice, calories.state);
  const busy = leaving || save.isPending;
  const error = failed && !save.isPending ? t('meeting.saveError') : null;
  const next = (to: MeetingStep) => <MeetingFooter onBack={back} title={t('meeting.next')} onPress={() => go(to)} />;
  const footer = {
    days: (
      <MeetingFooter
        title={t('meeting.next')}
        disabled={daysLeft(data.days) > 0}
        loading={leaving}
        onPress={() => void leaveWeek(() => go(2))}
      />
    ),
    compare: next(3),
    finding: next(4),
    next: (
      <MeetingFooter
        onBack={back}
        title={t('meeting.save', when(data.late))}
        disabled={open !== null || calories.busy !== null}
        loading={busy}
        // On a small phone the question can be below the fold.
        note={open === 'calories' ? t('meeting.calories.left') : null}
        error={error}
        onPress={() => {
          if (choice) void finish(choice);
        }}
      />
    ),
    thin: (
      <MeetingFooter
        onBack={back}
        title={t('meeting.saveThin')}
        disabled={!thinTask}
        loading={busy}
        error={error}
        onPress={() => void leaveWeek(() => void finish('thin'))}
      />
    ),
  }[page];

  return (
    <MeetingFrame
      week={data.planWeek?.week ?? null}
      progress={page === 'thin' ? { step: 1, steps: 1 } : { step, steps: 4 }}
      page={page}
      onClose={onClose}
      footer={footer}>
      {page === 'days' ? (
        <DaysStep
          data={data}
          meals={meals}
          hideNumbers={hideNumbers}
          onFill={(date) => router.push({ pathname: '/diary', params: { date } })}
          onSaving={track}
        />
      ) : null}
      {page === 'thin' ? (
        <ThinStep data={data} tasks={small} picked={thinTask?.code ?? null} sessions={names} onPick={(thin) => updateDraft(key, { thin })} />
      ) : null}
      {page === 'compare' ? <CompareStep data={data} hideNumbers={hideNumbers} /> : null}
      {page === 'finding' ? <FindingStep finding={finding} answer={answer} hideNumbers={hideNumbers} onAnswer={answerFinding} /> : null}
      {page === 'next' ? (
        <NextWeekStep
          data={data}
          choices={choices}
          choice={choice}
          calories={calories}
          hideNumbers={hideNumbers}
          onPick={(value: NextWeekChoice) => updateDraft(key, { choice: value })}
        />
      ) : null}
    </MeetingFrame>
  );
}
