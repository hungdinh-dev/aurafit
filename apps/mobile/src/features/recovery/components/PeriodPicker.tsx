import { workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { GlassButton, SegmentedControl, Text, spacing } from '@/ui';

import { usePeriodLabel } from '../useTrainingReport';

const KINDS: readonly workout.PeriodKind[] = ['day', 'week', 'month'];

/** Ngày / Tuần / Tháng + ‹ period › navigation (map filters). */
export function PeriodPicker({ value, onChange }: { value: workout.Period; onChange: (p: workout.Period) => void }) {
  const { t } = useTranslation('workout');
  const label = usePeriodLabel();
  const atCurrent = label.isCurrentOrFuture(value);
  return (
    <View style={{ gap: spacing.sm }}>
      <SegmentedControl
        accessibilityLabel={t('period.kindLabel')}
        options={KINDS.map((k) => ({ value: k, label: t(`period.kind.${k}`) }))}
        value={value.kind}
        onChange={(k) => onChange(workout.periodOf(k, atCurrent ? label.today : value.start))}
      />
      <View style={styles.nav}>
        <GlassButton
          symbol="chevron.left"
          size={44}
          accessibilityLabel={t(`period.prev.${value.kind}`)}
          onPress={() => onChange(workout.shiftPeriod(value, -1))}
        />
        <View style={styles.title} accessibilityLiveRegion="polite">
          <Text variant="headline" align="center" numberOfLines={1}>
            {label.title(value)}
          </Text>
          <Text variant="caption" color="secondary" align="center" numberOfLines={1}>
            {label.range(value)}
          </Text>
        </View>
        <View style={{ opacity: atCurrent ? 0.35 : 1 }} pointerEvents={atCurrent ? 'none' : 'auto'}>
          <GlassButton
            symbol="chevron.right"
            size={44}
            accessibilityLabel={t(`period.next.${value.kind}`)}
            onPress={() => onChange(workout.shiftPeriod(value, 1))}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, minWidth: 0 },
});
