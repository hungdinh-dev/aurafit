import { Pressable, StyleSheet, View } from 'react-native';

import {
  LIST_ICON_SIZE,
  LineIcon,
  MIN_TOUCH,
  SymbolIcon,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

/**
 * One answer of a choice question (OnbFocus/OnbGoal/OnbObstacle…): label, the "what the app does
 * with it" hint line, optional leading icon / activity bars / priority number, a badge and a value
 * on the right (pace: "−0,5 kg/tuần"). Radio or checkbox semantics for VoiceOver.
 */
export function OptionCard({
  label,
  hint,
  selected,
  onPress,
  multiple = false,
  disabled = false,
  symbol,
  bars,
  order,
  badge,
  badgeTone = 'tint',
  value,
  accessibilityLabel,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
  multiple?: boolean;
  /** Multi choice is full: dimmed and not pressable. */
  disabled?: boolean;
  symbol?: SFSymbol;
  /** 1–4 activity bars instead of an icon. */
  bars?: number;
  /** Pick order of a multi choice (1 = most important). */
  order?: number;
  badge?: string;
  badgeTone?: 'tint' | 'warning';
  value?: string;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  // UI-01 "Icon sạch": no tile – the line icon / bars in the label colour; the card's mint border,
  // tint and the check mark already show the selection.
  const leading = bars ? (
    <View style={styles.bars}>
      {[1, 2, 3, 4].map((i) => (
        <View
          key={i}
          style={[styles.bar, { height: 6 + i * 4, backgroundColor: colors.label, opacity: i <= bars ? 1 : 0.28 }]}
        />
      ))}
    </View>
  ) : symbol ? (
    <LineIcon name={symbol} size={LIST_ICON_SIZE} color="label" />
  ) : null;

  return (
    <Pressable
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={multiple ? { checked: selected, disabled } : { selected, disabled }}
      accessibilityLabel={accessibilityLabel ?? [label, value, badge, hint].filter(Boolean).join(', ')}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: selected ? colors.tintSoft : colors.surface,
          borderColor: selected ? colors.tint : 'transparent',
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        },
      ]}>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text variant="headline" style={styles.label}>
            {label}
          </Text>
          {value ? (
            <Text variant="subheadline" weight="600" color={selected ? 'tint' : 'secondary'}>
              {value}
            </Text>
          ) : null}
        </View>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: badgeTone === 'warning' ? colors.warningSoft : colors.tintSoft }]}>
            <Text variant="caption" weight="600" color={badgeTone === 'warning' ? 'warning' : 'tint'}>
              {badge}
            </Text>
          </View>
        ) : null}
        {hint ? (
          <Text variant="footnote" color="secondary">
            {hint}
          </Text>
        ) : null}
      </View>
      <Indicator selected={selected} multiple={multiple} order={order} />
    </Pressable>
  );
}

/** Radio dot, checkbox or the priority number of a multi choice. */
function Indicator({ selected, multiple, order }: { selected: boolean; multiple: boolean; order?: number }) {
  const { colors } = useTheme();
  if (selected && order) {
    return (
      <View style={[styles.indicator, { backgroundColor: colors.tint }]}>
        <Text variant="footnote" weight="700" color="onTint">
          {order}
        </Text>
      </View>
    );
  }
  if (selected) {
    return <SymbolIcon name="checkmark.circle.fill" size={24} color="tint" />;
  }
  return (
    <View
      style={[
        styles.indicator,
        { borderWidth: 2, borderColor: colors.tertiaryLabel, borderRadius: multiple ? 7 : 12 },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radii.inner + 4,
    borderWidth: 2,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    minHeight: MIN_TOUCH + 12,
  },
  // Fixed width so labels line up whether a card shows an icon (24) or the activity bars (25).
  leading: { width: 26, alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 22 },
  bar: { width: 4, borderRadius: 2 },
  text: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  label: { flex: 1 },
  badge: { alignSelf: 'flex-start', borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 1 },
  indicator: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
