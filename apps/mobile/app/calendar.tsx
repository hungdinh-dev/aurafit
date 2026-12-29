import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CalendarError, CalendarSkeleton, NotesError } from '@/features/calendar/components/CalendarStates';
import { DateNav } from '@/features/calendar/components/DateNav';
import { DayNotesSheet } from '@/features/calendar/components/DayNotesSheet';
import { HourGrid } from '@/features/calendar/components/HourGrid';
import { Legend } from '@/features/calendar/components/Legend';
import { MonthGrid } from '@/features/calendar/components/MonthGrid';
import { TrainingRow } from '@/features/calendar/components/TrainingRow';
import { VIEW_BAR_CLEARANCE, ViewBar } from '@/features/calendar/components/ViewBar';
import { isNoteBlock, noteAtHour, noteFromPlus, type CalendarBlock, type NewNote, type TopChip } from '@/features/calendar/model';
import { useCalendarData } from '@/features/calendar/useCalendarData';
import { useCalendarLabels } from '@/features/calendar/useCalendarLabels';
import { useCalendarView } from '@/features/calendar/useCalendarView';
import { useNoteActions } from '@/features/notes/api';
import { NoteSheet, type NoteSheetTarget } from '@/features/notes/components/NoteSheet';
import { useNoteNow } from '@/features/notes/now';
import type { Note } from '@/features/notes/rows';
import { UndoToast } from '@/features/nutrition/components/UndoToast';
import { DayViewSheet } from '@/features/workout/calendar/components/DayViewSheet';
import { useCalendarActions } from '@/features/workout/calendar/useCalendarActions';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { useAuth } from '@/lib/auth';
import { Button, FadeIn, SHEET_CLOSE_MS, Screen, Text, dialog, haptics, spacing } from '@/ui';

/**
 * Lịch (NOT-03, board LC1): training, notes and the weekly meeting on one calendar, by the hour or by
 * the month. Which session is on which day is changed in Lịch tập, not here.
 */
export default function CalendarScreen() {
  const labels = useCalendarLabels();
  const { t } = labels;
  const { user, isSignedIn } = useAuth();
  const now = useNoteNow();
  const { today } = now;
  const { span, anchor, move, goToday, changeSpan, openWeek } = useCalendarView(today);
  const { status, isShown, days, training, notes, retry } = useCalendarData(anchor, span, today);
  const { setDone } = useNoteActions();
  const { onSummary, onLogPast } = useCalendarActions(useDayLabels());

  const [trainingDay, setTrainingDay] = useState<string | null>(null);
  const [notesDay, setNotesDay] = useState<string | null>(null);
  const [target, setTarget] = useState<NoteSheetTarget | null>(null);

  const openBlock = (block: CalendarBlock) => {
    haptics.selection();
    if (isNoteBlock(block)) setTarget({ kind: 'edit', note: block.note });
    else if (block.workoutId) onSummary(block.workoutId);
    else if (block.activity) router.push('/health/cardio' as Href);
    else if (block.state === 'missed') onLogPast(block.date);
    else setTrainingDay(block.date);
  };
  const openChip = (chip: TopChip, date: string) => {
    haptics.selection();
    if (chip.kind === 'session') setTrainingDay(date);
    if (chip.kind === 'notes') setNotesDay(date);
    if (chip.kind !== 'meeting') return;
    // The Plan tab is under this page already: go back to it, a push would stack a second set of tabs.
    if (chip.state === 'due') router.push('/plan/meeting' as Href);
    else router.dismissTo('/plan' as Href);
  };
  const editFromList = (note: Note) => {
    setNotesDay(null);
    // Two sheets cannot be open at once: this one opens when the list is gone.
    setTimeout(() => setTarget({ kind: 'edit', note }), SHEET_CLOSE_MS + 40);
  };
  const askToSignIn = async () => {
    const text = { title: t('guest.title'), message: t('guest.body') };
    // The preview without an account has no way to the sign-in page.
    if (isSignedIn) return dialog.notify(text);
    const isYes = await dialog.confirm({ ...text, confirmLabel: t('guest.signIn'), cancelLabel: t('guest.later') });
    if (isYes) router.push('/welcome');
  };
  const add = (fields: NewNote) => {
    if (user) setTarget({ kind: 'new', fields });
    else void askToSignIn();
  };

  // The server has no notes yet: then the calendar is about training only.
  const hasNotes = !notes.missing;
  const isMonth = span === 'month';
  const hasEstimated = !isMonth && days.some((d) => d.blocks.some((b) => !isNoteBlock(b) && b.estimated));
  const hints = isMonth ? [t('hint.month')] : [...(hasNotes ? [t('hint.add')] : []), t('hint.open')];

  return (
    <View style={styles.page}>
      <Screen gap={spacing.md} bottomInset={VIEW_BAR_CLEARANCE}>
        <PushedHeader
          headerRight={
            hasNotes ? () => <Button title={t('notesLink')} variant="plain" size="medium" onPress={() => router.push('/notes' as Href)} /> : undefined
          }
        />
        <View style={styles.heading}>
          <View style={styles.titleRow}>
            <Text variant="largeTitle" accessibilityRole="header" style={styles.title}>
              {t('title')}
            </Text>
            <DateNav today={today} labels={labels} onMove={move} onToday={goToday} />
          </View>
          <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite">
            {labels.rangeText(anchor, span)}
          </Text>
        </View>
        {user ? null : <PreviewNote text={t('guest.preview')} />}
        {status === 'error' ? <CalendarError onRetry={retry} /> : null}
        {status === 'loading' ? <CalendarSkeleton weeks={isMonth ? days.length / 7 : null} /> : null}
        {status === 'ready' ? (
          <>
            {user ? <NotesError notes={notes} /> : null}
            <FadeIn>
              {isMonth ? (
                <MonthGrid days={days} month={anchor} today={today} labels={labels} onDay={openWeek} />
              ) : (
                <HourGrid
                  days={days}
                  now={now}
                  labels={labels}
                  onBlock={openBlock}
                  onChip={openChip}
                  onAdd={hasNotes ? (date, hour) => add(noteAtHour(date, hour)) : undefined}
                />
              )}
            </FadeIn>
            <View style={styles.about}>
              <Legend hasNotes={hasNotes} hasEstimated={hasEstimated} labels={labels} />
              <Text variant="footnote" color="secondary" style={styles.hint}>
                {hints.join(' ')}
              </Text>
            </View>
            <TrainingRow training={training} labels={labels} />
          </>
        ) : null}
      </Screen>
      {isShown && status !== 'error' ? (
        <ViewBar span={span} labels={labels} onSpan={changeSpan} onAdd={hasNotes ? () => add(noteFromPlus({ anchor, span }, now)) : undefined} />
      ) : null}
      <DayViewSheet date={trainingDay} calendar={training} today={today} onClose={() => setTrainingDay(null)} />
      <DayNotesSheet date={notesDay} days={days} labels={labels} onDone={setDone} onEdit={editFromList} onClose={() => setNotesDay(null)} />
      <NoteSheet target={target} onClose={() => setTarget(null)} />
      <UndoToast bottom={VIEW_BAR_CLEARANCE + spacing.sm} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  heading: { gap: spacing.xs },
  // Not the title of `Screen`: with large text or on a small phone the buttons go below it.
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: spacing.sm },
  title: { flexGrow: 1 },
  about: { gap: spacing.sm },
  hint: { paddingHorizontal: spacing.xs },
});
