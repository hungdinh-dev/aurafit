/**
 * The hours of 1, 3 or 7 days (WRK-34 "Lịch giờ", taken out of Lịch tập for NOT-03; board LC1): day heads,
 * what has no time above the hours, and the hours with training and notes. Today has a red line at the
 * current time. Which blocks: `../model.ts`; where they sit: `../grid.ts`; what fits in them: `../looks.ts`.
 */
import { time } from '@aurafit/core';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';

import type { NoteNow } from '@/features/notes/now';
import { deviceTimeZone } from '@/lib/locale';
import { Text, radii, spacing, useTheme } from '@/ui';

import { blockFrame, gmtLabel, gridHours, openAtMinute } from '../grid';
import { BLOCK_GAP } from '../looks';
import { isNoteBlock, type CalendarBlock, type DayView, type TopChip } from '../model';
import type { CalendarLabels } from '../useCalendarLabels';
import { FreeHours } from './FreeHours';
import { NoteOnGrid, SessionBlock } from './GridBlock';
import { CHIPS_BOTTOM_PX, TopChips } from './TopChips';

const HOUR_PX = 56;
/** Eight hours are visible at a time. */
const GRID_VIEW_PX = 8 * HOUR_PX;
/** Column of the hour names. */
const GUTTER = 40;
const PAD_RIGHT = 6;
/** The page column of the web app. */
const MAX_PAGE_PX = 480;

export function HourGrid({
  days,
  now: { today, nowMin },
  labels,
  onBlock,
  onChip,
  onAdd,
}: {
  days: readonly DayView[];
  now: NoteNow;
  labels: CalendarLabels;
  onBlock: (block: CalendarBlock) => void;
  onChip: (chip: TopChip, date: string) => void;
  /** A free hour was tapped; without it the hours are not buttons. */
  onAdd?: (date: string, hour: number) => void;
}) {
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  // A good guess for the first paint; the layout corrects it.
  const [width, setWidth] = useState(() => Math.min(windowWidth, MAX_PAGE_PX) - 2 * spacing.gutter);
  const column = (width - GUTTER - PAD_RIGHT) / days.length;
  const gap = days.length === 7 ? 1 : 2;

  const dates = days.map((d) => d.date);
  const blocks = days.flatMap((d) => d.blocks);
  const { from, to } = gridHours(blocks);
  const gridPx = (to - from) * HOUR_PX;
  const yOf = (minute: number) => ((minute - from * 60) / 60) * HOUR_PX;

  // Scrolls when other days are shown, not on every minute.
  const scroller = useRef<ScrollViewInstance>(null);
  const openY = useRef(0);
  const viewKey = `${dates[0]}|${dates.length}`;
  useEffect(() => {
    openY.current = Math.max(0, yOf(openAtMinute(blocks, { today, nowMin, isVisible: dates.includes(today) })));
  });
  useEffect(() => {
    scroller.current?.scrollTo({ y: openY.current, animated: false });
  }, [viewKey]);

  return (
    <View style={[styles.board, { backgroundColor: colors.surface }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.row}>
        <View style={styles.gmt}>
          <Text variant="caption" color="tertiary" numberOfLines={1} maxFontSizeMultiplier={1} style={styles.gmtText}>
            {gmtLabel(time.timeZoneOffsetMinutes(new Date(), deviceTimeZone()))}
          </Text>
        </View>
        {dates.map((date) => {
          const isToday = date === today;
          return (
            <View key={date} style={styles.dayHead}>
              <Text variant="caption" color={isToday ? 'label' : 'secondary'} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {labels.weekday(time.isoWeekday(date))}
              </Text>
              <View style={[styles.dayNumber, isToday ? { backgroundColor: colors.label } : null]}>
                <Text variant="headline" weight="700" color={isToday ? colors.background : 'label'} maxFontSizeMultiplier={1.2} style={styles.digits}>
                  {String(Number(date.slice(8)))}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      <View style={[styles.row, styles.chips]}>
        <View style={styles.gutter} />
        {days.map((day) => (
          <View key={day.date} style={[styles.chipCell, { paddingHorizontal: gap }]}>
            <TopChips day={day} width={column - 2 * gap} labels={labels} onPress={onChip} />
          </View>
        ))}
      </View>

      <ScrollView
        ref={scroller}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        style={[styles.hours, { height: Math.min(gridPx, GRID_VIEW_PX), borderTopColor: colors.separator }]}>
        <View style={{ height: gridPx }}>
          {Array.from({ length: to - from }, (_, i) => from + i).map((hour) => (
            <View key={hour} aria-hidden style={[styles.hourLine, { top: yOf(hour * 60), borderTopColor: colors.separator }]}>
              <Text variant="caption" color="tertiary" maxFontSizeMultiplier={1} style={styles.hourText}>
                {time.formatTimeOfDay(hour * 60)}
              </Text>
            </View>
          ))}
          <View style={[styles.columns, styles.front]}>
            {days.map((day) => (
              <View key={day.date} style={[styles.dayColumn, { borderLeftColor: colors.separator }]}>
                {day.blocks.map((b) => {
                  const frame = blockFrame(b, from, HOUR_PX);
                  const box = { width: column / b.lanes - 2 * gap, height: frame.height - BLOCK_GAP };
                  const slot = { top: frame.top, height: box.height, left: `${(100 / b.lanes) * b.lane}%`, width: `${100 / b.lanes}%` } as const;
                  const common = { box, labels, onPress: () => onBlock(b) };
                  return (
                    <View key={b.key} style={[styles.slot, slot, { paddingHorizontal: gap }]}>
                      {isNoteBlock(b) ? <NoteOnGrid block={b} {...common} /> : <SessionBlock block={b} {...common} />}
                    </View>
                  );
                })}
                {day.date === today && nowMin >= from * 60 && nowMin <= to * 60 ? (
                  <View aria-hidden style={[styles.nowLine, { top: yOf(nowMin), backgroundColor: colors.destructive }]}>
                    <View style={[styles.nowDot, { backgroundColor: colors.destructive }]} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
          {onAdd ? (
            <View style={styles.columns}>
              <FreeHours dates={dates} from={from} to={to} hourPx={HOUR_PX} labels={labels} onAdd={onAdd} />
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  board: { borderRadius: radii.group, overflow: 'hidden', paddingTop: 10 },
  row: { flexDirection: 'row', paddingRight: PAD_RIGHT },
  gutter: { width: GUTTER },
  gmt: { width: GUTTER, justifyContent: 'flex-end', paddingLeft: 6, paddingBottom: spacing.sm },
  gmtText: { fontSize: 10, lineHeight: 12, letterSpacing: -0.2 },
  dayHead: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingBottom: 6 },
  dayNumber: { minWidth: 34, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  digits: { fontVariant: ['tabular-nums'] },
  chips: { minHeight: 32, paddingBottom: CHIPS_BOTTOM_PX },
  chipCell: { flex: 1, minWidth: 0, gap: 3 },
  hours: { borderTopWidth: StyleSheet.hairlineWidth },
  hourLine: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: StyleSheet.hairlineWidth, pointerEvents: 'none' },
  hourText: { position: 'absolute', left: 6, top: 2, fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] },
  columns: { position: 'absolute', top: 0, bottom: 0, left: GUTTER, right: PAD_RIGHT, flexDirection: 'row' },
  // Blocks lie over the free hours, which come after them for a screen reader.
  front: { zIndex: 1, pointerEvents: 'box-none' },
  dayColumn: { flex: 1, minWidth: 0, borderLeftWidth: StyleSheet.hairlineWidth, pointerEvents: 'box-none' },
  slot: { position: 'absolute', pointerEvents: 'box-none' },
  nowLine: { position: 'absolute', left: -4, right: 0, height: 2, pointerEvents: 'none' },
  nowDot: { position: 'absolute', left: 0, top: -3, width: 8, height: 8, borderRadius: 4 },
});
