import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View, type TextInput } from 'react-native';

import { BottomSheet, Button, LineIcon, MIN_TOUCH, SHEET_CLOSE_MS, SHEET_OPEN_MS, Text, haptics, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { DAY_CHOICES, dayChoice, draftOf, fieldsOfDraft, isSameNote, withDay, type DayChoice } from '../draft';
import { readNow, useNoteNow } from '../now';
import type { NoteFields } from '../rows';
import { useNoteChanges } from '../useNoteChanges';
import { useNoteText } from '../useNoteText';

import { MonthPicker } from './MonthPicker';
import { NoteField } from './NoteField';
import type { NoteSheetTarget } from './NoteSheet';
import { RadioChip } from './RadioChip';
import { TimeFields } from './TimeFields';

/**
 * The sheet itself (board GC2). `onAdd` gets a new note once the sheet has closed: the line on Today
 * adds it its own way, everybody else uses `NoteSheet`.
 */
export function NoteEditor({ target, onClose, onAdd }: {
  target: NoteSheetTarget | null;
  onClose: () => void;
  onAdd: (fields: NoteFields) => void;
}) {
  const { t } = useTranslation('notes');
  const { edit, remove } = useNoteChanges();
  const isOpen = target !== null;
  // What it was opened with: stays while the sheet slides out, and starts a fresh form each time.
  const [opening, setOpening] = useState<{ id: number; isOpen: boolean; target: NoteSheetTarget | null }>({ id: 0, isOpen: false, target: null });
  if (isOpen !== opening.isOpen) setOpening(isOpen ? { id: opening.id + 1, isOpen, target } : { ...opening, isOpen });
  const shown = opening.target;

  const afterClose = (run: () => void) => {
    if (!isOpen) return;
    onClose();
    setTimeout(run, SHEET_CLOSE_MS);
  };
  const save = (fields: NoteFields) => {
    if (shown?.kind === 'new') afterClose(() => onAdd(fields));
    else if (shown && !isSameNote(shown.note, fields)) afterClose(() => edit(shown.note, fields));
    else onClose();
  };
  return (
    <BottomSheet
      visible={isOpen}
      onClose={onClose}
      title={t(shown?.kind === 'new' ? 'sheet.new' : 'sheet.edit')}
      headerRight={shown?.kind === 'edit' ? <DeleteButton onPress={() => afterClose(() => remove(shown.note))} /> : undefined}
      maxHeight={0.92}
      scroll={false}>
      {shown ? <NoteForm key={opening.id} target={shown} onSave={save} /> : null}
    </BottomSheet>
  );
}

function NoteForm({ target, onSave }: { target: NoteSheetTarget; onSave: (fields: NoteFields) => void }) {
  const { t } = useTranslation(['notes', 'common']);
  const now = useNoteNow();
  const words = useNoteText();
  const isNew = target.kind === 'new';
  const saved = isNew ? undefined : target.note;
  const [draft, setDraft] = useState(() => draftOf(isNew ? target.fields : target.note, readNow()));
  const fields = fieldsOfDraft(draft);
  const choice = dayChoice(draft, now);

  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const [startsEmpty] = useState(() => draft.title.trim() === '');
  useEffect(() => {
    if (!startsEmpty) return;
    const timer = setTimeout(() => field.current?.focus(), SHEET_OPEN_MS);
    return () => clearTimeout(timer);
  }, [startsEmpty]);

  const save = () => {
    if (fields.title) onSave(fields);
  };
  const dayLabel = (day: DayChoice) =>
    day === 'pick' && choice === 'pick' && draft.date !== null ? words.shortDay(draft.date, now.today) : t(`sheet.days.${day}`);
  return (
    <>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <NoteField
          ref={field}
          value={draft.title}
          onChangeText={(title) => setDraft((d) => ({ ...d, title }))}
          // A new note only needs its words. When changing one, Enter just puts the keyboard away.
          onSubmit={isNew ? save : undefined}
          label={t('sheet.text')}
          hint={t('sheet.textHint')}
        />
        <Text variant="headline" accessibilityRole="header" style={styles.heading}>
          {t('sheet.date')}
        </Text>
        <View role="radiogroup" aria-label={t('sheet.date')} style={styles.days}>
          {DAY_CHOICES.map((day) => (
            <RadioChip key={day} label={dayLabel(day)} isOn={day === choice} onPress={() => setDraft((d) => withDay(d, day, now))} />
          ))}
        </View>
        {choice === 'pick' ? <MonthPicker value={draft.date} today={now.today} onChange={(date) => setDraft((d) => ({ ...d, date }))} /> : null}
        {draft.date !== null ? <TimeFields draft={draft} now={now} saved={saved} onChange={setDraft} /> : null}
      </ScrollView>
      <Button title={t('common:actions.save')} disabled={!fields.title} onPress={save} />
    </>
  );
}

function DeleteButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation('common');
  const { colors } = useTheme();
  const ring = useFocusRing(colors.destructive, -2);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptics.light();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.delete, { opacity: pressed ? 0.6 : 1 }, ring.style]}>
      <LineIcon name="trash" size={18} color="destructive" />
      <Text variant="subheadline" weight="600" color="destructive">
        {t('actions.delete')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Out to the edges of the sheet, so the row of reminders can scroll under them.
  scroll: { flexGrow: 0, flexShrink: 1, marginHorizontal: -spacing.gutter },
  form: { paddingHorizontal: spacing.gutter },
  heading: { marginTop: spacing.lg, marginBottom: spacing.sm, marginHorizontal: spacing.xs },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  delete: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.sm,
    marginRight: -spacing.sm,
    borderRadius: MIN_TOUCH / 2,
  },
});
