import { HeaderShownContext } from 'expo-router/react-navigation';
import { useContext } from 'react';
import { Platform, StyleSheet, View, type ScrollViewInstance, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EnterScrollView, EnterView } from './ScreenEnter';
import { Text } from './Text';
import { spacing } from './theme';
import { useTheme } from './useTheme';

export type ScreenProps = {
  /** Large title (34 Bold), already translated. Omit for screens without a title. */
  title?: string;
  /** Small line above the title (e.g. the date: "Thứ Sáu, 13 tháng 11"). */
  eyebrow?: string;
  /** Buttons on the right of the title row, bottom-aligned with the title (stats, calendar, settings…). */
  headerRight?: React.ReactNode;
  /** Wrap content in a ScrollView (default true). */
  scroll?: boolean;
  /** Gap between direct children (default 20). */
  gap?: number;
  /** Extra bottom space, e.g. to clear the floating capture button on tab screens. */
  bottomInset?: number;
  children?: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  /** Forwarded to the ScrollView (refreshControl, keyboardShouldPersistTaps, ref…). */
  scrollProps?: Omit<ScrollViewProps, 'children' | 'contentContainerStyle'> & { ref?: React.Ref<ScrollViewInstance> };
  /**
   * Entrance motion (default true): web staggers each top-level block in, native fades the content in
   * once. Turn off for screens that must appear instantly (e.g. a camera).
   */
  animateIn?: boolean;
  testID?: string;
};

/**
 * Screen container: grouped background, safe area, 16-pt gutters and a large-title header with its
 * buttons on the same row (Today v2 design). On iOS the ScrollView uses automatic content insets,
 * so it clears the status bar and the native (Liquid Glass) tab bar by itself. On the web a pushed
 * screen's back-button bar already covers the status bar (ui/webHeader), so the content does not
 * add the top inset a second time – that doubled gap sat above every pushed screen's title.
 */
export function Screen({
  title,
  eyebrow,
  headerRight,
  scroll = true,
  gap = 20,
  bottomInset = 0,
  children,
  contentStyle,
  scrollProps,
  animateIn = true,
  testID,
}: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const autoInsets = scroll && Platform.OS === 'ios';
  // True when this screen's stack shows its bar (PushedHeader / BackHeader).
  const underWebBar = useContext(HeaderShownContext) && Platform.OS === 'web';
  const topInset = autoInsets || underWebBar ? 0 : insets.top;

  const header =
    title || headerRight ? (
      <View style={styles.header}>
        {title ? (
          <View style={styles.titleBlock}>
            {eyebrow ? (
              <Text variant="footnote" color="secondary">
                {eyebrow}
              </Text>
            ) : null}
            <Text variant="largeTitle" accessibilityRole="header">
              {title}
            </Text>
          </View>
        ) : null}
        {headerRight ? <View style={[styles.headerRight, title ? null : styles.headerRightAlone]}>{headerRight}</View> : null}
      </View>
    ) : null;

  const padding: ViewStyle = {
    paddingHorizontal: spacing.gutter,
    paddingTop: topInset + spacing.md,
    paddingBottom: (autoInsets ? spacing.xl : insets.bottom + spacing.xl) + bottomInset,
    gap,
  };

  if (!scroll) {
    return (
      <EnterView
        enter={animateIn}
        testID={testID}
        style={[styles.fill, { backgroundColor: colors.background }, padding, contentStyle]}>
        {header}
        {children}
      </EnterView>
    );
  }

  return (
    <EnterScrollView
      enter={animateIn}
      testID={testID}
      style={[styles.fill, { backgroundColor: colors.background }]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      {...scrollProps}
      contentContainerStyle={[padding, contentStyle]}>
      {header}
      {children}
    </EnterScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Buttons bottom-aligned with the large title, like the design's header row.
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  headerRightAlone: { flex: 1, justifyContent: 'flex-end' },
  titleBlock: { flex: 1, gap: 2 },
});
