/** Under the time wheels: duration and activity calories (old → new), moved sets, invalid times. */
import { health } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useEnergyBody } from '@/features/energy/useEnergyBody';
import { useEnergyText } from '@/features/energy/useEnergyText';
import { useLanguage } from '@/i18n';
import { SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import { formatTime } from '../format';
import { countOutside, movesWhole, type SessionWindow, type WheelError } from '../pastLog';

/** Net kcal of a weights session, as `GymEnergyLine` counts it; null without the body data. */
function useGymKcal(): (durationMin: number) => number | null {
  const { body } = useEnergyBody();
  const { weightKg, bmrKcal } = body;
  return (durationMin) =>
    weightKg != null && weightKg > 0 && bmrKcal != null && bmrKcal > 0 && durationMin > 0
      ? health.sessionEnergy({ activity: 'gym', gymLevel: 'light', durationMin, weightKg, bmrKcal }).netKcal
      : null;
}

export function TimeTotals({ oldMin, newMin }: { oldMin: number; newMin: number }) {
  const { t } = useTranslation(['workout']);
  const { colors } = useTheme();
  const { f } = useEnergyText();
  const kcal = useGymKcal();
  const oldKcal = kcal(oldMin);
  const newKcal = kcal(newMin);
  const rows = [
    {
      label: t('workout:summary.stats.duration'),
      old: f.num(oldMin),
      before: `${f.num(oldMin)} →`,
      value: f.num(newMin),
      text: t('workout:pastLog.minutes', { value: f.num(newMin) }),
    },
    ...(oldKcal !== null && newKcal !== null
      ? [
          {
            label: t('workout:sessionTime.calories'),
            old: f.num(oldKcal),
            before: `${f.num(oldKcal)} →`,
            value: f.num(newKcal),
            text: t('workout:sessionTime.kcal', { value: f.num(newKcal) }),
          },
        ]
      : []),
  ];
  return (
    <View accessibilityLiveRegion="polite">
      {rows.map((row, i) => (
        <View
          key={row.label}
          accessible
          accessibilityLabel={
            row.old === row.value
              ? `${row.label}: ${row.text}`
              : t('workout:sessionTime.changedA11y', { label: row.label, old: row.old, value: row.text })
          }
          style={[styles.row, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
          <Text variant="body" style={styles.flex}>
            {row.label}
          </Text>
          {row.old === row.value ? null : (
            <Text variant="body" color="secondary">
              {row.before}
            </Text>
          )}
          <Text variant="body" weight="600">
            {row.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** What happens to the ticked sets when the session goes from one window to another (`moveSetTimes`). */
export function MovedSetsNote({ setTimes, from, to }: { setTimes: readonly string[]; from: SessionWindow; to: SessionWindow }) {
  const { t } = useTranslation(['workout']);
  if (setTimes.length === 0) return null;
  const total = setTimes.length;
  const count = countOutside(setTimes, to);
  const kept = total - count;
  return (
    <Text variant="footnote" color="secondary" style={styles.caption}>
      {movesWhole(from, to)
        ? t('sessionTime.sets.together', { count: total })
        : count === 0
          ? t('sessionTime.sets.allKept', { count: kept })
          : kept === 0
            ? t('sessionTime.sets.allMoved', { count })
            : t('sessionTime.sets.moved', { count, kept })}
    </Text>
  );
}

/** Why the chosen times cannot be saved. */
export function TimeErrorNote({ error, now }: { error: WheelError; now: number }) {
  const { t } = useTranslation(['workout']);
  const { colors } = useTheme();
  const [language] = useLanguage();
  const text =
    error === 'future'
      ? t('sessionTime.errors.future', { time: formatTime(new Date(now).toISOString(), language) })
      : error === 'too_old'
        ? t('pastLog.errors.too_old')
        : t(`sessionTime.errors.${error}`);
  return (
    <View accessibilityRole="alert" style={[styles.error, { backgroundColor: colors.destructiveSoft }]}>
      <SymbolIcon name="exclamationmark.triangle.fill" size={18} color="destructive" />
      <Text variant="subheadline" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 48 },
  caption: { paddingHorizontal: spacing.lg },
  error: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radii.inner },
});
