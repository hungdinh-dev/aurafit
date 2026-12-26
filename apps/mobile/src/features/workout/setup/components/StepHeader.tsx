import { Pressable, StyleSheet, View } from 'react-native';

import { SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { useDayLabels } from '../../calendar/useDayLabels';

export type SetupStep = 1 | 2 | 3;
const STEPS: readonly SetupStep[] = [1, 2, 3];

/** Buổi tập → Xếp lịch → Kết quả: the current step, done steps ticked; tap to jump. */
export function StepHeader({ step, onStep }: { step: SetupStep; onStep: (step: SetupStep) => void }) {
  const { t } = useDayLabels();
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {STEPS.map((n) => {
        const on = n === step;
        const done = n < step;
        const name = t(`setup.steps.${n}`);
        return (
          <Pressable
            key={n}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t('setup.stepA11y', { n, name })}
            onPress={() => {
              haptics.selection();
              onStep(n);
            }}
            style={({ pressed }) => [styles.step, pressed ? { opacity: 0.6 } : null]}>
            <View style={[styles.bar, { backgroundColor: on || done ? colors.tint : colors.fill }]} />
            <View style={styles.label}>
              {done ? (
                <SymbolIcon name="checkmark" size={12} color="tint" weight="semibold" />
              ) : (
                <Text variant="footnote" weight="600" color={on ? 'tint' : 'tertiary'} style={styles.num}>
                  {String(n)}
                </Text>
              )}
              <Text variant="footnote" weight={on ? '600' : undefined} color={on ? 'label' : 'secondary'} numberOfLines={1}>
                {name}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  step: { flex: 1, minHeight: 44, gap: spacing.sm, justifyContent: 'center' },
  bar: { height: 4, borderRadius: radii.pill },
  label: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  num: { fontVariant: ['tabular-nums'] },
});
