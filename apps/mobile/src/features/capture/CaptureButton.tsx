import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassButton, spacing } from '@/ui';

/** Diameter of the capture button (pt). */
export const CAPTURE_BUTTON_SIZE = 62;
const SIZE = CAPTURE_BUTTON_SIZE;
/** Height of the native tab bar area the button floats above (iOS 26 floating tab bar ≈ 62 pt). */
const TAB_BAR = 62;

/** Extra bottom padding for tab screens so the last row is not hidden behind the capture button. */
export const CAPTURE_BUTTON_CLEARANCE = SIZE + spacing.lg;

/**
 * Web tab bar geometry (app/(tabs)/_layout.web.tsx): a floating glass pill with the capture button
 * beside it in the same row (UI-06). `gap` = space between bar and button, `edge` = to the screen
 * edges: a little under the page gutter, so five tabs keep their width on small phones.
 */
export const WEB_TAB_BAR = { height: CAPTURE_BUTTON_SIZE, gap: 8, edge: 12 } as const;

/**
 * Distance from the bottom edge to the web tab bar row. Like the iOS 26 floating bar it rests a
 * little inside the home-indicator inset (`env(safe-area-inset-bottom)`), never closer than 12.
 */
export function webTabBarBottom(safeAreaBottom: number): number {
  return Math.max(safeAreaBottom - spacing.sm, spacing.md);
}

/**
 * Floating neutral glass button that opens the Add-food sheet (design-language §4). No accent
 * colour: in the bar only the open tab has it (UI-06, PO 26/12).
 * Rendered by app/(tabs)/_layout.tsx above the native tabs; on web by _layout.web.tsx, in the
 * tab bar row to the right of the glass pill.
 */
export function CaptureButton() {
  const { t } = useTranslation('common');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const position: ViewStyle =
    Platform.OS === 'web'
      ? { position: 'absolute', right: WEB_TAB_BAR.edge + insets.right, bottom: webTabBarBottom(insets.bottom) }
      : { position: 'absolute', right: spacing.gutter, bottom: insets.bottom + TAB_BAR + spacing.sm };
  return (
    <View style={[StyleSheet.absoluteFill, styles.passThrough]}>
      <GlassButton
        testID="capture-button"
        overMedia
        size={SIZE}
        symbol="camera.fill"
        accessibilityLabel={t('capture.label')}
        accessibilityHint={t('capture.hint')}
        onPress={() => router.push('/food/add')}
        style={position}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Style form of pointerEvents="box-none" (the prop is deprecated on React Native Web).
  passThrough: { pointerEvents: 'box-none' },
});
