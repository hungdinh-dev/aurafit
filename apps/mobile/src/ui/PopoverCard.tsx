import { ScrollView, StyleSheet, View } from 'react-native';

import { radii, spacing } from './theme';
import { useTheme } from './useTheme';

export const POPOVER_WIDTH = 316;
/** Distance to the screen edges. */
export const POPOVER_MARGIN = spacing.md;
/** Gap between the button and the card. */
export const POPOVER_GAP = spacing.sm;

/** The floating card of `Popover`: opaque, as wide as the design allows, scrolls when it does not fit. */
export function PopoverCard({ children }: { children?: React.ReactNode }) {
  const { colors, isDark } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.glassSolid,
          borderColor: colors.glassBorder,
          boxShadow: isDark ? '0 16px 48px rgba(0,0,0,0.42)' : '0 12px 40px rgba(0,0,0,0.18)',
        },
      ]}>
      <ScrollView bounces={false} style={styles.shrink} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', maxWidth: POPOVER_WIDTH, flexShrink: 1, borderRadius: radii.group, borderWidth: 0.5, overflow: 'hidden' },
  shrink: { flexShrink: 1 },
  body: { paddingVertical: spacing.xs },
});
