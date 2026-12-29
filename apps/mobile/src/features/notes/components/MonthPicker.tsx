import { time } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import { monthGrid, shiftMonth } from '@/features/today/dates';
import { LineIcon, MIN_TOUCH, Text, haptics, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

type LocalDate = time.LocalDate;

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const CIRCLE = 38;

/** Pick one day, from today on (board GC2). A note that is late already keeps its past day. */
export function MonthPicker({ value, today, onChange }: { value: LocalDate | null; today: LocalDate; onChange: (day: LocalDate) => void }) {
  const { t } = useTranslation('today');
  const f = useFormat();
  const [month, setMonth] = useState(() => time.monthRange(value ?? today).start);
  const cells = monthGrid(month);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const isFirst = time.compareDates(month, time.monthRange(today).start) <= 0;
  return (
    <View style={styles.month}>
      <View style={styles.head}>
        <Arrow dir={-1} label={t('picker.prevMonth')} disabled={isFirst} onPress={() => setMonth(shiftMonth(month, -1))} />
        <Text variant="headline" align="center" accessibilityLiveRegion="polite" style={styles.name}>
          {t('picker.month', {
            month: Number(month.slice(5, 7)),
            year: Number(month.slice(0, 4)),
            monthName: new Intl.DateTimeFormat(f.locale, { month: 'long' }).format(dateFromLocal(month)),
          })}
        </Text>
        <Arrow dir={1} label={t('picker.nextMonth')} onPress={() => setMonth(shiftMonth(month, 1))} />
      </View>
      <View aria-hidden style={styles.week}>
        {WEEKDAYS.map((day) => (
          <View key={day} style={styles.weekday}>
            <Text variant="caption" weight="400" color="secondary">
              {t(`weekdayShort.${day}`)}
            </Text>
          </View>
        ))}
      </View>
      {weeks.map((week, i) => (
        <View key={i} style={styles.week}>
          {week.map((day, j) =>
            day === null ? (
              <View key={j} style={styles.cell} />
            ) : (
              <DayCell key={day} day={day} isOn={day === value} isPast={time.compareDates(day, today) < 0} onPress={() => onChange(day)} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

function DayCell({ day, isOn, isPast, onPress }: { day: LocalDate; isOn: boolean; isPast: boolean; onPress: () => void }) {
  const { t } = useTranslation('today');
  const { colors } = useTheme();
  const f = useFormat();
  const ring = useFocusRing(colors.tint, -2);
  const isOff = isPast && !isOn;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[f.longDate(day), isOn ? t('picker.selected') : ''].filter(Boolean).join(', ')}
      accessibilityState={{ selected: isOn, disabled: isOff }}
      disabled={isOff}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.cell, { opacity: isOff ? 0.35 : pressed ? 0.6 : 1 }, ring.style]}>
      <View style={[styles.circle, isOn ? { backgroundColor: colors.tint } : null]}>
        <Text variant="subheadline" weight={isOn ? '700' : '500'} color={isOn ? 'onTint' : 'label'} style={styles.number}>
          {String(Number(day.slice(8, 10)))}
        </Text>
      </View>
    </Pressable>
  );
}

function Arrow({ dir, label, disabled = false, onPress }: { dir: -1 | 1; label: string; disabled?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.arrow, { opacity: disabled ? 0.3 : pressed ? 0.5 : 1 }, ring.style]}>
      <LineIcon name={dir === -1 ? 'chevron.left' : 'chevron.right'} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  month: { marginTop: 10 },
  head: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1 },
  arrow: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, height: 28, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xxs },
  cell: { flex: 1, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center' },
  number: { fontVariant: ['tabular-nums'] },
});
