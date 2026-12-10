/**
 * First-load helpers for the food / meal screens: fade content in only when it replaced a
 * skeleton, and a loading `GroupedList` that keeps the section's real (static) captions.
 */
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { FadeIn, SkeletonRows, Text, spacing, type SkeletonRowsProps } from '@/ui';

/** `Screen`'s default gap between children – give it to a `Reveal` that wraps several of them. */
export const SCREEN_GAP = 20;

/**
 * `true` from the first render where `loading` was true. Content shown after that replaced a
 * skeleton and fades in (`<Reveal>`); content that was there at once is not animated.
 */
export function useWasLoading(loading: boolean) {
  const [was, setWas] = useState(loading);
  // Render-time state sync (no effect): flips once, before the content mounts.
  if (loading && !was) setWas(true);
  return was;
}

/**
 * `<FadeIn>` around the children when `fade`, otherwise the children as they are (no wrapper, so
 * the parent's gap still applies). Pass the parent's gap in `style` when it wraps siblings.
 */
export function Reveal({
  fade,
  style,
  children,
}: {
  fade: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  if (!fade) return <>{children}</>;
  return <FadeIn style={style}>{children}</FadeIn>;
}

export type ListSkeletonProps = Omit<SkeletonRowsProps, 'header' | 'style'> & {
  /** The section's real header (already translated). */
  header?: string;
  /** The section's real footer (already translated). */
  footer?: string;
};

/** Stand-in for a `GroupedList` whose header / footer are static: real captions, pulsing rows. */
export function ListSkeleton({ header, footer, ...rows }: ListSkeletonProps) {
  return (
    <View style={styles.section}>
      {header ? (
        <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
          {header}
        </Text>
      ) : null}
      <SkeletonRows {...rows} />
      {footer ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Same as GroupedList.
  section: { gap: 6 },
  caption: { paddingHorizontal: spacing.lg },
});
