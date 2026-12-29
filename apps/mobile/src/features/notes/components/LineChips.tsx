import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { LineIcon, MIN_TOUCH, Text, haptics, spacing, useTheme, type SFSymbol } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import type { NoteNow } from '../now';
import type { NoteFields } from '../rows';
import { upperFirst, useNoteText } from '../useNoteText';

import { KEEP_FOCUS } from './press';

/** What the app read in the line (board GC1): × takes a part back, the bell opens the sheet. */
export function LineChips({ note, now, onDrop, onMore }: {
  note: NoteFields;
  now: NoteNow;
  onDrop: (part: 'date' | 'time') => void;
  onMore: () => void;
}) {
  const { t } = useTranslation('notes');
  const { colors } = useTheme();
  const words = useNoteText();
  const ring = useFocusRing(colors.tint);
  return (
    <View style={styles.chips}>
      {note.date !== null ? (
        <ReadChip symbol="calendar" text={upperFirst(words.day(note.date, now.today))} dropLabel={t('input.dropDate')} onDrop={() => onDrop('date')} />
      ) : null}
      {note.timeMin !== null ? (
        <ReadChip symbol="clock" text={words.clock(note.timeMin)} dropLabel={t('input.dropTime')} onDrop={() => onDrop('time')} />
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          haptics.selection();
          onMore();
        }}
        {...KEEP_FOCUS}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={({ pressed }) => [styles.chip, styles.more, { borderColor: colors.separator, opacity: pressed ? 0.6 : 1 }, ring.style]}>
        <LineIcon name="bell" size={18} />
        <Text variant="subheadline" weight="600" style={styles.moreText}>
          {t(note.date === null ? 'input.setDate' : note.timeMin === null ? 'input.setTime' : 'input.setReminder')}
        </Text>
      </Pressable>
    </View>
  );
}

function ReadChip({ symbol, text, dropLabel, onDrop }: { symbol: SFSymbol; text: string; dropLabel: string; onDrop: () => void }) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <View style={[styles.chip, { backgroundColor: colors.tintSoft }]}>
      <LineIcon name={symbol} size={18} color="tint" />
      <Text variant="subheadline" weight="600" color="tint" style={styles.readText}>
        {text}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={dropLabel}
        onPress={() => {
          haptics.selection();
          onDrop();
        }}
        {...KEEP_FOCUS}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={({ pressed }) => [styles.drop, { opacity: pressed ? 0.5 : 1 }, ring.style]}>
        <LineIcon name="xmark" size={14} strokeWidth={2.6} color="tint" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, paddingLeft: spacing.md },
  readText: { marginLeft: 6, flexShrink: 1 },
  drop: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  more: { gap: 6, paddingRight: 14, borderWidth: 1 },
  moreText: { flexShrink: 1 },
});
