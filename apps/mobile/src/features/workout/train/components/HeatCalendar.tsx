/**
 * 30-day heat calendar of the Train tab v2 (WRK-25 FR-4): Monday → Sunday weeks (T2 … CN header),
 * weights / cardio / rest / missed / today, cells grow in. The whole card is one button that opens
 * the "days trained" sheet; colours always come with the legend.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { GrowIn, PressScale, Skeleton, Text, radii, spacing, staggerDelay, useTheme } from '@/ui';

import type { CalendarCell } from '../stats';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const CELL_HEIGHT = 26;
/** Cells start after the card has risen in. */
const CELL_DELAY = 200;

export function HeatCalendar({
  cells,
  loading,
  summary,
  accessibilityLabel,
  onPress,
}: {
  cells: readonly CalendarCell[];
  loading: boolean;
  /** "17/30 ngày · lịch 4 buổi/tuần". */
  summary: string;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={t('train.tile.hint')}
      onPress={onPress}
      style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.head}>
        <Text variant="headline">{t('train.calendar.title')}</Text>
        {loading ? <Skeleton width={110} height={14} /> : (
          <Text variant="footnote" color="secondary" numberOfLines={1} style={styles.summary}>
            {summary}
          </Text>
        )}
      </View>
      <HeatCalendarBody cells={cells} loading={loading} />
    </PressScale>
  );
}

/**
 * The calendar grid and its legend without the card, for the "30 ngày qua" card's Lịch view
 * (WRK-27). Hidden from screen readers: the caller's button carries one summary label.
 */
export function HeatCalendarBody({ cells, loading }: { cells: readonly CalendarCell[]; loading: boolean }) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const rows: CalendarCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));

  const look = (c: CalendarCell) => {
    const s = c.stat;
    if (c.state === 'before') return { bg: 'transparent', fg: 'transparent', border: 'transparent', width: 0, label: '' };
    if (c.state === 'future' || !s) return { bg: 'transparent', fg: colors.tertiaryLabel, border: 'transparent', width: 0, label: String(c.day) };
    const bg = s.gym ? colors.label : s.cardio ? colors.tint : colors.fill;
    const fg = s.gym ? colors.background : s.cardio ? colors.onTint : colors.secondaryLabel;
    const border = s.isToday ? colors.tint : s.missed ? colors.tertiaryLabel : 'transparent';
    return { bg, fg, border, width: s.isToday ? 2 : s.missed ? 1.5 : 0, label: String(c.day) };
  };

  const legend = [
    { key: 'gym', label: t('train.calendar.gym'), style: { backgroundColor: colors.label } },
    { key: 'cardio', label: t('train.calendar.cardio'), style: { backgroundColor: colors.tint } },
    { key: 'rest', label: t('train.calendar.rest'), style: { backgroundColor: colors.fill } },
    { key: 'missed', label: t('train.calendar.missed'), style: { backgroundColor: colors.fill, borderWidth: 1.5, borderColor: colors.tertiaryLabel } },
    { key: 'today', label: t('train.calendar.today'), style: { borderWidth: 1.5, borderColor: colors.tint } },
  ];

  return (
    <View style={styles.body}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.grid}>
        <View style={styles.row}>
          {WEEKDAYS.map((d) => (
            <Text key={d} variant="caption" color="secondary" align="center" style={styles.weekday}>
              {t(`weekdayShort.${d}`)}
            </Text>
          ))}
        </View>
        {loading
          ? [0, 1, 2, 3, 4].map((r) => (
              <View key={r} style={styles.row}>
                {WEEKDAYS.map((d) => (
                  <Skeleton key={d} height={CELL_HEIGHT} radius={8} style={styles.cell} />
                ))}
              </View>
            ))
          : rows.map((row, r) => (
              <View key={row[0]?.date ?? r} style={styles.row}>
                {row.map((c, i) => {
                  const l = look(c);
                  return (
                    <GrowIn
                      key={c.date}
                      delay={CELL_DELAY + staggerDelay(r * 7 + i, 10, 420)}
                      style={[styles.cell, { backgroundColor: l.bg, borderColor: l.border, borderWidth: l.width }]}>
                      <Text variant="caption" align="center" style={[styles.day, { color: l.fg }]}>
                        {l.label}
                      </Text>
                    </GrowIn>
                  );
                })}
              </View>
            ))}
      </View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.legend}>
        {legend.map((k) => (
          <View key={k.key} style={styles.legendItem}>
            <View style={[styles.swatch, k.style]} />
            <Text variant="caption" color="secondary">
              {k.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.group, padding: spacing.lg, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  summary: { flexShrink: 1 },
  body: { gap: spacing.md },
  grid: { gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  weekday: { flex: 1, fontSize: 11 },
  cell: { flex: 1, height: CELL_HEIGHT, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 11, lineHeight: 14 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 14, height: 8, borderRadius: 4 },
});
