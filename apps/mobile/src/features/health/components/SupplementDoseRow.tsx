import { health } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { doseText } from '../supplementFormat';

export type SupplementDoseRowProps = {
  item: health.ChecklistItem;
  onSet: (status: 'taken' | 'skipped' | null) => void;
  disabled?: boolean;
};

/** One scheduled dose of today: time, name, dose; "Đã uống" / "Bỏ qua", or its state with undo. */
export function SupplementDoseRow({ item, onSet, disabled }: SupplementDoseRowProps) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const anchor = t(`supp.anchor.${item.dose.anchor}`);
  const dose = doseText(t, item.doseAmount, item.doseUnit);
  const done = item.status !== 'pending';
  const subtitle = [dose, anchor, done ? t(item.status === 'taken' ? 'supp.take' : 'supp.skipped') : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.row}>
      <View style={[styles.time, { backgroundColor: done ? colors.tintSoft : colors.fill }]}>
        <Text variant="footnote" weight="600" color={done ? 'tint' : 'label'}>
          {item.dose.time}
        </Text>
      </View>
      <View style={styles.texts}>
        <Text variant="body" numberOfLines={1} style={item.status === 'skipped' ? styles.struck : null}>
          {item.name}
        </Text>
        <Text variant="footnote" color="secondary" numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      {done ? (
        <ActionButton
          symbol={item.status === 'taken' ? 'checkmark.circle.fill' : 'arrow.uturn.backward'}
          tone={item.status === 'taken' ? 'tint' : 'secondary'}
          label={t('supp.undoA11y', { name: item.name, anchor })}
          disabled={disabled}
          onPress={() => onSet(null)}
        />
      ) : (
        <>
          <ActionButton
            symbol="minus.circle"
            tone="secondary"
            label={t('supp.skipA11y', { name: item.name, anchor })}
            disabled={disabled}
            onPress={() => onSet('skipped')}
          />
          <ActionButton
            symbol="checkmark.circle.fill"
            tone="fill"
            label={t('supp.takeA11y', { name: item.name, anchor })}
            disabled={disabled}
            onPress={() => {
              haptics.success();
              onSet('taken');
            }}
          />
        </>
      )}
    </View>
  );
}

function ActionButton({
  symbol,
  tone,
  label,
  onPress,
  disabled,
}: {
  symbol: 'checkmark.circle.fill' | 'minus.circle' | 'arrow.uturn.backward';
  tone: 'tint' | 'secondary' | 'fill';
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [styles.action, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}>
      <SymbolIcon
        name={symbol}
        size={tone === 'fill' ? 30 : 24}
        color={tone === 'fill' ? colors.tint : tone === 'tint' ? 'tint' : 'secondary'}
        weight="semibold"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm,
    minHeight: MIN_TOUCH + 12,
  },
  time: { minWidth: 56, paddingHorizontal: spacing.sm, paddingVertical: 6, borderRadius: radii.inner, alignItems: 'center' },
  texts: { flex: 1, gap: 2 },
  struck: { textDecorationLine: 'line-through' },
  action: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
