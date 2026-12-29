import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type HostInstance, type StyleProp, type ViewStyle } from 'react-native';

import { Text, type TextProps } from '@/ui';

const IS_WEB = Platform.OS === 'web';
/** Lets the code below put the focus on the line; on web it is no tab stop. */
const focusable = IS_WEB ? ({ tabIndex: -1 } as object) : { accessible: true };

/**
 * First line of a view that took the place of another one in the sheet. The button that was tapped is
 * gone with the old view, so the focus comes here and a screen reader goes on from there.
 */
export function FirstLine({ takesFocus = true, heading = false, style, variant, color, children }: Pick<TextProps, 'variant' | 'color' | 'children'> & {
  takesFocus?: boolean;
  heading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const line = useRef<HostInstance>(null);
  useEffect(() => {
    if (!takesFocus) return;
    const id = requestAnimationFrame(() => {
      const node = line.current;
      if (!node) return;
      if (IS_WEB) node.focus();
      else AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
    });
    return () => cancelAnimationFrame(id);
  }, [takesFocus]);
  return (
    <View ref={line} {...focusable} role={heading ? 'heading' : undefined} style={[IS_WEB ? styles.noRing : null, style]}>
      <Text variant={variant} color={color}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Focused by the code, not by the user. Chromium paints its ring whatever the outline width is.
  noRing: { outlineStyle: 'none' } as object,
});
