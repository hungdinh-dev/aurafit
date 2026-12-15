import { StyleSheet, View } from 'react-native';

import { PressScale, Text, radii, spacing, useTheme } from '@/ui';

/** Radio option row (screens 69–70): title, optional "Đề xuất" badge, description. */
export function RadioOption(p: {
  title: string;
  description?: string;
  descriptionColor?: string;
  checked: boolean;
  badge?: string | null;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressScale
      accessibilityRole="radio"
      accessibilityState={{ checked: p.checked }}
      accessibilityLabel={[p.title, p.badge, p.description].filter(Boolean).join(', ')}
      onPress={p.onPress}
      style={[
        styles.option,
        { backgroundColor: colors.surface, borderColor: p.checked ? colors.tint : 'transparent' },
      ]}>
      <View style={[styles.radio, { borderColor: p.checked ? colors.tint : colors.separatorStrong }]}>
        {p.checked ? <View style={[styles.dot, { backgroundColor: colors.tint }]} /> : null}
      </View>
      <View style={styles.texts}>
        <View style={styles.titleRow}>
          <Text variant="body" weight="600">
            {p.title}
          </Text>
          {p.badge ? (
            <View style={[styles.badge, { backgroundColor: colors.tintSoft }]}>
              <Text variant="caption" weight="600" color="tint">
                {p.badge}
              </Text>
            </View>
          ) : null}
        </View>
        {p.description ? (
          <Text variant="footnote" color={p.descriptionColor ?? 'secondary'}>
            {p.description}
          </Text>
        ) : null}
      </View>
    </PressScale>
  );
}

/** Big reason tile ("Chơi thể thao", "Bận, đi vắng" …), two per row. */
export function ReasonTile(p: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityState={{ selected: p.selected }}
      onPress={p.onPress}
      style={[styles.tile, { backgroundColor: colors.surface, borderColor: p.selected ? colors.tint : 'transparent' }]}>
      <Text variant="subheadline" weight="600">
        {p.label}
      </Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.inner + 6,
    borderWidth: 2,
    minHeight: 56,
  },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  texts: { flex: 1, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  badge: { height: 22, paddingHorizontal: 9, borderRadius: radii.pill, justifyContent: 'center' },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    height: 64,
    borderRadius: radii.inner + 2,
    borderWidth: 2,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
});
