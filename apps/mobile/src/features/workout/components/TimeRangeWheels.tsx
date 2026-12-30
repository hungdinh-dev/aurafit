import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text, WheelPicker, radii, spacing, useTheme } from '@/ui';
import { pad2, stepValues } from '@/ui/pickerMath';

import { PAST_LOG_MAX_DURATION, minuteChoices, wheelMinutes, type WheelTimes } from '../pastLog';

const HOURS = stepValues(0, 23, 1);
/** Narrow enough for two hour:minute pickers side by side at 360 px. */
const COLUMN = 56;

/** Start and end of a session as two hour:minute wheels (WRK-46 / WRK-26). */
export function TimeRangeWheels({ value, onChange }: { value: WheelTimes; onChange: (next: WheelTimes) => void }) {
  const { t } = useTranslation(['workout', 'common']);
  const { colors } = useTheme();
  const { duration, nextDay } = wheelMinutes(value);
  // The session's own odd minute stays on the wheel: values must not change while it turns.
  const [first] = useState(value);
  const sides = [
    { key: 'startMin' as const, label: t('workout:sessionTime.start'), name: t('workout:sessionTime.startName'), pill: false },
    {
      key: 'endMin' as const,
      label: t('workout:sessionTime.end'),
      name: t('workout:sessionTime.endName'),
      pill: nextDay && duration <= PAST_LOG_MAX_DURATION,
    },
  ];
  return (
    <View style={styles.row}>
      {sides.map((side) => {
        const min = value[side.key];
        const hour = Math.floor(min / 60);
        const minute = min % 60;
        const set = (h: number, m: number) => onChange({ ...value, [side.key]: h * 60 + m });
        return (
          <View key={side.key} style={styles.side}>
            <View style={styles.label}>
              <Text variant="footnote" color="secondary">
                {side.label}
              </Text>
              {side.pill ? (
                <View style={[styles.pill, { backgroundColor: colors.fill }]}>
                  <Text variant="caption" weight="600" color="secondary">
                    {t('workout:sessionTime.nextDay')}
                  </Text>
                </View>
              ) : null}
            </View>
            <WheelPicker
              separator=":"
              columns={[
                {
                  values: HOURS,
                  value: hour,
                  onChange: (h) => set(h, minute),
                  format: pad2,
                  width: COLUMN,
                  loop: true,
                  accessibilityLabel: `${side.name}, ${t('common:picker.hour')}`,
                },
                {
                  values: minuteChoices(first[side.key] % 60, minute),
                  value: minute,
                  onChange: (m) => set(hour, m),
                  format: pad2,
                  width: COLUMN,
                  loop: true,
                  accessibilityLabel: `${side.name}, ${t('common:picker.minute')}`,
                },
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  side: { flex: 1, minWidth: 0, gap: spacing.xxs },
  label: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minHeight: 22 },
  pill: { borderRadius: radii.pill, paddingHorizontal: spacing.sm },
});
