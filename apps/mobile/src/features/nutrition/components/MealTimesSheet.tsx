import { time } from '@aurafit/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { deviceTimeZone } from '@/lib/locale';
import { BottomSheet, Button, Stepper, Text, spacing, useTheme } from '@/ui';

import { useUpdateMeals, type MealWithItems } from '../api';

const TIME_STEP = 15;
const SAVE_DELAY_MS = 700;

/**
 * "Giờ ăn" of a slot (NUT-25, canvas 61d): one −/+ per time food was added, since dishes logged
 * together were eaten together. Steps show at once and are saved after a short pause.
 */
export function MealTimesSheet({
  visible,
  onClose,
  date,
  entries,
}: {
  visible: boolean;
  onClose: () => void;
  date: string;
  /** Entries with dishes, in eating order. */
  entries: readonly MealWithItems[];
}) {
  const { t } = useTranslation('nutrition');
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('slot.timesTitle')}>
      <Text variant="footnote" color="secondary">
        {t('slot.timesHint')}
      </Text>
      <TimeRows date={date} entries={entries} />
      <Button title={t('slot.timesDone')} onPress={onClose} />
    </BottomSheet>
  );
}

/** Mounted with the open sheet, so the order it opened with stays put while times change. */
function TimeRows({ date, entries }: { date: string; entries: readonly MealWithItems[] }) {
  const [order] = useState(() => entries.map((m) => m.id));
  const rows = order.flatMap((id) => entries.find((m) => m.id === id) ?? []);
  return (
    <View>
      {rows.map((meal, i) => (
        <TimeRow key={meal.id} date={date} meal={meal} divider={i > 0} />
      ))}
    </View>
  );
}

function TimeRow({ date, meal, divider }: { date: string; meal: MealWithItems; divider: boolean }) {
  const { t } = useTranslation('nutrition');
  const { colors } = useTheme();
  const { mutate } = useUpdateMeals();
  const tz = deviceTimeZone();
  const names = meal.meal_items.map((i) => i.name).join(', ');
  const [pending, setPending] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useRef<(() => void) | null>(null);
  // Closing the sheet right after a tap still saves the last value.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      flush.current?.();
    },
    [],
  );
  const change = (next: number) => {
    setPending(next);
    if (timer.current) clearTimeout(timer.current);
    const save = () => {
      timer.current = null;
      flush.current = null;
      mutate(
        { ids: [meal.id], date, patch: { eaten_at: time.zonedTimeToUtc(date, next, tz).toISOString() } },
        { onSettled: () => setPending(null) },
      );
    };
    flush.current = save;
    timer.current = setTimeout(save, SAVE_DELAY_MS);
  };

  return (
    <View style={[styles.row, divider ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
      <Text variant="body" numberOfLines={2} style={styles.name}>
        {names}
      </Text>
      <Stepper
        value={pending ?? time.localMinutesOfDay(meal.eaten_at, tz)}
        onChange={change}
        min={0}
        max={24 * 60 - TIME_STEP}
        step={TIME_STEP}
        format={(v) => time.formatTimeOfDay(v)}
        accessibilityLabel={t('slot.timeOf', { name: names })}
        decrementLabel={t('detail.earlier')}
        incrementLabel={t('detail.later')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  name: { flex: 1 },
});
