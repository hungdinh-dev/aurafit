import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { LineIcon, MIN_TOUCH, Text, haptics, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import type { Note } from '../rows';

import { onSpace } from './press';

const ROW = 48;
const CIRCLE = 26;
const FADE = { transitionProperty: 'background-color', transitionDuration: '180ms' } as unknown as ViewStyle;

/** One note: the circle ticks it off, the text opens it (boards GC1, GC3). */
export function NoteRow({ note, when, isLate = false, isFirst, onToggle, onOpen, onDelete, style }: {
  note: Note;
  /** Day and time in words; empty = none. */
  when: string;
  isLate?: boolean;
  isFirst: boolean;
  onToggle: () => void;
  onOpen: () => void;
  /** Where a swipe deletes: the same for screen readers. */
  onDelete?: () => void;
  style?: ViewStyle;
}) {
  const { t } = useTranslation('notes');
  const { colors } = useTheme();
  const tickRing = useFocusRing(colors.tint, -2);
  const textRing = useFocusRing(colors.tint, -2);
  const { title } = note;
  const isDone = note.doneAt !== null;
  const toggle = () => {
    haptics.light();
    onToggle();
  };
  return (
    <View style={[styles.row, style]}>
      <Pressable
        role="checkbox"
        aria-checked={isDone}
        accessibilityLabel={t(isDone ? 'row.untick' : 'row.tick', { title })}
        onPress={toggle}
        {...onSpace(toggle)}
        onFocus={tickRing.onFocus}
        onBlur={tickRing.onBlur}
        style={({ pressed }) => [styles.tick, { opacity: pressed ? 0.6 : 1 }, tickRing.style]}>
        <View style={[styles.circle, FADE, isDone ? { backgroundColor: colors.tint } : { borderWidth: 1.8, borderColor: colors.tertiaryLabel }]}>
          {isDone ? <LineIcon name="checkmark" size={16} strokeWidth={2.8} color="onTint" /> : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[t('row.edit', { title }), when, isLate ? t('row.late') : ''].filter(Boolean).join(', ')}
        accessibilityActions={onDelete ? [{ name: 'delete', label: t('row.delete', { title }) }] : undefined}
        onAccessibilityAction={onDelete}
        onPress={onOpen}
        onFocus={textRing.onFocus}
        onBlur={textRing.onBlur}
        style={({ pressed }) => [styles.text, { opacity: pressed ? 0.6 : 1 }, textRing.style]}>
        {isFirst ? null : <View style={[styles.line, { backgroundColor: colors.separator }]} />}
        <Text variant="body" numberOfLines={2} color={isDone ? 'tertiary' : 'label'} style={[styles.title, isDone ? styles.done : null]}>
          {title}
        </Text>
        {when ? (
          <Text variant="footnote" color={isLate ? 'destructive' : 'secondary'} style={styles.when}>
            {when}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', minHeight: ROW },
  tick: { width: MIN_TOUCH, minHeight: ROW, justifyContent: 'center' },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center' },
  // Too narrow for both (320 pt, large text): the day goes under the title.
  text: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    columnGap: 10,
    paddingVertical: 6,
  },
  line: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth },
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 0 },
  done: { textDecorationLine: 'line-through' },
  when: { flexShrink: 0, fontVariant: ['tabular-nums'], paddingRight: spacing.xxs },
});
