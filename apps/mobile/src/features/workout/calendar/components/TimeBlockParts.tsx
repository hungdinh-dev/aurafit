/**
 * Lịch giờ (WRK-37): colours, names and legend of the time blocks, and the month view. Green =
 * trained, purple = not trained yet, red = missed; a dashed edge = the time is the user's usual one,
 * not one they set. The state is also said in words (legend, VoiceOver), never by colour alone.
 */
import { time } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { PressScale, Text, radii, spacing, useTheme } from '@/ui';

import type { BlockState, TimeBlock } from '../timeBlocks';
import type { DayLabels } from '../useDayLabels';

export interface BlockColor {
  bg: string;
  fg: string;
  /** Edge of a block at an estimated time, and the legend swatch. */
  edge: string;
}

export function useBlockColors(): Record<BlockState, BlockColor> {
  const { colors } = useTheme();
  const planned = colors.data.protein;
  return {
    done: { bg: colors.success, fg: colors.background, edge: colors.success },
    planned: { bg: `${planned}29`, fg: planned, edge: planned },
    missed: { bg: colors.destructiveSoft, fg: colors.destructive, edge: colors.destructive },
  };
}

/** "Push", "Legs", or the cardio activity ("Đi bộ"). */
export function useBlockName(labels: DayLabels): (b: Pick<TimeBlock, 'tag' | 'activity'>) => string {
  const { t: th } = useTranslation('health');
  return (b) => (b.tag ? labels.t(`calendar.tag.${b.tag}`) : th(`activity.${b.activity ?? 'other'}` as 'activity.other'));
}

/** "18:00", or "~18:00" when it is the usual time. */
export const blockTime = (b: Pick<TimeBlock, 'startMin' | 'estimated'>) => `${b.estimated ? '~' : ''}${time.formatTimeOfDay(b.startMin)}`;

export function TimeLegend({ labels, estimated }: { labels: DayLabels; estimated: boolean }) {
  const { t } = labels;
  const tones = useBlockColors();
  const items: { key: string; label: string; swatch: object }[] = [
    { key: 'done', label: t('scheduleTime.state.done'), swatch: { backgroundColor: tones.done.bg } },
    { key: 'planned', label: t('scheduleTime.state.planned'), swatch: { backgroundColor: tones.planned.edge } },
    { key: 'missed', label: t('scheduleTime.state.missed'), swatch: { backgroundColor: tones.missed.edge } },
  ];
  if (estimated) {
    items.push({
      key: 'estimated',
      label: t('scheduleTime.state.estimated'),
      swatch: { borderWidth: 1, borderStyle: 'dashed', borderColor: tones.planned.edge },
    });
  }
  return (
    <View style={styles.legend} accessibilityLabel={t('calendar.legend.title')}>
      {items.map((i) => (
        <View key={i.key} style={styles.legendItem}>
          <View style={[styles.swatch, i.swatch]} />
          <Text variant="caption" color="secondary">
            {i.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const MAX_CHIPS = 2;

/** Month: every day with what was trained or is planned and at what time; a day opens its week. */
export function TimeMonth({
  dates,
  month,
  today,
  blocks,
  labels,
  onOpenDate,
}: {
  dates: readonly string[];
  /** Any date of the month shown; days of other months are dimmed. */
  month: string;
  today: string;
  blocks: readonly TimeBlock[];
  labels: DayLabels;
  onOpenDate: (date: string) => void;
}) {
  const { t } = labels;
  const { colors } = useTheme();
  const tones = useBlockColors();
  const nameOf = useBlockName(labels);
  const weeks: string[][] = [];
  for (let i = 0; i < dates.length; i += 7) weeks.push(dates.slice(i, i + 7));
  return (
    <View style={[styles.month, { backgroundColor: colors.surface }]}>
      <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {weeks[0]!.map((d) => (
          <Text key={d} variant="caption" color="secondary" align="center" style={styles.flex}>
            {t(`weekdayShort.${time.isoWeekday(d)}` as 'weekdayShort.1')}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={[styles.row, styles.week, { borderTopColor: colors.separator }]}>
          {week.map((date) => {
            const own = blocks.filter((b) => b.date === date);
            const isToday = date === today;
            const said = own.map((b) => `${nameOf(b)} ${time.formatTimeOfDay(b.startMin)}, ${t(`scheduleTime.state.${b.state}`)}`);
            return (
              <PressScale
                key={date}
                accessibilityRole="button"
                accessibilityLabel={[labels.dayLabel(date), ...(said.length > 0 ? said : [t('calendar.tag.rest')])].join(', ')}
                accessibilityHint={t('scheduleTime.monthHint')}
                onPress={() => onOpenDate(date)}
                style={[styles.cell, { opacity: date.slice(0, 7) === month.slice(0, 7) ? 1 : 0.4 }]}>
                <View style={[styles.num, isToday ? { backgroundColor: colors.label } : null]}>
                  <Text variant="footnote" weight={isToday ? '700' : '400'} color={isToday ? colors.background : 'label'} style={styles.tabular}>
                    {String(Number(date.slice(8)))}
                  </Text>
                </View>
                {own.slice(0, MAX_CHIPS).map((b) => {
                  const tone = tones[b.state];
                  return (
                    <View
                      key={b.key}
                      style={[
                        styles.chip,
                        { backgroundColor: tone.bg, borderColor: b.estimated ? tone.edge : 'transparent' },
                      ]}>
                      <Text numberOfLines={1} style={[styles.chipText, { color: tone.fg }]}>
                        {nameOf(b)}
                      </Text>
                      <Text numberOfLines={1} style={[styles.chipTime, { color: tone.fg }]}>
                        {blockTime(b)}
                      </Text>
                    </View>
                  );
                })}
                {own.length > MAX_CHIPS ? (
                  <Text variant="caption" color="secondary">
                    +{own.length - MAX_CHIPS}
                  </Text>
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
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.xs + 2, columnGap: spacing.md, paddingHorizontal: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 16, height: 10, borderRadius: radii.pill },
  month: { borderRadius: radii.group, overflow: 'hidden', paddingHorizontal: 4, paddingTop: spacing.sm, gap: 4 },
  week: { borderTopWidth: StyleSheet.hairlineWidth, minHeight: 76 },
  cell: { flex: 1, minWidth: 0, alignItems: 'stretch', gap: 2, paddingVertical: 4, paddingHorizontal: 1 },
  num: { alignSelf: 'center', minWidth: 24, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  tabular: { fontVariant: ['tabular-nums'] },
  chip: { borderRadius: 6, borderWidth: 1, borderStyle: 'dashed', paddingHorizontal: 1, paddingVertical: 1, alignItems: 'center', overflow: 'hidden' },
  chipText: { fontSize: 11, lineHeight: 14, fontWeight: '700' },
  chipTime: { fontSize: 10, lineHeight: 12, fontVariant: ['tabular-nums'] },
});
