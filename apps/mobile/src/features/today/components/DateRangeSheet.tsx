import { time } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import { useIntakeByDay } from '@/features/nutrition/api';
import { BottomSheet, Button, Chip, GlassButton, GroupedList, ListRow, MIN_TOUCH, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import {
  QUICK_FILTERS,
  canShiftMonth,
  isOutOfRange,
  isSingleDay,
  matchQuickFilter,
  monthGrid,
  quickRange,
  rangeAfterTap,
  shiftMonth,
  type DateRange,
  type QuickFilter,
} from '../dates';

type LocalDate = time.LocalDate;

const CELL_HEIGHT = 46;
const DAY_SIZE = MIN_TOUCH;
const DOT = 4;
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/**
 * "Xem dữ liệu" date picker (PRG-05 FR-9, FR-10, AC-6, BR-7): quick filters, a month calendar with
 * logged / unlogged dots, one day or a range (tap a day, then a later day). One day ⇒ `onPickDay`
 * (Today on that day), a range ⇒ `onPickRange` (Stats for that range). The last row opens the calendar
 * of sessions and notes (NOT-03). Mount it while open; it slides out and then calls `onClose`.
 */
export function DateRangeSheet({
  visible,
  onClose,
  today,
  minDay,
  initial,
  onPickDay,
  onPickRange,
}: {
  visible: boolean;
  onClose: () => void;
  today: LocalDate;
  minDay: LocalDate | null;
  initial: DateRange;
  onPickDay: (day: LocalDate) => void;
  onPickRange: (range: DateRange) => void;
}) {
  const { t } = useTranslation('today');
  const { colors } = useTheme();
  const f = useFormat();
  const [filter, setFilter] = useState<QuickFilter>(() => matchQuickFilter(initial, today, minDay));
  const [range, setRange] = useState<DateRange>(initial);
  const [month, setMonth] = useState<LocalDate>(() => time.monthRange(initial.to).start);

  const { start, end } = time.monthRange(month);
  const intake = useIntakeByDay(start, end);
  const logged = intake.data;
  const cells = monthGrid(month);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const single = isSingleDay(range);

  const pickFilter = (kind: QuickFilter) => {
    haptics.selection();
    setFilter(kind);
    if (kind === 'custom') return;
    const next = quickRange(kind, today, minDay);
    setRange(next);
    setMonth(time.monthRange(next.to).start);
  };

  const tap = (day: LocalDate) => {
    haptics.selection();
    const next = rangeAfterTap(range, filter, day);
    setFilter('custom');
    setRange(next);
  };

  const cta = single
    ? range.from === today
      ? t('picker.ctaToday')
      : t('picker.ctaDay', { date: f.dayMonth(range.from) })
    : t('picker.ctaRange', { from: f.dayMonth(range.from), to: f.dayMonth(range.to) });

  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const monthName = new Intl.DateTimeFormat(f.locale, { month: 'long' }).format(dateFromLocal(month));

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('picker.title')}
      maxHeight={0.92}
      headerRight={<GlassButton symbol="xmark" accessibilityLabel={t('picker.close')} onPress={onClose} />}>
      <View style={styles.content}>
        <View style={styles.chips} accessibilityLabel={t('picker.filtersA11y')}>
          {QUICK_FILTERS.map((kind) => (
            <Chip key={kind} label={t(`picker.filters.${kind}`)} selected={filter === kind} onPress={() => pickFilter(kind)} />
          ))}
        </View>

        <View style={styles.monthRow}>
          <MonthArrow dir={-1} enabled={canShiftMonth(month, -1, today, minDay)} label={t('picker.prevMonth')} onPress={() => setMonth(shiftMonth(month, -1))} />
          <Text variant="headline" accessibilityRole="header">
            {t('picker.month', { month: monthNumber, year, monthName })}
          </Text>
          <MonthArrow dir={1} enabled={canShiftMonth(month, 1, today, minDay)} label={t('picker.nextMonth')} onPress={() => setMonth(shiftMonth(month, 1))} />
        </View>

        <View>
          <View style={styles.week}>
            {WEEKDAYS.map((w) => (
              <Text key={w} variant="caption" color="tertiary" align="center" style={styles.weekday}>
                {t(`weekdayShort.${w}`)}
              </Text>
            ))}
          </View>
          {weeks.map((week, wi) => (
            <View key={wi} style={styles.week}>
              {week.map((day, di) => {
                if (!day) return <View key={`e${di}`} style={styles.cell} />;
                const out = isOutOfRange(day, today, minDay);
                const future = time.compareDates(day, today) > 0;
                const edge = day === range.from || day === range.to;
                const inRange = !single && time.compareDates(day, range.from) >= 0 && time.compareDates(day, range.to) <= 0;
                const isLogged = !!logged && logged[day] !== undefined;
                const band = inRange
                  ? {
                      backgroundColor: colors.tintSoft,
                      borderTopLeftRadius: day === range.from || di === 0 ? CELL_HEIGHT / 2 : 0,
                      borderBottomLeftRadius: day === range.from || di === 0 ? CELL_HEIGHT / 2 : 0,
                      borderTopRightRadius: day === range.to || di === 6 ? CELL_HEIGHT / 2 : 0,
                      borderBottomRightRadius: day === range.to || di === 6 ? CELL_HEIGHT / 2 : 0,
                    }
                  : null;
                const state = future
                  ? t('strip.future')
                  : out
                    ? t('strip.beforeStart')
                    : !logged
                      ? ''
                      : isLogged
                        ? t('strip.logged')
                        : t('strip.unlogged');
                const extra = edge ? t('picker.selected') : inRange ? t('picker.inRange') : '';
                const dot = out || !logged ? 'transparent' : edge ? colors.onTint : isLogged ? colors.tint : colors.separatorStrong;
                return (
                  <View key={day} style={[styles.cell, band]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={[f.longDate(day), state, extra].filter(Boolean).join(', ')}
                      accessibilityState={{ selected: edge, disabled: out }}
                      disabled={out}
                      onPress={() => tap(day)}
                      style={({ pressed }) => [
                        styles.day,
                        edge ? { backgroundColor: colors.tint } : null,
                        day === today && !edge ? { borderWidth: 1.5, borderColor: colors.tint } : null,
                        { opacity: out ? 0.35 : pressed ? 0.6 : 1 },
                      ]}>
                      <Text
                        variant="subheadline"
                        weight={edge || day === today ? '700' : '500'}
                        color={edge ? 'onTint' : 'label'}>
                        {String(Number(day.slice(8, 10)))}
                      </Text>
                      <View style={[styles.dot, { backgroundColor: dot }]} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ))}
        </View>

        <View style={styles.legend}>
          <LegendDot color={colors.tint} label={t('picker.legendLogged')} />
          <LegendDot color={colors.separatorStrong} label={t('picker.legendUnlogged')} />
          <View style={styles.legendItem}>
            <View style={[styles.todayRing, { borderColor: colors.tint }]} />
            <Text variant="caption" color="secondary">
              {t('picker.legendToday')}
            </Text>
          </View>
        </View>
        <Text variant="caption" color="tertiary">
          {t('picker.hint')}
        </Text>

        <Button
          title={cta}
          size="large"
          onPress={() => {
            haptics.light();
            if (single) onPickDay(range.from);
            else onPickRange(range);
          }}
        />
        <GroupedList plain>
          <ListRow
            icon="calendar"
            title={t('picker.openCalendar')}
            onPress={() => {
              onClose();
              router.push('/calendar' as Href);
            }}
          />
        </GroupedList>
      </View>
    </BottomSheet>
  );
}

function MonthArrow({ dir, enabled, label, onPress }: { dir: -1 | 1; enabled: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [styles.arrow, { opacity: !enabled ? 0.3 : pressed ? 0.5 : 1 }]}>
      <SymbolIcon name={dir === -1 ? 'chevron.left' : 'chevron.right'} size={18} color="label" weight="semibold" />
    </Pressable>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text variant="caption" color="secondary">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', marginBottom: 4 },
  weekday: { flex: 1, paddingBottom: 4 },
  cell: { flex: 1, height: CELL_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  day: {
    width: DAY_SIZE,
    height: DAY_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 6, height: 6, borderRadius: 3 },
  todayRing: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5 },
});
