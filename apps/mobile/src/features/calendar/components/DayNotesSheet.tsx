/** The notes of one day that have no time (board LC1, the "2 việc" chip): tick them, or open one to change it. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { NoteRow } from '@/features/notes/components/NoteRow';
import type { Note } from '@/features/notes/rows';
import { BottomSheet, GlassButton, Text, haptics, spacing } from '@/ui';

import { wholeDayNotes, type DayView } from '../model';
import type { CalendarLabels } from '../useCalendarLabels';

interface ListProps {
  labels: CalendarLabels;
  /** Rejects when the server refused. */
  onDone: (id: string, isDone: boolean) => Promise<unknown>;
  onEdit: (note: Note) => void;
}

export function DayNotesSheet({
  date,
  days,
  onClose,
  ...list
}: ListProps & {
  /** Day shown; null = closed. */
  date: string | null;
  days: readonly DayView[];
  onClose: () => void;
}) {
  const { t } = useTranslation('common');
  // Keep the last day rendered while the sheet slides out.
  const [shown, setShown] = useState(date);
  if (date && date !== shown) setShown(date);
  return (
    <BottomSheet
      visible={date !== null}
      onClose={onClose}
      title={shown ? list.labels.f.longDate(shown) : undefined}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('actions.close')} onPress={onClose} />}>
      <NoteList notes={wholeDayNotes(days.find((d) => d.date === shown))} {...list} />
    </BottomSheet>
  );
}

function NoteList({ notes, labels, onDone, onEdit }: ListProps & { notes: readonly Note[] }) {
  // A ticked note stays where it is until the list is opened again.
  const [order] = useState(() => notes.map((n) => n.id));
  const [isFailed, setFailed] = useState(false);
  const rows = [...notes].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  const toggle = async (note: Note) => {
    setFailed(false);
    try {
      await onDone(note.id, note.doneAt === null);
    } catch {
      // Said here: on the web a dialog would open under the sheet.
      haptics.error();
      setFailed(true);
    }
  };

  return (
    <View>
      {rows.map((note, i) => (
        <NoteRow key={note.id} note={note} when="" isFirst={i === 0} onToggle={() => void toggle(note)} onOpen={() => onEdit(note)} />
      ))}
      {isFailed ? (
        <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite" style={styles.failed}>
          {labels.t('dayNotes.error')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  failed: { paddingTop: spacing.sm },
});
