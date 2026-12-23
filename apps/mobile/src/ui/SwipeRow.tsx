/**
 * Swipe a row to the left to uncover one action (iOS Mail "Delete"; NUT-25, canvas 61e). The swipe
 * alone does nothing: the button has to be pressed. React Native's PanResponder + Animated, so one
 * file runs on iOS, Android and web (touch and mouse) without Gesture Handler in the web bundle.
 *
 * Controlled: the parent keeps which row is `open`, so opening one closes the others. Swipes are
 * invisible to screen readers and keyboards – always offer the action another way too.
 */
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type HostInstance,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { haptics } from './haptics';
import { EASE_OUT } from './motionTokens';
import { useReducedMotion } from './reducedMotion';
import { isSwipe, swipeOffset, swipeStaysOpen } from './swipe';
import { SymbolIcon, type SFSymbol } from './Symbol';
import { Text } from './Text';
import { readableTextOn } from './theme';
import { useTheme } from './useTheme';

const IS_WEB = Platform.OS === 'web';
const SETTLE_MS = 200;
const SETTLE_EASING = Easing.bezier(...EASE_OUT);
/** A click this soon after a drag is the end of the drag, not a tap (web, mouse). */
const CLICK_GUARD_MS = 80;

export type SwipeRowProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Text on the button, already translated ("Xoá"). */
  actionLabel: string;
  /** Accessible name of the button ("Xoá Trứng gà"). */
  actionA11yLabel: string;
  actionIcon?: SFSymbol;
  onAction: () => void;
  /** Width of the button (default 88). */
  actionWidth?: number;
  /** Row colour while it slides over the button (default `colors.surface`). */
  background?: string;
  /** No swipe (signed out, or while saving). */
  disabled?: boolean;
  onLayout?: (e: LayoutChangeEvent) => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

export function SwipeRow({
  open,
  onOpenChange,
  actionLabel,
  actionA11yLabel,
  actionIcon,
  onAction,
  actionWidth = 88,
  background,
  disabled = false,
  onLayout,
  style,
  children,
}: SwipeRowProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  // Same rule as the filled destructive Button: text that reads on this theme's red.
  const onAct = readableTextOn(colors.destructive);
  const [x] = useState(() => new Animated.Value(open ? -actionWidth : 0));
  // The button is only drawn while some of it can show, so its red never bleeds through a closed row.
  const [dragging, setDragging] = useState(false);
  const [settling, setSettling] = useState(false);
  const showAction = open || dragging || settling;
  const latest = useRef({ open, onOpenChange, actionWidth, disabled, reduced });
  const dragEndedAt = useRef(0);
  const surface = useRef<HostInstance>(null);

  useEffect(() => {
    latest.current = { open, onOpenChange, actionWidth, disabled, reduced };
  });

  const [settle] = useState(() => (toOpen: boolean) => {
    const toValue = toOpen ? -latest.current.actionWidth : 0;
    setSettling(true);
    Animated.timing(x, {
      toValue,
      duration: latest.current.reduced ? 0 : SETTLE_MS,
      easing: SETTLE_EASING,
      useNativeDriver: !IS_WEB,
    }).start(({ finished }) => {
      if (finished) setSettling(false);
    });
  });

  // Opened or closed by the parent (another row was swiped, the question was answered).
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    settle(open);
  }, [open, settle]);

  const [gesture] = useState(() => {
    let startOpen = false;
    const finish = (stay: boolean) => {
      dragEndedAt.current = Date.now();
      setDragging(false);
      wasOpen.current = stay;
      settle(stay);
      if (stay === startOpen) return;
      if (stay) haptics.selection();
      latest.current.onOpenChange(stay);
    };
    return {
      takes: (dx: number, dy: number) => !latest.current.disabled && isSwipe(dx, dy) && (dx < 0 || latest.current.open),
      start: () => {
        startOpen = latest.current.open;
        setDragging(true);
      },
      move: (dx: number) => x.setValue(swipeOffset(startOpen, dx, latest.current.actionWidth)),
      release: (dx: number, vx: number) => finish(swipeStaysOpen(startOpen, dx, vx, latest.current.actionWidth)),
      cancel: () => finish(startOpen),
    };
  });
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => gesture.takes(g.dx, g.dy),
      // Once the swipe is ours the page must not scroll it away.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => gesture.start(),
      onPanResponderMove: (_, g) => gesture.move(g.dx),
      onPanResponderRelease: (_, g) => gesture.release(g.dx, g.vx),
      onPanResponderTerminate: () => gesture.cancel(),
    }),
  );

  // Web: letting go of the mouse also clicks what is under it, which would open the row.
  useEffect(() => {
    if (!IS_WEB) return;
    const node = surface.current as unknown as HTMLElement | null;
    if (!node?.addEventListener) return;
    const block = (e: Event) => {
      if (Date.now() - dragEndedAt.current > CLICK_GUARD_MS) return;
      e.stopPropagation();
      e.preventDefault();
    };
    node.addEventListener('click', block, true);
    return () => node.removeEventListener('click', block, true);
  }, []);

  return (
    <View ref={surface} onLayout={onLayout} style={[styles.clip, style]}>
      {showAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionA11yLabel}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'yes' : 'no-hide-descendants'}
          disabled={!open || disabled}
          onPress={onAction}
          style={({ pressed }) => [
            styles.action,
            { width: actionWidth, backgroundColor: colors.destructive, opacity: pressed ? 0.8 : 1 },
          ]}>
          {actionIcon ? <SymbolIcon name={actionIcon} size={18} color={onAct} weight="semibold" /> : null}
          <Text variant="footnote" weight="600" color={onAct}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
      <Animated.View
        {...pan.panHandlers}
        style={[
          { transform: [{ translateX: x }] },
          showAction ? { backgroundColor: background ?? colors.surface } : null,
          IS_WEB ? webStyle : null,
        ]}>
        {children}
        {open ? (
          // An open row does not open the dish: the first tap closes it (as in iOS lists).
          <Pressable
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            aria-hidden
            focusable={false}
            onPress={() => onOpenChange(false)}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

// Sideways moves reach the row, up/down stays with the browser's scroll.
const webStyle = { touchAction: 'pan-y', userSelect: 'none' } as unknown as ViewStyle;

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  action: { position: 'absolute', top: 0, bottom: 0, right: 0, alignItems: 'center', justifyContent: 'center', gap: 2 },
});
