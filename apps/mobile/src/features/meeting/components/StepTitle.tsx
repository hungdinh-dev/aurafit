import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type ViewInstance } from 'react-native';

import { Text, useTheme } from '@/ui';

const IS_WEB = Platform.OS === 'web';
/** Focused by a script, not by the user: no ring. The browser draws its own whatever the width says. */
const noRing = IS_WEB ? ({ outlineStyle: 'none' } as object) : null;

/**
 * Heading of a page and the line under it. The focus goes to the heading when the page opens, so a
 * screen reader starts there. `live`: the line changes while the page is open and is read out then.
 */
export function StepTitle({ title, text, live = false }: { title: string; text?: string; live?: boolean }) {
  const { typography } = useTheme();
  const heading = useRef<ViewInstance>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const node = heading.current;
      if (!node) return;
      if (IS_WEB) node.focus();
      else AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
    });
    return () => cancelAnimationFrame(id);
  }, []);

  // 28 / 34, at the user's text size.
  const { fontSize = 22, lineHeight = 28 } = typography.title;
  return (
    <View>
      {/* -1: a script can focus it, Tab passes it by. */}
      <View ref={heading} accessible role="heading" aria-level={1} tabIndex={-1} style={noRing}>
        <Text variant="title" style={{ fontSize: (fontSize * 28) / 22, lineHeight: (lineHeight * 34) / 28 }}>
          {title}
        </Text>
      </View>
      {text ? (
        <View aria-live={live ? 'polite' : undefined} style={styles.text}>
          <Text variant="body" color="secondary">
            {text}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { marginTop: 6 },
});
