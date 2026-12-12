import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  EASE_IN,
  EASE_OUT,
  EASE_SHEET,
  SHEET_CLOSE_MS,
  SHEET_DRAG_CLOSE_PX,
  SHEET_FLING_VELOCITY,
  SHEET_OPEN_MS,
  SHEET_SNAP_MS,
} from './motionTokens';
import { useReducedMotion } from './reducedMotion';
import { Text } from './Text';
import { radii, spacing } from './theme';
import { useTheme } from './useTheme';

export type BottomSheetProps = {
  /**
   * Shown while true. Setting it false (e.g. from a close button) slides the sheet out first.
   * Scrim tap, drag, Esc / Android back slide it out and then call `onClose`: set `visible` false there.
   */
  visible: boolean;
  onClose: () => void;
  /** Title (Title 2), already translated. Also the dialog's accessible name. */
  title?: string;
  /** Right side of the title row (e.g. a close button). */
  headerRight?: React.ReactNode;
  /** Highest the sheet may get, as a share of the window height (default 0.8). */
  maxHeight?: number;
  /** Wrap children in a ScrollView (default true). */
  scroll?: boolean;
  children?: React.ReactNode;
  /** Accessible name when there is no title. */
  accessibilityLabel?: string;
  testID?: string;
};

/** Scrim behind floating layers (same values as the web dialog). */
const SCRIM = { light: 'rgba(0,0,0,0.32)', dark: 'rgba(0,0,0,0.6)' } as const;
const OPEN_EASING = Easing.bezier(...EASE_SHEET);
const CLOSE_EASING = Easing.bezier(...EASE_IN);
const SNAP_EASING = Easing.bezier(...EASE_OUT);
/** Vertical travel before a drag on the handle area takes over from taps. */
const MOVE_SLOP = 4;

/**
 * In-page bottom sheet for details over the current screen (WRK-25 FR-2…FR-6): slides up, the scrim
 * fades in, a drag on the grabber / title row past 110 pt (or a fling) closes it, a short drag snaps
 * back. Scrim tap, Android back and the VoiceOver escape gesture close it too. Reduce Motion: no slide.
 * For route-level sheets keep using `sheetOptions()` + `SheetContent`.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  headerRight,
  maxHeight = 0.8,
  scroll = true,
  children,
  accessibilityLabel,
  testID,
}: BottomSheetProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reduced = useReducedMotion();
  // 0 = open, windowHeight = off screen. The scrim follows it, so one value drives both.
  const [offset] = useState(() => new Animated.Value(windowHeight));
  // Keeps the Modal up while the sheet slides out after `visible` turned false.
  const [shown, setShown] = useState(false);
  const closing = useRef(false);
  const wasVisible = useRef(false);
  const latest = useRef({ onClose, reduced, windowHeight });

  useEffect(() => {
    latest.current = { onClose, reduced, windowHeight };
  });

  useEffect(() => {
    // Read the height through the ref: a rotation while open must not restart the slide.
    const height = latest.current.windowHeight;
    if (!visible) {
      if (!wasVisible.current) return;
      // Closed from outside: slide out, then drop the Modal. Already slid out by `close`: just drop it.
      const quick = closing.current || reduced;
      const leave = Animated.timing(offset, {
        toValue: height,
        duration: quick ? 0 : SHEET_CLOSE_MS,
        easing: CLOSE_EASING,
        useNativeDriver: true,
      });
      leave.start(() => {
        wasVisible.current = false;
        setShown(false);
      });
      return () => leave.stop();
    }
    wasVisible.current = true;
    closing.current = false;
    const frame = requestAnimationFrame(() => setShown(true));
    if (reduced) {
      offset.setValue(0);
      return () => cancelAnimationFrame(frame);
    }
    offset.setValue(height);
    const open = Animated.timing(offset, { toValue: 0, duration: SHEET_OPEN_MS, easing: OPEN_EASING, useNativeDriver: true });
    open.start();
    return () => {
      cancelAnimationFrame(frame);
      open.stop();
    };
  }, [offset, reduced, visible]);

  const [close] = useState(() => () => {
    if (closing.current) return;
    closing.current = true;
    const { onClose: done, reduced: still, windowHeight: h } = latest.current;
    if (still) {
      done();
      return;
    }
    Animated.timing(offset, { toValue: h, duration: SHEET_CLOSE_MS, easing: CLOSE_EASING, useNativeDriver: true }).start(
      () => latest.current.onClose(),
    );
  });

  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > MOVE_SLOP && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => offset.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > SHEET_DRAG_CLOSE_PX || g.vy > SHEET_FLING_VELOCITY) close();
        else snapBack(offset);
      },
      onPanResponderTerminate: () => snapBack(offset),
    }),
  );

  const scrimOpacity = offset.interpolate({ inputRange: [0, windowHeight], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <Modal visible={visible || shown} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <View style={styles.fill} testID={testID}>
        <Pressable
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onPress={close}
          style={StyleSheet.absoluteFill}>
          <Animated.View
            style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM[isDark ? 'dark' : 'light'], opacity: scrimOpacity }]}
          />
        </Pressable>
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={title ?? accessibilityLabel}
          onAccessibilityEscape={close}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              maxHeight: windowHeight * maxHeight,
              paddingBottom: insets.bottom + spacing.lg,
              transform: [{ translateY: offset }],
            },
          ]}>
          <View {...pan.panHandlers} style={styles.handleArea}>
            <View style={[styles.grabber, { backgroundColor: colors.separatorStrong }]} />
            {title || headerRight ? (
              <View style={styles.header}>
                {title ? (
                  <Text variant="title" accessibilityRole="header" style={styles.title}>
                    {title}
                  </Text>
                ) : (
                  <View style={styles.title} />
                )}
                {headerRight}
              </View>
            ) : null}
          </View>
          {scroll ? (
            <ScrollView style={styles.shrink} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.shrink, styles.body]}>{children}</View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

/** A short drag springs the sheet back to fully open. */
function snapBack(offset: Animated.Value) {
  Animated.timing(offset, { toValue: 0, duration: SHEET_SNAP_MS, easing: SNAP_EASING, useNativeDriver: true }).start();
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radii.group,
    borderTopRightRadius: radii.group,
    overflow: 'hidden',
  },
  handleArea: { paddingTop: spacing.sm, paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm, gap: spacing.md },
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, opacity: 0.6 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  title: { flex: 1 },
  shrink: { flexShrink: 1 },
  body: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, gap: spacing.lg },
});
