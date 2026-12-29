import { type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { spacing } from '@/ui';

/** Scrolling part of the check-in sheet, and a footer that stays in reach on a small phone. */
export function SheetBody({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {children}
      </ScrollView>
      {footer ? <View>{footer}</View> : null}
    </>
  );
}

const styles = StyleSheet.create({
  // Up to the edges of the sheet: its own padding goes into the content.
  scroll: { flexGrow: 0, flexShrink: 1, marginHorizontal: -spacing.gutter },
  content: { paddingHorizontal: spacing.gutter },
});
