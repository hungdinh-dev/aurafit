import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, Text, haptics, spacing, useTheme } from '@/ui';

import { useFocusRing } from './focusRing';

export type UnderlineTab<T extends string> = { value: T; label: string };

export type UnderlineTabsProps<T extends string> = {
  tabs: readonly UnderlineTab<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Name of the tab list for screen readers (already translated). */
  accessibilityLabel?: string;
};

/**
 * Text tabs with a mint underline under the selected one (the lists of "Thêm món"). Spreads over
 * the width when it fits and scrolls sideways when it does not (long labels, large text).
 */
export function UnderlineTabs<T extends string>({ tabs, value, onChange, accessibilityLabel }: UnderlineTabsProps<T>) {
  const { colors } = useTheme();
  return (
    <View style={[styles.bar, { borderBottomColor: colors.separator }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        accessibilityLabel={accessibilityLabel}
        contentContainerStyle={styles.content}>
        {tabs.map((tab) => (
          <TabItem
            key={tab.value}
            label={tab.label}
            selected={tab.value === value}
            onPress={() => {
              if (tab.value === value) return;
              haptics.selection();
              onChange(tab.value);
            }}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function TabItem({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.6 : 1 }, ring.style]}>
      <View style={styles.inner}>
        <Text
          variant="subheadline"
          weight={selected ? '700' : '500'}
          color={selected || (hovered && Platform.OS === 'web') ? 'label' : 'secondary'}
          numberOfLines={1}
          style={styles.label}>
          {label}
        </Text>
        <View style={[styles.underline, { backgroundColor: selected ? colors.tint : 'transparent' }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth },
  content: { flexGrow: 1 },
  tab: {
    flexGrow: 1,
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderRadius: spacing.sm,
  },
  inner: { alignItems: 'stretch' },
  label: { paddingTop: spacing.sm, paddingBottom: spacing.sm, textAlign: 'center' },
  underline: { height: 3, borderRadius: 1.5 },
});
