import type { time } from '@aurafit/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { PressScale, SymbolIcon, Text, haptics, radii, useTheme } from '@/ui';

import { canShiftWeek, weekStrip, type StripDay } from '../dates';

type LocalDate = time.LocalDate;

/** Horizontal travel that turns a drag into a week change. */
const SWIPE_PX = 40;
const CELL_HEIGHT = 64;
const NUMBER_SIZE = 36;
const DOT = 5;
/** The arrows are 28 pt wide (design); hit slop brings them to 44. */
const ARROW_WIDTH = 28;
const ARROW_SLOP = { left: 8, right: 8, top: 0, bottom: 0 };

/**
 * 7-day strip under the Today title (PRG-05 FR-1, FR-2, AC-7): weekday + date, the selected day in a
 * mint circle, today in mint, a dot under each past day (mint = meals logged, grey = not logged),
 * future days dimmed and not pressable. Arrows and a horizontal swipe change the week, never past
 * the current one. `logged` is `undefined` while the week's data loads (no dots yet).
 */
export function DayStrip({
  selected,
  today,
  minDay,
  logged,
  onSelect,
  onShiftWeek,
}: {
  selected: LocalDate;
  today: LocalDate;
  minDay: LocalDate | null;
  logged: ReadonlySet<LocalDate> | undefined;
  onSelect: (day: LocalDate) => void;
  onShiftWeek: (dir: -1 | 1) => void;
}) {
  const { t } = useTranslation('today');
  const { colors } = useTheme();
  const f = useFormat();
  const days = weekStrip(selected, today, minDay);
  const canPrev = canShiftWeek(selected, -1, today, minDay);
  const canNext = canShiftWeek(selected, 1, today, minDay);

  // The responder is created once; it reads the latest arrows through a ref.
  const latest = useRef({ canPrev, canNext, onShiftWeek });
  useEffect(() => {
    latest.current = { canPrev, canNext, onShiftWeek };
  });
  const [release] = useState(() => (dx: number) => {
    const { canPrev: prev, canNext: next, onShiftWeek: shift } = latest.current;
    if (dx > SWIPE_PX && prev) {
      haptics.selection();
      shift(-1);
    } else if (dx < -SWIPE_PX && next) {
      haptics.selection();
      shift(1);
    }
  });
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
      onPanResponderRelease: (_, g) => release(g.dx),
    }),
  );

  const stateOf = (d: StripDay) =>
    d.isFuture ? t('strip.future') : d.isBeforeStart ? t('strip.beforeStart') : logged?.has(d.date) ? t('strip.logged') : t('strip.unlogged');

  return (
    <View style={styles.row} accessibilityLabel={t('strip.a11y')} {...pan.panHandlers}>
      <Arrow dir={-1} enabled={canPrev} label={t('strip.prevWeek')} onPress={() => onShiftWeek(-1)} />
      {days.map((d) => {
        const disabled = d.isFuture || d.isBeforeStart;
        const dim = disabled ? colors.tertiaryLabel : undefined;
        const dot = disabled || !logged ? 'transparent' : logged.has(d.date) ? colors.tint : colors.fillSelected;
        return (
          <PressScale
            key={d.date}
            accessibilityRole="button"
            accessibilityLabel={t('strip.dayA11y', { date: f.longDate(d.date), state: stateOf(d) })}
            accessibilityState={{ selected: d.isSelected, disabled }}
            disabled={disabled}
            onPress={() => {
              if (d.isSelected) return;
              haptics.selection();
              onSelect(d.date);
            }}
            style={[styles.cell, disabled ? styles.dim : null]}>
            <Text variant="caption" color={dim ?? 'secondary'}>
              {t(`weekdayShort.${d.weekday}`)}
            </Text>
            <View style={[styles.number, d.isSelected ? { backgroundColor: colors.tint } : null]}>
              <Text
                variant="headline"
                weight={d.isSelected || d.isToday ? '700' : '500'}
                color={d.isSelected ? 'onTint' : (dim ?? (d.isToday ? 'tint' : 'label'))}>
                {String(d.dayOfMonth)}
              </Text>
            </View>
            <View style={[styles.dot, { backgroundColor: dot }]} />
          </PressScale>
        );
      })}
      <Arrow dir={1} enabled={canNext} label={t('strip.nextWeek')} onPress={() => onShiftWeek(1)} />
    </View>
  );
}

function Arrow({ dir, enabled, label, onPress }: { dir: -1 | 1; enabled: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      hitSlop={ARROW_SLOP}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [styles.arrow, { opacity: !enabled ? 0.3 : pressed ? 0.5 : 1 }]}>
      <SymbolIcon name={dir === -1 ? 'chevron.left' : 'chevron.right'} size={16} color="tertiary" weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, marginHorizontal: -8 },
  arrow: { width: ARROW_WIDTH, height: CELL_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  cell: { flex: 1, height: CELL_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 4 },
  dim: { opacity: 0.6 },
  number: {
    width: NUMBER_SIZE,
    height: NUMBER_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
});
