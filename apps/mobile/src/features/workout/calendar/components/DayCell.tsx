import { StyleSheet, View } from 'react-native';

import { PressScale, Text, radii, useTheme } from '@/ui';

import type { DayVisual } from '../useDayLabels';

/** Coloured day-type pill ("Trên", "Bóng", "Lỡ"); dashed border = deload week. */
export function DayPill({ v, width = 38 }: { v: DayVisual; width?: number }) {
  return (
    <View
      style={[
        styles.pill,
        {
          width,
          backgroundColor: v.bg,
          borderColor: v.border ?? 'transparent',
          borderStyle: v.dashed ? 'dashed' : 'solid',
        },
      ]}>
      <Text variant="caption" numberOfLines={1} style={[styles.pillText, { color: v.fg }]}>
        {v.tag}
      </Text>
    </View>
  );
}

export interface DayCellProps {
  /** Weekday above the number (week strip); omitted in the month grid. */
  weekday?: string;
  dayNumber: string;
  visual: DayVisual;
  selected: boolean;
  isToday: boolean;
  /** Orange "đã đổi" dot. */
  marked: boolean;
  /** Days outside the shown month. */
  dimmed?: boolean;
  height: number;
  accessibilityLabel: string;
  /** Without it the cell is not interactive (preview strip on screen 70). */
  onPress?: () => void;
  /** Border colour override (preview: changed days in orange). */
  ring?: string | null;
}

/** One tappable day of the week strip (68) or the month grid (71). */
export function DayCell(p: DayCellProps) {
  const { colors } = useTheme();
  const numberColor = p.isToday && p.weekday ? colors.tintText : p.isToday ? colors.onTint : colors.label;
  const style = [
    styles.cell,
    {
      height: p.height,
      opacity: p.dimmed ? 0.38 : 1,
      backgroundColor: p.selected ? colors.surfaceNested : p.weekday ? colors.surface : 'transparent',
      borderColor: p.ring ?? (p.selected ? colors.secondaryLabel : 'transparent'),
    },
  ];
  const content = (
    <>
      {p.weekday ? (
        <Text variant="caption" color="secondary">
          {p.weekday}
        </Text>
      ) : null}
      <View style={[styles.num, !p.weekday && p.isToday ? { backgroundColor: colors.tint } : null]}>
        <Text
          variant={p.weekday ? 'headline' : 'subheadline'}
          weight={p.isToday ? '700' : undefined}
          style={{ color: numberColor, fontVariant: ['tabular-nums'] }}>
          {p.dayNumber}
        </Text>
      </View>
      <DayPill v={p.visual} width={p.weekday ? 38 : 34} />
      {p.visual.sportDot ? <View style={[styles.sportDot, { backgroundColor: p.visual.sportDot }]} /> : null}
      {p.marked ? <View style={[styles.marked, { backgroundColor: colors.warning }]} /> : null}
    </>
  );
  if (!p.onPress) {
    return (
      <View style={style} accessible accessibilityLabel={p.accessibilityLabel}>
        {content}
      </View>
    );
  }
  return (
    <PressScale
      onPress={p.onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: p.selected }}
      accessibilityLabel={p.accessibilityLabel}
      style={style}>
      {content}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  cell: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderRadius: radii.inner,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  num: { minWidth: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  pill: { height: 18, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center', maxWidth: '92%' },
  pillText: { fontSize: 10, lineHeight: 12, fontWeight: '600' },
  marked: { position: 'absolute', top: 5, right: 5, width: 7, height: 7, borderRadius: 4 },
  sportDot: { position: 'absolute', top: 5, left: 5, width: 7, height: 7, borderRadius: 4 },
});
