import type { time } from '@aurafit/core';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance, type ViewStyle } from 'react-native';

import { MIN_TOUCH, Text, TimeWheel, haptics, radii, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { fieldsOfDraft, reminderInfo, reminderOptions, withTime, type Draft } from '../draft';
import type { NoteNow } from '../now';
import type { Note, NoteFields } from '../rows';
import { useNoteText } from '../useNoteText';

import { onSpace } from './press';
import { RadioChip } from './RadioChip';

/** Minutes between two rows of the wheel. */
const STEP = 5;

type Update = (change: (draft: Draft) => Draft) => void;

/** "Giờ" and "Nhắc" of a note that has a day (board GC2). */
export function TimeFields({ draft, now, saved, onChange }: { draft: Draft; now: NoteNow; saved?: Note; onChange: Update }) {
  const { t } = useTranslation('notes');
  const words = useNoteText();
  // 17:32 as typed is not on the wheel: that one gets every minute.
  const [step] = useState(() => ((draft.clock ?? 0) % STEP === 0 ? STEP : 1));
  const fields = fieldsOfDraft(draft);
  const clock = fields.timeMin;
  return (
    <>
      <TimeSwitch isOn={clock !== null} text={clock === null ? t('sheet.noTime') : words.clock(clock)} onPress={() => onChange((d) => withTime(d, !d.isTimed, now))} />
      {clock !== null ? (
        <TimeWheel
          value={clock}
          step={step}
          onChange={(next) => onChange((d) => ({ ...d, clock: next }))}
          accessibilityLabel={t('sheet.pickTime')}
        />
      ) : null}
      <Text variant="headline" accessibilityRole="header" style={styles.heading}>
        {t('sheet.remind')}
      </Text>
      {/* Other answers with a time than without: a new row, back at its start. */}
      <Reminders key={clock === null ? 'day' : 'time'} fields={fields} onPick={(remind) => onChange((d) => ({ ...d, remind }))} />
      <ReminderSentence fields={fields} now={now} saved={saved} />
    </>
  );
}

function TimeSwitch({ isOn, text, onPress }: { isOn: boolean; text: string; onPress: () => void }) {
  const { t } = useTranslation('notes');
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  const flip = () => {
    haptics.selection();
    onPress();
  };
  return (
    <Pressable
      role="switch"
      aria-checked={isOn}
      accessibilityLabel={isOn ? `${t('sheet.hasTime')}, ${text}` : t('sheet.hasTime')}
      onPress={flip}
      {...onSpace(flip)}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.time, { opacity: pressed ? 0.75 : 1 }, ring.style]}>
      <Text variant="headline" style={styles.timeName}>
        {t('sheet.time')}
      </Text>
      <Text variant="subheadline" weight="600" color="tint" style={styles.clock}>
        {text}
      </Text>
      <View style={[styles.track, FADE, { backgroundColor: isOn ? colors.success : colors.fill }]}>
        <View style={[styles.knob, SLIDE, isOn ? styles.knobOn : null]} />
      </View>
    </Pressable>
  );
}

function Reminders({ fields, onPick }: { fields: NoteFields; onPick: (remind: NoteFields['remindBeforeMin']) => void }) {
  const { t } = useTranslation('notes');
  const scroller = useRef<ScrollViewInstance>(null);
  const isPlaced = useRef(false);
  const isAllDay = fields.timeMin === null;
  const label = (remind: NoteFields['remindBeforeMin']) => {
    if (remind === null) return t('sheet.noReminder');
    if (isAllDay) return t(remind === 0 ? 'sheet.allDay.0' : 'sheet.allDay.1440');
    return t(`sheet.timed.${remind}`);
  };
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      role="radiogroup"
      aria-label={t('sheet.remind')}
      style={styles.reminders}
      contentContainerStyle={styles.remindersIn}>
      {reminderOptions(fields).map((remind) => {
        const isOn = remind === fields.remindBeforeMin;
        return (
          <RadioChip
            key={String(remind)}
            label={label(remind)}
            isOn={isOn}
            onPress={() => onPick(remind)}
            // Opened with an answer further right: show it once, then leave the row to the finger.
            onLayout={(e) => {
              if (!isOn || isPlaced.current) return;
              isPlaced.current = true;
              const { x, width } = e.nativeEvent.layout;
              if (x + width > SHOWN) scroller.current?.scrollTo({ x: x - spacing.gutter, animated: false });
            }}
          />
        );
      })}
    </ScrollView>
  );
}

function ReminderSentence({ fields, now, saved }: { fields: NoteFields; now: NoteNow; saved?: Note }) {
  const { t } = useTranslation('notes');
  const words = useNoteText();
  const info = reminderInfo(fields, now, saved);
  const at = (minute: number, date: time.LocalDate) => ({ time: words.clock(minute), day: words.day(date, now.today) });
  return (
    <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite" style={styles.sentence}>
      {'date' in info ? t(`sheet.say.${info.key}`, at(info.minute, info.date)) : t(`sheet.say.${info.key}`)}
    </Text>
  );
}

/** Of the row of reminders, this much is always in view (320-pt phone). */
const SHOWN = 288;
const TRACK = 51;
const KNOB = 27;
const FADE = { transitionProperty: 'background-color', transitionDuration: '180ms' } as unknown as ViewStyle;
const SLIDE = { transitionProperty: 'transform', transitionDuration: '180ms' } as unknown as ViewStyle;

const styles = StyleSheet.create({
  time: { flexDirection: 'row', alignItems: 'center', minHeight: 52, marginTop: 10, paddingHorizontal: spacing.xs, borderRadius: radii.field },
  timeName: { flex: 1 },
  clock: { marginRight: spacing.md, fontVariant: ['tabular-nums'] },
  track: { width: TRACK, height: KNOB + 4, borderRadius: radii.pill, padding: 2 },
  // White in both themes, as on iOS.
  knob: { width: KNOB, height: KNOB, borderRadius: radii.pill, backgroundColor: '#FFFFFF', boxShadow: '0 2px 6px rgba(0,0,0,0.2)' },
  knobOn: { transform: [{ translateX: TRACK - KNOB - 4 }] },
  heading: { marginTop: 14, marginBottom: spacing.sm, marginHorizontal: spacing.xs },
  reminders: { marginHorizontal: -spacing.gutter, flexGrow: 0, minHeight: MIN_TOUCH },
  remindersIn: { gap: spacing.sm, paddingHorizontal: spacing.gutter },
  sentence: { marginTop: 10, marginHorizontal: spacing.xs },
});
