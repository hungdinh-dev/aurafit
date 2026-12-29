/** What stands above the hours of one day (board LC1): a session without a time, sport, rest, notes, the meeting. */
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { MIN_TOUCH, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { chipLook, type ChipLook } from '../looks';
import type { DayView, TopChip } from '../model';
import { useCalendarTones, type Tone } from '../tones';
import type { CalendarLabels } from '../useCalendarLabels';
import { FixedText } from './FixedText';

const CHIP_PX = 28;
/** The touch area is 44 px, the chip in it 28. */
const REACH_PX = (MIN_TOUCH - CHIP_PX) / 2;
/** Free space under the chips; the touch area of the last one ends with it. */
export const CHIPS_BOTTOM_PX = REACH_PX;

export function TopChips({
  day,
  width,
  labels,
  onPress,
}: {
  day: DayView;
  /** Width of the day's column. */
  width: number;
  labels: CalendarLabels;
  onPress: (chip: TopChip, date: string) => void;
}) {
  const { t, dayLabel, restName, sportTag, tagName } = labels;
  const tones = useCalendarTones();
  const look = chipLook(width);
  const on = dayLabel(day.date);

  return day.chips.map((chip, i) => {
    const place = [i === 0 ? styles.first : null, i === day.chips.length - 1 ? styles.last : null];
    const button = { look, place, onPress: () => onPress(chip, day.date) };
    switch (chip.kind) {
      case 'session':
        return (
          <ChipButton
            key={chip.kind}
            {...button}
            tone={tones[chip.state]}
            isDashed
            text={tagName(chip.tag)}
            accessibilityLabel={[tagName(chip.tag), on, t('a11y.untimed'), t(`state.${chip.state}`)].join(', ')}
          />
        );
      case 'notes': {
        const { open } = chip;
        const count = open || chip.notes.length;
        return (
          <ChipButton
            key={chip.kind}
            {...button}
            tone={open > 0 ? tones.note : tones.noteDone}
            isStruck={open === 0}
            text={look.isShort ? String(count) : t('chip.notes', { count })}
            accessibilityLabel={[t(open > 0 ? 'a11y.notesOpen' : 'a11y.notesDone', { count }), on].join(', ')}
          />
        );
      }
      case 'meeting':
        return (
          <ChipButton
            key={chip.kind}
            {...button}
            tone={tones.meeting}
            text={t(look.isShort ? 'chip.meetingShort' : 'chip.meeting')}
            accessibilityLabel={[t('a11y.meeting'), on].join(', ')}
          />
        );
      default:
        return (
          <View key={chip.kind} style={[styles.chip, { backgroundColor: tones.rest.bg, paddingHorizontal: look.paddingHorizontal }]}>
            <FixedText look={look.text} weight="600" color={tones.rest.fg}>
              {chip.kind === 'rest' ? restName : sportTag(chip.sport)}
            </FixedText>
          </View>
        );
    }
  });
}

function ChipButton({
  look,
  place,
  tone,
  text,
  isDashed = false,
  isStruck = false,
  accessibilityLabel,
  onPress,
}: {
  look: ChipLook;
  place: StyleProp<ViewStyle>;
  tone: Tone;
  text: string;
  /** A session without a time, like one at an estimated time on the hours. */
  isDashed?: boolean;
  isStruck?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={[styles.touch, place, ring.style]}>
      {({ pressed }) => (
        <View
          style={[
            styles.chip,
            { backgroundColor: tone.bg, paddingHorizontal: look.paddingHorizontal, opacity: pressed ? 0.6 : 1 },
            isDashed ? [styles.dashed, { borderColor: tone.edge }] : null,
          ]}>
          <FixedText look={look.text} isClipped={look.isShort} weight="600" color={tone.fg} style={isStruck ? styles.struck : null}>
            {text}
          </FixedText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { width: '100%', height: MIN_TOUCH, justifyContent: 'center', borderRadius: 9 },
  // The first one reaches up over the day's number, the last one down to the hours.
  first: { marginTop: -REACH_PX },
  last: { marginBottom: -REACH_PX },
  chip: { height: CHIP_PX, borderRadius: 9, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  dashed: { borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed' },
  struck: { textDecorationLine: 'line-through' },
});
