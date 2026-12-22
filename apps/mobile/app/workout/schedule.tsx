import { time, workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  todayLocal,
  useActiveProgram,
  useCanSync,
  useCreateProgram,
  useGymProfile,
  useTrainingPrefs,
} from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { DayEditSheet } from '@/features/workout/calendar/components/DayEditSheet';
import { MonthSection } from '@/features/workout/calendar/components/MonthSection';
import { ProgramWeek, SuggestedWeek, SuggestionCard } from '@/features/workout/calendar/components/ScheduleWeekParts';
import { SessionTimeSheet } from '@/features/workout/calendar/components/SessionTimeSheet';
import { TimeSection, TimeViewBar, type SessionTimeTarget } from '@/features/workout/calendar/components/TimeSection';
import { FixedSportsSection } from '@/features/workout/calendar/components/WeekSection';
import type { TimeSpan } from '@/features/workout/calendar/timeGrid';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { programWeek } from '@/features/workout/plan';
import { useWorkoutStore } from '@/features/workout/store';
import { useScheduleSuggestion } from '@/features/workout/suggestion';
import { PLACE_KINDS } from '@/features/workout/train/components/PlaceSheet';
import { Button, GroupedList, ListRow, Screen, SegmentedControl, SkeletonCard, Text, dialog, haptics, spacing } from '@/ui';

type View_ = 'week' | 'month' | 'time';

/** Space under the page for the floating Lịch giờ bar. */
const TIME_BAR_CLEARANCE = 80;

/**
 * Lịch tập (WRK-30 L1 → WRK-33 L1b / L1c, PO 19/12): "Tuần | Tháng". Week: the schedule suggested
 * from the survey's training days (2-3-4-6-7 → Push, Pull, Legs, rest, Upper, Lower) with "Đổi ngày
 * tập" / "Đổi giáo án" and "Dùng lịch này" when it is not the current one; the program's week with
 * dates (tap a day → L1d "Đổi buổi"); the program row; fixed weekly sports; defaults (place, how a
 * missed session is handled). Month: the month calendar (screen 71) with the same day sheet.
 * Lịch giờ (WRK-34 L1e, `?view=time`): the hour calendar of 1 / 3 / 7 days or a month (WRK-37),
 * the week first, with past workouts; a session still to come opens L1f2.
 */
export default function ScheduleScreen() {
  const labels = useDayLabels();
  const { t, f } = labels;
  const names = useCatalogNames();
  const canSync = useCanSync();
  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<View_>(params.view === 'month' || params.view === 'time' ? params.view : 'week');
  const changeView = (v: View_) => {
    setView(v);
    router.setParams({ view: v });
  };
  const today = todayLocal();
  const program = useActiveProgram();
  const p = program.data ?? null;

  // Suggested week: the survey's days, or days picked here ("Đổi ngày tập").
  const [pickedDays, setPickedDays] = useState<number[] | null>(null);
  const [editingDays, setEditingDays] = useState(false);
  const sugg = useScheduleSuggestion(pickedDays);
  const offer = sugg.state === 'new' || pickedDays !== null || (sugg.state === 'differs' && sugg.surveyDays.length > 0);
  const toggleDay = (d: number) => {
    const base = pickedDays ?? sugg.suggestion.weekdays;
    const next = base.includes(d) ? base.filter((x) => x !== d) : [...base, d];
    setPickedDays(workout.normalizeWeekdays(next));
  };

  // "Dùng lịch này": a weekday program on the suggested days.
  const defaultKind = useWorkoutStore((s) => s.profileKind);
  const setDefaultKind = useWorkoutStore((s) => s.setProfileKind);
  const gym = useGymProfile(defaultKind);
  const prefs = useTrainingPrefs();
  const create = useCreateProgram();
  const applySuggestion = async () => {
    const s = sugg.suggestion;
    if (p) {
      const ok = await dialog.confirm({
        title: t('schedule.suggest.replaceTitle'),
        message: t('schedule.suggest.replaceBody'),
        confirmLabel: t('schedule.suggest.replace'),
        cancelLabel: t('schedule.suggest.keep'),
      });
      if (!ok) return;
    }
    const template = workout.getTemplate(s.templateSlug);
    const generated = workout.generateProgram({
      goal: prefs.data?.goal ?? 'maintain',
      level: prefs.data?.level ?? template.level,
      daysPerWeek: s.weekdays.length,
      availableEquipment: gym.profile.equipment,
      templateSlug: s.templateSlug,
      scheduleMode: 'weekday',
      weekdays: s.weekdays,
    });
    create.mutate(
      { program: generated, sessionName: (idx) => names.templateSession(s.templateSlug, idx), equipmentProfileId: gym.profile.id },
      {
        onSuccess: () => {
          haptics.success();
          setPickedDays(null);
          setEditingDays(false);
        },
        onError: () => haptics.error(),
      }
    );
  };

  // The program's week shown (from the program start to its end).
  const [weekStart, setWeekStart] = useState(() => time.startOfWeek(today));
  const calendar = useTrainingCalendar(weekStart, time.addDays(weekStart, 6), today);
  const end = p ? workout.programEnd(p) : null;
  const canPrev = !!p && time.addDays(weekStart, -1) >= time.startOfWeek(p.startedOn);
  const canNext = !!end && time.addDays(weekStart, 7) <= end;
  const [editDate, setEditDate] = useState<string | null>(null);

  // Lịch giờ (L1e): days shown, first day, and the session whose start time is being set (L1f2).
  const [span, setSpan] = useState<TimeSpan>(7);
  const [anchor, setAnchor] = useState(today);
  const [timeTarget, setTimeTarget] = useState<SessionTimeTarget | null>(null);

  const chooseDefaultPlace = async () => {
    const kind = await dialog.choose({
      title: t('schedule.defaults.place'),
      options: PLACE_KINDS.map((k) => ({ label: t(`equipmentKind.${k}`), value: k })),
      cancelLabel: t('state.cancel'),
    });
    if (kind) {
      haptics.selection();
      setDefaultKind(kind);
    }
  };

  return (
    <>
      <Screen title={t('schedule.title')} bottomInset={view === 'time' ? TIME_BAR_CLEARANCE : 0}>
        <PushedHeader />
        {!canSync ? <PreviewNote text={t('schedule.preview')} /> : null}
        <SegmentedControl
          accessibilityLabel={t('schedule.viewLabel')}
          options={[
            { value: 'week', label: t('schedule.viewWeek') },
            { value: 'month', label: t('schedule.viewMonth') },
            { value: 'time', label: t('scheduleTime.view') },
          ]}
          value={view}
          onChange={changeView}
        />

        {program.isError ? <ErrorCard onRetry={() => void program.refetch()} /> : null}

        {view === 'time' ? (
          <TimeSection today={today} span={span} anchor={anchor} onAnchorChange={setAnchor} onSpanChange={setSpan} onOpenTime={setTimeTarget} />
        ) : view === 'month' ? (
          <MonthSection today={today} onEditDay={setEditDate} />
        ) : program.isLoading || sugg.isLoading ? (
          <SkeletonCard />
        ) : (
          <>
            <SuggestionCard
              suggestion={sugg.suggestion}
              fromSurvey={pickedDays === null && sugg.surveyDays.length > 0}
              editing={editingDays}
              onToggleEditing={() => setEditingDays((v) => !v)}
              onToggleDay={toggleDay}
              onOpenTemplates={() => router.push('/workout/templates')}
            />

            {offer ? (
              <View style={styles.block}>
                <Text variant="title" accessibilityRole="header">
                  {p ? t('schedule.suggest.suggested') : t('schedule.suggest.yourWeek')}
                </Text>
                <SuggestedWeek suggestion={sugg.suggestion} />
                {create.isError ? (
                  <Text variant="footnote" color="destructive">
                    {t('templates.createError')}
                  </Text>
                ) : null}
                <Button
                  title={t('schedule.suggest.use')}
                  symbol="checkmark.circle.fill"
                  loading={create.isPending}
                  disabled={!canSync}
                  onPress={() => void applySuggestion()}
                />
                <Text variant="footnote" color="secondary" align="center">
                  {t('schedule.suggest.useNote')}
                </Text>
              </View>
            ) : null}

            {p ? (
              <View style={styles.block}>
                {offer ? (
                  <Text variant="title" accessibilityRole="header">
                    {t('schedule.suggest.current')}
                  </Text>
                ) : null}
                <ProgramWeek
                  weekStart={weekStart}
                  today={today}
                  calendar={calendar}
                  canPrev={canPrev}
                  canNext={canNext}
                  onPrev={() => setWeekStart(time.addDays(weekStart, -7))}
                  onNext={() => setWeekStart(time.addDays(weekStart, 7))}
                  onEdit={setEditDate}
                />
              </View>
            ) : null}

            {p ? (
              <GroupedList header={t('schedule.program')}>
                <ListRow
                  icon="list.bullet.rectangle"
                  title={t(`split.${p.split}`)}
                  subtitle={t('schedule.programRow', {
                    week: programWeek(p.startedOn, today, p.totalWeeks),
                    total: p.totalWeeks,
                  })}
                  accessibilityHint={t('schedule.changeProgram')}
                  onPress={() => router.push('/workout/templates')}
                />
              </GroupedList>
            ) : null}

            <FixedSportsSection calendar={calendar} today={today} />

            <GroupedList header={t('schedule.defaults.title')}>
              <ListRow
                icon="dumbbell"
                title={t('schedule.defaults.place')}
                value={t(`equipmentKind.${defaultKind}`)}
                onPress={() => void chooseDefaultPlace()}
              />
              <ListRow
                icon="arrow.triangle.2.circlepath"
                title={t('schedule.defaults.missed')}
                value={p ? t(`templates.mode.${p.scheduleMode}`) : t('templates.mode.weekday')}
                accessibilityHint={t('schedule.changeProgram')}
                onPress={() => router.push('/workout/templates')}
              />
              <ListRow icon="dumbbell" title={t('plan.gear')} onPress={() => router.push('/workout/gym' as Href)} />
            </GroupedList>
            {p ? (
              <Text variant="footnote" color="secondary" style={styles.footnote}>
                {t('schedule.programSpan', { from: f.dayMonth(p.startedOn), to: f.dayMonth(end!) })}
              </Text>
            ) : null}
          </>
        )}
      </Screen>
      {view === 'time' ? (
        <TimeViewBar span={span} onSpanChange={setSpan} onAdd={() => setEditDate(anchor < today ? today : anchor)} />
      ) : null}
      <DayEditSheet date={editDate} onClose={() => setEditDate(null)} today={today} />
      <SessionTimeSheet target={timeTarget} onClose={() => setTimeTarget(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  footnote: { paddingHorizontal: spacing.xs },
});
