import { time } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { CAPTURE_BUTTON_CLEARANCE } from '@/features/capture/CaptureButton';
import { ReadinessUnknownLine } from '@/features/coach/components/ReadinessUnknownLine';
import { useTodayReadiness } from '@/features/coach/useTodayReadiness';
import { MoveSection } from '@/features/energy/components/MoveSection';
import { useMoveTarget } from '@/features/energy/useMoveTarget';
import { RecoveryLine } from '@/features/recovery/components/RecoveryLine';
import {
  lastLoadBySlug,
  todayLocal,
  useActiveProgram,
  useCanSync,
  useGymProfile,
  useTrainingSets,
  useWorkoutSessions,
} from '@/features/workout/api';
import { WeekSection } from '@/features/workout/calendar/components/WeekSection';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { useCatalogNames } from '@/features/workout/catalog';
import { ErrorCard, PreviewNote } from '@/features/workout/components/common';
import { MidnightPrompt, shouldAskAtMidnight } from '@/features/workout/components/MidnightPrompt';
import { dayLabel } from '@/features/workout/components/PastLogParts';
import { isStaleInProgress } from '@/features/workout/pastLog';
import { adaptSession, leadWeeks, pickTodaySession, programProgress, sampleSession } from '@/features/workout/plan';
import { displaySessionName, focusTag, programNameKey } from '@/features/workout/split';
import { kindForDay, useWorkoutStore } from '@/features/workout/store';
import { useScheduleSuggestion } from '@/features/workout/suggestion';
import { PlaceSheet } from '@/features/workout/train/components/PlaceSheet';
import { SwapTodaySheet } from '@/features/workout/train/components/SwapTodaySheet';
import { NoticeBell, TrainNoticeSheet } from '@/features/workout/train/components/TrainNotices';
import { TodayCard } from '@/features/workout/train/components/TodayCard';
import { useTrainFormat } from '@/features/workout/train/format';
import { useShortToday } from '@/features/workout/train/useShortToday';
import { useStartWorkout } from '@/features/workout/useWorkoutActions';
import { useLanguage } from '@/i18n';
import {
  Button,
  Card,
  FadeIn,
  GroupedList,
  ListRow,
  Screen,
  Skeleton,
  SkeletonText,
  Text,
  radii,
  spacing,
} from '@/ui';

/**
 * Tập (WRK-25 / WRK-29, T1b – PO 17/12; T1c – PO 19/12): the week strip with each day's split comes
 * first and today's card under it holds the session: "Bắt đầu tập" on top, then the exercises with
 * sets × reps and load, then "Đổi buổi", "Sửa bài" and "Khác" (move the day, log a workout or cardio). Gym is the default place; the
 * place pill changes it for today only. A bell in the header holds the notices (a session left open
 * on an earlier day, the week suggested from the survey) instead of a card on the page.
 *
 * T1h (WRK-42, PO 26/12): this tab only plans and starts the session. Recovery is one line, movement
 * one slim bar that opens in place; the figure, the 30-day numbers and the reports are in the Tiến độ
 * tab. The fixed weekly sports are in Lịch tập (L1b).
 */
export default function TrainScreen() {
  const { t } = useTranslation(['workout', 'coach']);
  const [language] = useLanguage();
  const names = useCatalogNames();
  const fmt = useTrainFormat();
  const canSync = useCanSync();
  const today = todayLocal();
  const weekFrom = time.startOfWeek(today);
  const weekTo = time.addDays(weekFrom, 6);

  // The day picked in the week strip; Today's "Vận động › Chi tiết" opens the day it shows
  // (`/train?date=2026-12-15`), so both tabs show the same day's movement.
  const params = useLocalSearchParams<{ date?: string }>();
  const paramDate = typeof params.date === 'string' && time.isValidLocalDate(params.date) ? params.date : null;
  const [selectedDay, setSelectedDay] = useState<string>(paramDate ?? today);
  const [moveOpen, setMoveOpen] = useState(paramDate !== null && paramDate <= today);
  // A new `date` from Today replaces the pick (state adjusted during render, not in an effect).
  const [seenParam, setSeenParam] = useState(paramDate);
  if (paramDate !== seenParam) {
    setSeenParam(paramDate);
    if (paramDate) {
      setSelectedDay(paramDate);
      // A future day (the holiday reminder, WRK-48) has no movement to show.
      if (paramDate <= today) setMoveOpen(true);
    }
  }
  const toggleMove = () => {
    // Closing forgets the link's date, so the same link from Today opens the section again.
    if (moveOpen && paramDate) router.setParams({ date: undefined });
    setMoveOpen(!moveOpen);
  };
  // Past and today only: a future day has no movement yet.
  const moveDay = time.compareDates(selectedDay, today) <= 0 ? selectedDay : today;
  const moveIsToday = moveDay === today;

  // Gym unless changed in Lịch tập › Mặc định; the place pill changes today only (T1c).
  const defaultKind = useWorkoutStore((s) => s.profileKind);
  const kind = useWorkoutStore((s) => kindForDay(s, today));
  const setTodayKind = useWorkoutStore((s) => s.setTodayKind);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const lighter = useWorkoutStore((s) => s.lighter);
  const setLighter = useWorkoutStore((s) => s.setLighter);
  const active = useWorkoutStore((s) => s.active);

  const gym = useGymProfile(kind);
  const profile = gym.profile;
  const program = useActiveProgram();
  const sessions = useWorkoutSessions(time.addDays(weekFrom, -14));
  const training = useTrainingSets(14);
  const starter = useStartWorkout();
  const plan = useMemo(
    () => ({ pick: program.data ? pickTodaySession(program.data, today, sessions.data ?? []) : null }),
    [program.data, sessions.data, today]
  );

  // WRK-23 / WRK-24: the week with the user's changes. When today was changed (sport, busy, tired,
  // swap – or a session moved here), the calendar decides today's session.
  const calendar = useTrainingCalendar(weekFrom, weekTo, today);
  const todayCal = calendar.todayDay;
  const changedToday = !!program.data && !!todayCal?.changed;
  const calendarSession = calendar.todaySession;

  // T1f: today can still change (a program, today not trained yet).
  const canSwapToday =
    !!program.data && !!todayCal && todayCal.status !== 'done' && todayCal.status !== 'missed' && !todayCal.doneWorkoutId;

  const sample = useMemo(() => sampleSession(profile.equipment), [profile.equipment]);
  const planned = changedToday ? calendarSession : (plan.pick?.session ?? null);
  // "Tập nhẹ hơn" chosen for today turns on the lighter session once (the user can still turn it off).
  const lighterToday = !!todayCal?.lighter;
  const lighterApplied = useRef(false);
  useEffect(() => {
    if (lighterToday && !lighterApplied.current) {
      lighterApplied.current = true;
      setLighter(true);
    }
  }, [lighterToday, setLighter]);
  const isRestDay = !!program.data && !planned;
  const move = useMoveTarget(moveDay);
  const target = planned ?? plan.pick?.next ?? null;
  const exercises = useMemo(
    () => (target ? adaptSession(target.exercises, profile.equipment) : { exercises: sample.exercises, replaced: sample.replaced }),
    [target, profile.equipment, sample]
  );

  // Shared with Today and the readiness explanation (screen 66) so all three show the same number.
  const readinessToday = useTodayReadiness(today, exercises.exercises);
  const readiness = readinessToday.result;
  // "Bản 20 phút" (HLT-02): readiness above still looks at the whole session.
  const short = useShortToday(today, exercises.exercises, { open: !!planned && canSwapToday, running: !!active });

  // First load only (isLoading is false for disabled queries – the signed-out preview keeps the
  // sample session). Today's card needs the program, this week's sessions and the gym profile.
  const weekLoading = program.isLoading || sessions.isLoading;
  const planLoading = weekLoading || gym.isLoading;

  const title = target ? displaySessionName(target.name) : names.templateSession(sample.templateSlug, sample.rotationIndex);
  const program_ = program.data;
  const weekNo = plan.pick?.weekNo ?? 1;
  const progress = program_ ? programProgress(program_, today) : null;
  // This week still follows the previous program (a new schedule starts on Monday).
  const soon =
    program_ && progress && progress.week < 1
      ? t('calendar.weekSoon', { split: t(programNameKey(program_)), date: fmt.dm(progress.startsOn) })
      : null;
  const nextDeload = program_?.sessions.find((s) => s.isDeload && s.weekNo >= weekNo)?.weekNo ?? null;
  const weekMeta =
    soon ??
    (program_ && progress
      ? `${t('calendar.weekMeta', { week: progress.week, total: progress.total, split: t(programNameKey(program_)) })}${
          nextDeload ? ` · ${t('plan.deloadAt', { week: nextDeload - leadWeeks(program_) })}` : ''
        }`
      : null);

  const startSession = () =>
    void starter.start({
      title: target ? displaySessionName(target.name) : t('session.quickTitle'),
      exercises: short.exercises,
      short: short.on,
      profile,
      plannedSessionId: target?.id ?? null,
      programId: program_?.id ?? null,
      rotationIndex: target?.rotationIndex ?? null,
      rotationCount: program_ ? new Set(program_.sessions.map((s) => s.rotationIndex)).size : null,
      readiness: readiness.score,
      lastLoadBySlug: lastLoadBySlug(training.sets),
    });

  // WRK-26: a start tapped 00:00–02:59 asks first (log yesterday's session or start a new one).
  const [midnightAt, setMidnightAt] = useState<Date | null>(null);
  const startNow = () => {
    if (shouldAskAtMidnight()) setMidnightAt(new Date());
    else startSession();
  };
  // A session left "in progress" on an earlier day: offer to finish or cancel it.
  const activeDate = active ? todayLocal(new Date(active.startedAt)) : null;
  const staleServer = sessions.data?.find((x) => x.id !== active?.id && isStaleInProgress(x, today));
  const stale =
    active && activeDate && activeDate < today
      ? { id: active.id, localDate: activeDate, title: active.title, canResume: true, hasSets: active.exercises.some((e) => e.sets.some((s) => s.done)) }
      : staleServer
        ? { id: staleServer.id, localDate: staleServer.localDate, title: null, canResume: false, hasSets: staleServer.setCount > 0 }
        : null;
  // WRK-33: the week suggested from the survey's days, when there is no program or it differs.
  const suggestion = useScheduleSuggestion();
  const offerSuggestion =
    canSync &&
    !suggestion.isLoading &&
    (suggestion.state === 'new' || (suggestion.state === 'differs' && suggestion.surveyDays.length > 0));
  const scheduleNotice = offerSuggestion
    ? {
        isNew: suggestion.state === 'new',
        days: suggestion.suggestion.days
          .flatMap((d) =>
            d.focus ? [`${t(`weekdayShort.${d.dayOfWeek}` as 'weekdayShort.1')} ${t(`calendar.tag.${focusTag(d.focus)}`)}`] : []
          )
          .join(' · '),
      }
    : null;
  const noticeCount = (stale ? 1 : 0) + (scheduleNotice ? 1 : 0);

  // Today's session block inside today's day card (T1b).
  const renderToday = ({ onEdit }: { onEdit?: () => void }) =>
    planLoading ? (
      <View style={{ gap: spacing.md }}>
        <SkeletonText variant="subheadline" width="60%" />
        <Skeleton height={56} radius={radii.pill} />
      </View>
    ) : (
      <FadeIn>
        <TodayCard
          title={isRestDay || !program_ ? title : null}
          startTime={planned?.startTime ?? null}
          kindLabel={t(`equipmentKind.${kind}`)}
          exercises={short.exercises}
          short={short.choice}
          replacedCount={exercises.replaced.filter((r) => short.exercises.some((e) => e.exerciseSlug === r.to)).length}
          isRestDay={isRestDay}
          showSession={!(isRestDay && !target)}
          recommendation={readiness.score !== null ? readiness.recommendation : null}
          lighter={lighter}
          onToggleLighter={() => setLighter(!lighter)}
          startError={!!starter.error}
          starting={starter.isPending}
          startDisabled={!!active || exercises.exercises.length === 0}
          onStart={startNow}
          hasProgram={!!program_}
          onPickTemplate={() => router.push('/workout/templates')}
          onChangePlace={() => setPlaceOpen(true)}
          onSwapToday={canSwapToday ? () => setSwapOpen(true) : undefined}
          onEdit={onEdit}
          onChangeDay={() => router.push(`/workout/day-change?date=${today}` as Href)}
          onLogPast={() => router.push('/workout/log-past' as Href)}
          onLogCardio={() => router.push('/health/cardio-log')}
        />
      </FadeIn>
    );

  return (
    <>
      <Screen
        title={t('title')}
        bottomInset={CAPTURE_BUTTON_CLEARANCE}
        headerRight={
          <NoticeBell count={noticeCount} onPress={() => setNoticesOpen(true)} />
        }>
        {!canSync ? <PreviewNote /> : null}

        {active && stale?.id !== active.id ? (
          <Card style={{ gap: spacing.md }}>
            <Text variant="headline">{t('plan.inProgress')}</Text>
            <Text variant="subheadline" color="secondary">
              {active.title}
            </Text>
            <Button
              title={t('plan.resume')}
              symbol="play.fill"
              onPress={() => router.push({ pathname: '/workout/[sessionId]', params: { sessionId: active.id } })}
            />
          </Card>
        ) : null}

        <WeekSection
          calendar={calendar}
          today={today}
          meta={weekMeta}
          below={
            <View>
              <RecoveryLine />
              {!readinessToday.isLoading && readiness.score === null ? <ReadinessUnknownLine /> : null}
            </View>
          }
          renderToday={renderToday}
          selected={selectedDay}
          onSelect={setSelectedDay}
        />

        <MoveSection
          move={move}
          isToday={moveIsToday}
          dateLabel={moveIsToday ? null : dayLabel(moveDay, language)}
          open={moveOpen}
          onToggle={toggleMove}
          onLogCardio={() => router.push('/health/cardio-log')}
          canLog={canSync}
        />

        {program.isError ? <ErrorCard onRetry={() => void program.refetch()} /> : null}

        <GroupedList plain>
          <ListRow title={t('plan.links.library')} onPress={() => router.push('/exercises')} />
          <ListRow title={t('plan.links.templates')} onPress={() => router.push('/workout/templates')} />
        </GroupedList>
      </Screen>

      <TrainNoticeSheet
        visible={noticesOpen}
        onClose={() => setNoticesOpen(false)}
        stale={stale}
        schedule={scheduleNotice}
        onOpenSchedule={() => router.push('/workout/setup?step=2' as Href)}
      />

      <PlaceSheet
        visible={placeOpen}
        onClose={() => setPlaceOpen(false)}
        value={kind}
        defaultKind={defaultKind}
        onChange={(k) => setTodayKind(today, k)}
        onOpenGear={() => router.push('/workout/gym')}
      />

      <SwapTodaySheet
        visible={swapOpen}
        onClose={() => setSwapOpen(false)}
        today={today}
        calendar={calendar}
        equipment={profile.equipment}
      />

      <MidnightPrompt
        visible={midnightAt !== null}
        now={midnightAt ?? new Date()}
        onClose={() => setMidnightAt(null)}
        onLogYesterday={() => {
          const at = midnightAt ?? new Date();
          setMidnightAt(null);
          router.push(`/workout/log-past?date=${time.addDays(todayLocal(at), -1)}` as Href);
        }}
        onStartNew={() => {
          setMidnightAt(null);
          startSession();
        }}
      />
    </>
  );
}
