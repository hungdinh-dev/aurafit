/**
 * A month (WRK-37, taken out of Lịch tập for NOT-03; board LC1): what each day has, by name and colour.
 * A day opens its week, where the times are.
 */
import { time } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import type { Note } from '@/features/notes/rows';
import { PressScale, Text, radii, useTheme } from '@/ui';

import { isNoteBlock, wholeDayNotes, type DayView } from '../model';
import { useCalendarTones, type Tone } from '../tones';
import type { CalendarLabels } from '../useCalendarLabels';
import { FixedText } from './FixedText';

const CELL_PX = 84;
/** Two names fit under the day's number; the rest is counted. */
const MAX_NAMES = 2;
const NAME = { fontSize: 10, lineHeight: 15, letterSpacing: -0.1 } as const;

interface Item {
  key: string;
  text: string;
  tone: Tone;
  isStruck?: boolean;
  /** Said by a screen reader. */
  a11y: string;
}

/** What a day has: training without a time, then by time, then notes without one, then the meeting. */
function useDayItems(labels: CalendarLabels) {
  const { t, f, tagName, blockName } = labels;
  const tones = useCalendarTones();
  const noteItem = (note: Note, at?: number): Item => ({
    key: note.id,
    text: note.title,
    tone: note.doneAt ? tones.noteDone : tones.note,
    isStruck: note.doneAt !== null,
    a11y: [t('a11y.note', { title: note.title }), ...(at === undefined ? [] : [f.timeOfDay(at)]), ...(note.doneAt ? [t('a11y.done')] : [])].join(' '),
  });
  return (day: DayView): Item[] => [
    ...day.chips.flatMap((c) =>
      c.kind === 'session' ? [{ key: 'session', text: tagName(c.tag), tone: tones[c.state], a11y: `${tagName(c.tag)} ${t(`state.${c.state}`)}` }] : []
    ),
    ...day.blocks.map((b) =>
      isNoteBlock(b)
        ? noteItem(b.note, b.startMin)
        : { key: b.key, text: blockName(b), tone: tones[b.state], a11y: `${blockName(b)} ${f.timeOfDay(b.startMin)} ${t(`state.${b.state}`)}` }
    ),
    ...wholeDayNotes(day).map((n) => noteItem(n)),
    ...day.chips.flatMap((c) => (c.kind === 'meeting' ? [{ key: 'meeting', text: t('chip.meetingShort'), tone: tones.meeting, a11y: t('a11y.meeting') }] : [])),
  ];
}

export function MonthGrid({
  days,
  month,
  today,
  labels,
  onDay,
}: {
  /** Whole weeks. */
  days: readonly DayView[];
  /** Any date of the month shown; days of the months around it are dimmed. */
  month: string;
  today: string;
  labels: CalendarLabels;
  onDay: (date: string) => void;
}) {
  const { colors } = useTheme();
  const { t, dayLabel, restName, weekday } = labels;
  const itemsOf = useDayItems(labels);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  return (
    <View style={[styles.board, { backgroundColor: colors.surface }]}>
      <View style={styles.row} aria-hidden>
        {weeks[0]?.map(({ date }) => (
          <Text key={date} variant="caption" color="secondary" align="center" numberOfLines={1} style={styles.head}>
            {weekday(time.isoWeekday(date))}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]!.date} style={[styles.row, styles.week, { borderTopColor: colors.separator }]}>
          {week.map((day) => {
            const { date } = day;
            const items = itemsOf(day);
            const isToday = date === today;
            const isRest = day.chips.some((c) => c.kind === 'rest');
            return (
              <PressScale
                key={date}
                accessibilityRole="button"
                accessibilityLabel={[dayLabel(date), ...(isRest ? [restName] : []), ...items.map((i) => i.a11y)].join(', ')}
                accessibilityHint={t('hint.month')}
                onPress={() => onDay(date)}
                style={[styles.cell, date.slice(0, 7) === month.slice(0, 7) ? null : styles.outside]}>
                <View style={[styles.number, isToday ? { backgroundColor: colors.label } : null]}>
                  <Text variant="footnote" weight="600" color={isToday ? colors.background : 'label'} maxFontSizeMultiplier={1.2} style={styles.digits}>
                    {String(Number(date.slice(8)))}
                  </Text>
                </View>
                {items.slice(0, MAX_NAMES).map((item) => (
                  <View key={item.key} style={[styles.name, { backgroundColor: item.tone.bg }]}>
                    <FixedText look={NAME} isClipped weight="600" color={item.tone.fg} style={item.isStruck ? styles.struck : null}>
                      {item.text}
                    </FixedText>
                  </View>
                ))}
                {items.length > MAX_NAMES ? (
                  <FixedText look={NAME} color="secondary" align="center">
                    +{items.length - MAX_NAMES}
                  </FixedText>
                ) : null}
              </PressScale>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { borderRadius: radii.group, overflow: 'hidden', paddingTop: 8, paddingHorizontal: 6, paddingBottom: 6 },
  row: { flexDirection: 'row' },
  head: { flex: 1, minWidth: 0, minHeight: 24 },
  week: { borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1, minWidth: 0, minHeight: CELL_PX, gap: 2, paddingVertical: 4, paddingHorizontal: 1 },
  outside: { opacity: 0.4 },
  number: { alignSelf: 'center', minWidth: 26, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  digits: { fontVariant: ['tabular-nums'] },
  name: { height: 17, borderRadius: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, overflow: 'hidden' },
  struck: { textDecorationLine: 'line-through' },
});
