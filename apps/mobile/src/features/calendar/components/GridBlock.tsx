/** One block on the hours (board LC1): a training block, or a note. `../looks.ts` says which lines it has. */
import { StyleSheet } from 'react-native';

import { PressScale, SymbolIcon, useTheme, type PressScaleProps, type SFSymbol } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import type { TimeBlock } from '../blocks';
import { BLOCK_BORDER, iconOnlyPx, noteLook, sessionLook, type Box } from '../looks';
import type { NoteBlock } from '../model';
import { useCalendarTones } from '../tones';
import type { CalendarLabels } from '../useCalendarLabels';
import { FixedText } from './FixedText';

interface BlockProps<T> {
  block: T;
  /** Size it is drawn at: decides which lines fit. */
  box: Box;
  labels: CalendarLabels;
  onPress: () => void;
}

/** Fills its slot; the slot holds the place on the grid. */
function BlockButton({ style, ...rest }: PressScaleProps) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return <PressScale accessibilityRole="button" {...rest} onFocus={ring.onFocus} onBlur={ring.onBlur} style={[styles.block, style, ring.style]} />;
}

/** In the week view two blocks at the same time are too narrow for a word. */
function BlockIcon({ name, size, color }: { name: SFSymbol; size: number; color: string }) {
  return <SymbolIcon name={name} size={size} color={color} weight="semibold" style={styles.icon} />;
}

export function SessionBlock({ block, box, labels, onPress }: BlockProps<TimeBlock>) {
  const { f, blockName, detailOf, sessionA11y } = labels;
  const { bg, fg, edge } = useCalendarTones()[block.state];
  const iconPx = iconOnlyPx(box.width);
  if (iconPx !== null) {
    return (
      <BlockButton
        accessibilityLabel={sessionA11y(block)}
        onPress={onPress}
        style={[styles.session, styles.middle, { backgroundColor: bg, borderColor: block.estimated ? edge : 'transparent' }]}>
        <BlockIcon name={block.tag ? 'dumbbell' : 'figure.walk'} size={iconPx} color={fg} />
      </BlockButton>
    );
  }
  const look = sessionLook(box, block.estimated);
  // Two lines are for two words: one word would break in the middle ("Uppe-r").
  const name = blockName(block);
  const start = `${look.hasTilde ? '~' : ''}${f.timeOfDay(block.startMin)}`;
  // A workout that was never closed has no end to show.
  const range = look.hasEnd && block.minutes > 0 ? `${start} – ${f.timeOfDay(block.startMin + block.minutes)}` : start;
  const detail = look.detailLines > 0 ? detailOf(block) : '';
  return (
    <BlockButton
      accessibilityLabel={sessionA11y(block)}
      onPress={onPress}
      style={[
        styles.session,
        { backgroundColor: bg, borderColor: block.estimated ? edge : 'transparent', paddingTop: look.paddingTop, paddingHorizontal: look.paddingHorizontal },
        look.paddingTop === 0 ? styles.middle : null,
      ]}>
      <FixedText look={look.name} numberOfLines={name.includes(' ') ? look.nameLines : 1} isClipped={look.isClipped} weight="700" color={fg}>
        {name}
      </FixedText>
      <FixedText look={look.time} isClipped color={fg} style={styles.digits}>
        {range}
      </FixedText>
      {detail ? (
        <FixedText look={look.time} numberOfLines={look.detailLines} color={fg}>
          {detail}
        </FixedText>
      ) : null}
    </BlockButton>
  );
}

export function NoteOnGrid({ block, box, labels, onPress }: BlockProps<NoteBlock>) {
  const { note, startMin } = block;
  const tones = useCalendarTones();
  const { bg, fg } = note.doneAt ? tones.noteDone : tones.note;
  const iconPx = iconOnlyPx(box.width);
  if (iconPx !== null) {
    return (
      <BlockButton accessibilityLabel={labels.noteA11y(block)} onPress={onPress} style={[styles.middle, { backgroundColor: bg }]}>
        <BlockIcon name={note.doneAt ? 'checkmark' : 'note.text'} size={iconPx} color={fg} />
      </BlockButton>
    );
  }
  const look = noteLook(box.width);
  const { isTimeBelow } = look;
  const time = look.time ? (
    <FixedText look={look.time} color={fg} style={styles.digits}>
      {labels.f.timeOfDay(startMin)}
    </FixedText>
  ) : null;
  return (
    <BlockButton
      accessibilityLabel={labels.noteA11y(block)}
      onPress={onPress}
      style={[isTimeBelow ? styles.middle : styles.line, { backgroundColor: bg, paddingHorizontal: look.paddingHorizontal }]}>
      {isTimeBelow ? null : time}
      <FixedText
        look={look.name}
        numberOfLines={look.nameLines}
        weight="700"
        color={fg}
        style={[isTimeBelow ? null : styles.fill, note.doneAt ? styles.struck : null]}>
        {note.title}
      </FixedText>
      {isTimeBelow ? time : null}
    </BlockButton>
  );
}

const styles = StyleSheet.create({
  // Width is written out: a web button does not stretch by itself.
  block: { flex: 1, width: '100%', borderRadius: 10, overflow: 'hidden' },
  session: { borderWidth: BLOCK_BORDER, borderStyle: 'dashed' },
  middle: { justifyContent: 'center' },
  icon: { alignSelf: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  // The name takes what the time leaves of the line.
  fill: { flex: 1, minWidth: 0 },
  struck: { textDecorationLine: 'line-through' },
  digits: { fontVariant: ['tabular-nums'] },
});
