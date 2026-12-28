import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, SymbolIcon, Text, spacing } from '@/ui';

/** Section title of the Tiến độ tab with an optional "Chi tiết ›" link or another control on the right. */
export function SectionHead({ title, link, right }: { title: string; link?: { label: string; a11y: string; onPress: () => void }; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {link ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={link.a11y}
          hitSlop={8}
          onPress={link.onPress}
          style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="subheadline" weight="600" color="tint">
            {link.label}
          </Text>
          <SymbolIcon name="chevron.right" size={13} color="tint" weight="semibold" />
        </Pressable>
      ) : null}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH },
  title: { flex: 1, minWidth: 0 },
  link: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: 2 },
});
