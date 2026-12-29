import { notes } from '@aurafit/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { LiveRegion } from '@/features/pwa/components/BannerParts';
import { LineIcon, MIN_TOUCH, haptics, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import type { NoteNow } from '../now';
import type { NoteFieldRef, NoteLine } from '../useNoteLine';

import { LineChips } from './LineChips';
import { LineNotices } from './LineNotices';
import { NoteEditor } from './NoteEditor';
import { NoteField } from './NoteField';
import type { NoteSheetTarget } from './NoteSheet';
import { KEEP_FOCUS } from './press';

/** On a desktop the app is a column of this width (public/index.html). */
const COLUMN = 480;
/** What the box takes beside its text: border, padding, gap and the button. */
const BOX_SIDES = 2 * 2 + spacing.md + spacing.xs + MIN_TOUCH;
/** Average width of a letter as a share of the text size: enough to choose a hint that fits (our own rule). */
const LETTER = 0.47;

/** "Thêm ghi chú": one line and Enter is a note (boards GC1, GC3). */
export function NoteInput({ input, line, now, place }: { input: NoteFieldRef; line: NoteLine; now: NoteNow; place: 'card' | 'page' }) {
  const { t } = useTranslation('notes');
  const { colors, typography } = useTheme();
  const { width } = useWindowDimensions();
  const [target, setTarget] = useState<NoteSheetTarget | null>(null);
  usePastedList(input, line.addAll);

  const room = Math.min(width, COLUMN) - 2 * spacing.gutter - (place === 'card' ? 2 * spacing.lg : 0) - BOX_SIDES;
  const full = t('input.hint');
  const fits = full.length * LETTER * (typography.subheadline.fontSize ?? 15) <= room;
  const { note } = line;
  return (
    <View>
      <NoteField
        ref={input}
        value={line.text}
        onChangeText={line.type}
        onSubmit={line.submit}
        keepFocus
        label={t('input.label')}
        hint={line.added ? t('input.hintNext') : fits ? full : t('input.hintShort')}
        background={place === 'page' ? colors.surface : undefined}>
        <AddButton isReady={note !== null} onPress={line.submit} />
      </NoteField>
      {note ? <LineChips note={note} now={now} onDrop={line.drop} onMore={() => setTarget({ kind: 'new', fields: note })} /> : null}
      <LineNotices line={line} />
      <LiveRegion text={line.added ? t('input.added', { title: line.added.title }) : ''} />
      <NoteEditor target={target} onClose={() => setTarget(null)} onAdd={line.addFromSheet} />
    </View>
  );
}

function AddButton({ isReady, onPress }: { isReady: boolean; onPress: () => void }) {
  const { t } = useTranslation('notes');
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('input.add')}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      {...KEEP_FOCUS}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.add, { opacity: pressed ? 0.6 : 1 }, ring.style]}>
      <View style={[styles.circle, { backgroundColor: isReady ? colors.tint : colors.fill }]}>
        <LineIcon name="plus" size={20} strokeWidth={2.4} color={isReady ? 'onTint' : 'tertiary'} />
      </View>
    </Pressable>
  );
}

/** Web: react-native-web has no `onPaste`, and a one-line field joins the lines of a pasted list. */
function usePastedList(input: NoteFieldRef, addAll: NoteLine['addAll']) {
  const latest = useRef(addAll);
  useEffect(() => {
    latest.current = addAll;
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = input.current as unknown as HTMLInputElement | null;
    if (!node) return;
    const onPaste = (e: ClipboardEvent) => {
      const pasted = e.clipboardData?.getData('text/plain') ?? '';
      if (notes.splitNoteLines(pasted).length < 2) return;
      e.preventDefault();
      const { value } = node;
      const from = node.selectionStart ?? value.length;
      const to = node.selectionEnd ?? from;
      latest.current(value.slice(0, from) + pasted + value.slice(to));
    };
    node.addEventListener('paste', onPaste);
    return () => node.removeEventListener('paste', onPaste);
  }, [input]);
}

const styles = StyleSheet.create({
  add: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
