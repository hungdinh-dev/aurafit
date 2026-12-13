import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { LineIcon, MIN_TOUCH, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { useFocusRing } from './focusRing';

export type FoodSearchBarProps = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  /** Label of the clear button (already translated). */
  clearLabel: string;
  /** Active filters – a mint badge on the filter button (0 = none). */
  filterCount: number;
  filterCountText: string;
  onOpenFilters: () => void;
  filterLabel: string;
};

/** Rounded search field with a magnifier and a clear button, plus the filter button on its right. */
export function FoodSearchBar({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  clearLabel,
  filterCount,
  filterCountText,
  onOpenFilters,
  filterLabel,
}: FoodSearchBarProps) {
  const { colors, typography } = useTheme();
  const filterRing = useFocusRing(colors.tint, 2);
  const clearRing = useFocusRing(colors.tint);
  const active = filterCount > 0;
  // The pill shows focus (mint edge) instead of the browser's square outline around the input.
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.row}>
      <View style={[styles.field, { backgroundColor: colors.fill, borderColor: focused ? colors.tint : 'transparent' }]}>
        <LineIcon name="magnifyingglass" size={20} color="secondary" />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.tertiaryLabel}
          selectionColor={colors.tint}
          accessibilityLabel={accessibilityLabel}
          returnKeyType="search"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCorrect={false}
          autoCapitalize="none"
          style={[typography.body, styles.input, { color: colors.label }]}
        />
        {value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={clearLabel}
            onPress={() => onChangeText('')}
            onFocus={clearRing.onFocus}
            onBlur={clearRing.onBlur}
            style={({ pressed }) => [styles.clear, { opacity: pressed ? 0.5 : 1 }, clearRing.style]}>
            <View style={[styles.clearDot, { backgroundColor: colors.tertiaryLabel }]}>
              <LineIcon name="xmark" size={12} color={colors.surface} strokeWidth={3} />
            </View>
          </Pressable>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={filterLabel}
        accessibilityState={{ selected: active }}
        onPress={() => {
          haptics.selection();
          onOpenFilters();
        }}
        onFocus={filterRing.onFocus}
        onBlur={filterRing.onBlur}
        style={({ pressed }) => [
          styles.filter,
          {
            backgroundColor: active ? colors.tintSoft : colors.fill,
            borderColor: active ? colors.tint : 'transparent',
            opacity: pressed ? 0.6 : 1,
          },
          filterRing.style,
        ]}>
        <LineIcon name="slider.horizontal.3" size={22} color={active ? colors.tintText : colors.label} />
        {active ? (
          <View style={[styles.badge, { backgroundColor: colors.tint, borderColor: colors.surface }]}>
            <Text variant="caption" weight="700" color="onTint" style={styles.badgeText} maxFontSizeMultiplier={1.2}>
              {filterCountText}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH,
    borderRadius: radii.pill,
    paddingLeft: spacing.md,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: spacing.sm,
    paddingRight: spacing.md,
    ...(Platform.OS === 'web' ? { outlineWidth: 0 } : null),
  },
  clear: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: MIN_TOUCH },
  clearDot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  filter: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: MIN_TOUCH / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 11, lineHeight: 13 },
});
