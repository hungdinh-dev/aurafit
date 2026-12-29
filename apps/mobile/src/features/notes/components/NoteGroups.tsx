import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, FadeIn, LineIcon, SwipeRow, Text, haptics, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { DONE_ROWS, isLate, type OpenGroup } from '../groups';
import type { NoteNow } from '../now';
import type { Note } from '../rows';
import { useNoteText } from '../useNoteText';
import { listWhen } from '../when';

import { NoteRow } from './NoteRow';

export type RowActions = {
  onToggle: (note: Note) => void;
  onOpen: (note: Note) => void;
  onDelete: (note: Note) => void;
};
type Swipe = { openId: string | null; setOpenId: (id: string | null) => void };
type Props = RowActions & Swipe & { notes: readonly Note[]; now: NoteNow };

/** "Quá hạn", "Hôm nay", "Sắp tới", "Không hẹn ngày" (board GC3). */
export function OpenNotes({ group, ...props }: Props & { group: OpenGroup }) {
  const { t } = useTranslation('notes');
  return (
    <View>
      <Text variant="footnote" weight="600" color={group === 'overdue' ? 'destructive' : 'secondary'} accessibilityRole="header" style={styles.header}>
        {t(`page.groups.${group}`)}
      </Text>
      <Rows group={group} {...props} />
    </View>
  );
}

/** "Đã xong": folded, the last one done first. */
export function DoneNotes({ count, ...props }: Props & { count: number }) {
  const { t } = useTranslation('notes');
  const { colors } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const ring = useFocusRing(colors.tint, -2);
  return (
    <View style={styles.done}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={isOpen}
        accessibilityLabel={`${t('page.done')}, ${count}`}
        onPress={() => {
          haptics.selection();
          setIsOpen(!isOpen);
        }}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={({ pressed }) => [styles.fold, { backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 }, ring.style]}>
        <LineIcon name="checkmark" size={22} color="secondary" />
        <Text variant="body" style={styles.foldName}>
          {t('page.done')}
        </Text>
        <Text variant="subheadline" color="secondary" style={styles.count}>
          {String(count)}
        </Text>
        <View style={isOpen ? styles.up : null}>
          <LineIcon name="chevron.down" size={18} color="secondary" />
        </View>
      </Pressable>
      {isOpen ? (
        <FadeIn style={styles.done}>
          <Rows group="done" {...props} />
          {count > props.notes.length ? (
            <Text variant="footnote" color="secondary" style={styles.more}>
              {t('page.doneLast', { count: DONE_ROWS })}
            </Text>
          ) : null}
        </FadeIn>
      ) : null}
    </View>
  );
}

function Rows({ group, notes, now, openId, setOpenId, onToggle, onOpen, onDelete }: Props & { group: OpenGroup | 'done' }) {
  const { t } = useTranslation(['notes', 'common']);
  const words = useNoteText();
  return (
    <Card padding={0}>
      {notes.map((note, i) => (
        <SwipeRow
          key={note.id}
          open={openId === note.id}
          onOpenChange={(isOpen) => setOpenId(isOpen ? note.id : null)}
          actionLabel={t('common:actions.delete')}
          actionA11yLabel={t('row.delete', { title: note.title })}
          actionIcon="trash"
          onAction={() => onDelete(note)}>
          <NoteRow
            note={note}
            when={words.when(listWhen(note, group), now.today)}
            isLate={isLate(note, now)}
            isFirst={i === 0}
            onToggle={() => onToggle(note)}
            onOpen={() => onOpen(note)}
            onDelete={() => onDelete(note)}
            style={styles.row}
          />
        </SwipeRow>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: spacing.sm },
  row: { paddingHorizontal: spacing.lg },
  done: { gap: spacing.md },
  fold: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, borderRadius: 20, paddingHorizontal: spacing.lg },
  foldName: { flex: 1 },
  count: { fontVariant: ['tabular-nums'] },
  up: { transform: [{ rotate: '180deg' }] },
  more: { marginHorizontal: spacing.xs },
});
