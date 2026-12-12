import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { localToday } from '@/features/coach/lib/clock';
import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import { DayStats, RangeStats } from '@/features/progress/components/StatsSections';
import {
  STATS_MODES,
  canShiftPeriod,
  dataRange,
  fromStatsParams,
  periodFor,
  periodForRange,
  shiftPeriod,
  type StatsMode,
  type StatsParams,
  type StatsPeriod,
} from '@/features/progress/period';
import { DateRangeSheet } from '@/features/today/components/DateRangeSheet';
import { dayTitleKind } from '@/features/today/dates';
import { rangeLabel } from '@/features/today/format';
import { useAccountStart, useSelectedDayStore } from '@/features/today/useSelectedDay';
import { PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { useCanSync } from '@/features/workout/api';
import { LineIcon, MIN_TOUCH, Screen, SegmentedControl, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

/**
 * Thống kê (PRG-06, screen 69): Ngày / Tuần / Tháng / Năm or a custom range from the date picker,
 * arrows to the previous / next period (never past today or before the account), tap the period
 * name to pick days. Params: `mode`, `from`, `to` (Today's header, the deficit card's "Chi tiết").
 */
export default function StatsScreen() {
  const { t } = useTranslation(['progress', 'today']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const canSync = useCanSync();
  const params = useLocalSearchParams<StatsParams>();
  const today = localToday();
  const minDay = useAccountStart();
  const [period, setPeriod] = useState<StatsPeriod>(() => fromStatsParams(params, today));
  const [pickerOpen, setPickerOpen] = useState(false);
  const ring = useFocusRing(colors.tint);
  const range = dataRange(period, today);

  const go = (next: StatsPeriod) => {
    haptics.selection();
    setPeriod(next);
  };

  const title = (() => {
    if (period.mode === 'day') {
      const kind = dayTitleKind(period.from, today);
      const name =
        kind === 'weekday'
          ? new Intl.DateTimeFormat(f.locale, { weekday: 'long' }).format(dateFromLocal(period.from))
          : t(`today:day.${kind}`);
      return t('stats.periodDay', { title: name, date: f.dayMonth(period.from) });
    }
    if (period.mode === 'month')
      return t('stats.periodMonth', {
        month: Number(period.from.slice(5, 7)),
        monthName: new Intl.DateTimeFormat(f.locale, { month: 'long' }).format(dateFromLocal(period.from)),
        year: Number(period.from.slice(0, 4)),
      });
    if (period.mode === 'year') return t('stats.periodYear', { year: Number(period.from.slice(0, 4)) });
    return rangeLabel(period.from, period.to, f.dayMonth);
  })();

  return (
    <>
      <Screen title={t('stats.title')}>
        <PushedHeader />
        {!canSync ? <PreviewNote text={t('signInNeeded')} /> : null}
        <SegmentedControl<StatsMode>
          accessibilityLabel={t('stats.modesA11y')}
          options={STATS_MODES.map((m) => ({ value: m, label: t(`range.${m}`) }))}
          value={period.mode}
          onChange={(mode) => {
            if (mode === 'custom' || mode === period.mode) return;
            go(periodFor(mode, range.to));
          }}
        />

        <View style={styles.periodRow}>
          <Arrow
            dir={-1}
            label={t('stats.prev')}
            enabled={canShiftPeriod(period, -1, today, minDay)}
            onPress={() => go(shiftPeriod(period, -1))}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('stats.periodA11y', { period: title })}
            onFocus={ring.onFocus}
            onBlur={ring.onBlur}
            onPress={() => {
              haptics.selection();
              setPickerOpen(true);
            }}
            style={({ pressed }) => [styles.period, { opacity: pressed ? 0.6 : 1 }, ring.style]}>
            <LineIcon name="calendar" size={18} color={colors.tint} />
            <Text variant="headline" numberOfLines={1}>
              {title}
            </Text>
          </Pressable>
          <Arrow
            dir={1}
            label={t('stats.next')}
            enabled={canShiftPeriod(period, 1, today, minDay)}
            onPress={() => go(shiftPeriod(period, 1))}
          />
        </View>

        {period.mode === 'day' ? (
          <DayStats key={period.from} day={period.from} today={today} />
        ) : (
          <RangeStats period={period} today={today} minDay={minDay} onPickDay={(d) => go(periodFor('day', d))} />
        )}
      </Screen>

      {pickerOpen ? (
        <DateRangeSheet
          visible
          onClose={() => setPickerOpen(false)}
          today={today}
          minDay={minDay}
          initial={range}
          onPickDay={(d) => {
            setPickerOpen(false);
            if (period.mode === 'day') {
              setPeriod(periodFor('day', d));
              return;
            }
            // One day from the picker opens Today on that day (FR-10).
            useSelectedDayStore.getState().select(d, today);
            router.dismissTo('/today');
          }}
          onPickRange={(r) => {
            setPickerOpen(false);
            setPeriod(periodForRange(r.from, r.to, today));
          }}
        />
      ) : null}
    </>
  );
}

function Arrow({ dir, label, enabled, onPress }: { dir: -1 | 1; label: string; enabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, { opacity: !enabled ? 0.3 : pressed ? 0.5 : 1 }]}>
      <SymbolIcon name={dir === -1 ? 'chevron.left' : 'chevron.right'} size={18} color="label" weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  periodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  period: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
  },
  arrow: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});

