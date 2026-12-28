/**
 * Web build of `BottomSheet`:
 * - portalled into #root, so it covers the tab bar and stays inside the 480-px desktop column
 *   (public/index.html makes #root the containing block for fixed layers);
 * - opens with CSS keyframes; drag, snap-back and close write the transform straight to the DOM node,
 *   so moving the sheet never re-renders its content;
 * - `role="dialog"`, `aria-modal`, labelled by the title; focus moves in, the rest of the page is
 *   `inert`, Esc closes, focus returns to the trigger; reduced motion: no slide.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type HostInstance, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { BottomSheetProps } from './BottomSheet';
import {
  cssBezier,
  EASE_IN,
  EASE_OUT,
  EASE_SHEET,
  SHEET_CLOSE_MS,
  SHEET_DRAG_CLOSE_PX,
  SHEET_FLING_VELOCITY,
  SHEET_OPEN_MS,
  SHEET_SNAP_MS,
} from './motionTokens';
import { prefersReducedMotionNow } from './reducedMotion';
import { Text } from './Text';
import { radii, spacing } from './theme';
import { useTheme } from './useTheme';

export type { BottomSheetProps };

const SCRIM = { light: 'rgba(0,0,0,0.32)', dark: 'rgba(0,0,0,0.6)' } as const;
const MOVE_SLOP = 4;

// react-dom has no type declarations in this project (no @types/react-dom); this file only runs on web.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ReactDOM = require('react-dom') as { createPortal(children: ReactNode, container: Element): ReactNode };

export function BottomSheet(props: BottomSheetProps) {
  // In the DOM while open and while sliding out after `visible` turned false.
  const [shown, setShown] = useState(false);
  const [wasVisible, setWasVisible] = useState(false);
  // A fresh SheetView per opening, so reopening during the slide-out starts clean.
  const [openId, setOpenId] = useState(0);
  if (props.visible !== wasVisible) {
    setWasVisible(props.visible);
    if (props.visible) {
      setOpenId(openId + 1);
      setShown(true);
    }
  }
  if (!shown || typeof document === 'undefined') return null;
  const host = document.getElementById('root') ?? document.body;
  return ReactDOM.createPortal(
    <SheetView key={openId} {...props} leaving={!props.visible} onGone={() => setShown(false)} />,
    host,
  );
}

type SheetViewProps = BottomSheetProps & {
  /** `visible` went false: slide out, then `onGone`. */
  leaving: boolean;
  onGone: () => void;
};

type Drag = { pointerId: number; startY: number; lastY: number; lastT: number; velocity: number; moved: boolean };

function SheetView({
  leaving,
  onGone,
  onClose,
  title,
  headerRight,
  maxHeight = 0.8,
  scroll = true,
  children,
  accessibilityLabel,
  testID,
}: SheetViewProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const titleId = useId();
  const [animate] = useState(() => !prefersReducedMotionNow());
  const overlayRef = useRef<HostInstance>(null);
  const sheetRef = useRef<HostInstance>(null);
  const scrimRef = useRef<HostInstance>(null);
  const closing = useRef(false);
  // Ends the drag in progress: removes its window listeners.
  const endDrag = useRef<(() => void) | null>(null);
  // Captured during the first render, before focus moves into the sheet.
  const [returnFocus] = useState(() => (typeof document === 'undefined' ? null : document.activeElement));
  const latest = useRef({ onClose, onGone });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    latest.current = { onClose, onGone };
  });
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      endDrag.current?.();
    },
    [],
  );

  /** Slides the sheet down and fades the scrim, then runs `after` (at once with reduced motion). */
  const [slideOut] = useState(() => (after: () => void) => {
    const sheet = asElement(sheetRef.current);
    const scrim = asElement(scrimRef.current);
    if (!animate || !sheet) {
      after();
      return;
    }
    const transition = `${SHEET_CLOSE_MS}ms ${cssBezier(EASE_IN)}`;
    sheet.style.animation = 'none';
    sheet.style.transition = `transform ${transition}`;
    sheet.style.transform = 'translateY(100%)';
    if (scrim) {
      scrim.style.animation = 'none';
      scrim.style.transition = `opacity ${transition}`;
      scrim.style.opacity = '0';
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(after, SHEET_CLOSE_MS);
  });

  /** Scrim tap, drag, Esc: slide out, then tell the parent. */
  const [close] = useState(() => () => {
    if (closing.current) return;
    closing.current = true;
    slideOut(() => latest.current.onClose());
  });

  // Closed from outside (a close button set `visible` false): slide out unless `close` already did.
  useEffect(() => {
    if (!leaving) return;
    if (closing.current) {
      latest.current.onGone();
      return;
    }
    closing.current = true;
    slideOut(() => latest.current.onGone());
  }, [leaving, slideOut]);

  useEffect(() => {
    const overlay = asElement(overlayRef.current);
    const sheet = asElement(sheetRef.current);
    if (!overlay || !sheet) return;
    const restoreOutside = makeOutsideInert(overlay);
    sheet.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      restoreOutside();
      if (returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
    };
  }, [close, returnFocus]);

  const setOffset = (px: number, transition: string | null) => {
    const sheet = asElement(sheetRef.current);
    const scrim = asElement(scrimRef.current);
    if (!sheet) return;
    sheet.style.animation = 'none';
    sheet.style.transition = transition ? `transform ${transition}` : 'none';
    sheet.style.transform = `translateY(${px}px)`;
    if (scrim) {
      const height = sheet.getBoundingClientRect().height || 1;
      scrim.style.animation = 'none';
      scrim.style.transition = transition ? `opacity ${transition}` : 'none';
      scrim.style.opacity = String(Math.max(0, 1 - px / height));
    }
  };

  // The press starts on the handle, then the window follows the pointer: a quick flick leaves the
  // ~40 pt handle within one frame, before the handle would see a move. No pointer capture, so a
  // tap on a header button (close) still clicks that button.
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0 || closing.current) return;
      endDrag.current?.();
      const d: Drag = { pointerId: e.pointerId, startY: e.clientY, lastY: e.clientY, lastT: e.timeStamp, velocity: 0, moved: false };
      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== d.pointerId) return;
        const dy = ev.clientY - d.startY;
        if (!d.moved) {
          if (dy <= MOVE_SLOP) return;
          d.moved = true;
        }
        const dt = Math.max(1, ev.timeStamp - d.lastT);
        d.velocity = (ev.clientY - d.lastY) / dt;
        d.lastY = ev.clientY;
        d.lastT = ev.timeStamp;
        setOffset(Math.max(0, dy), null);
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== d.pointerId) return;
        endDrag.current?.();
        if (!d.moved) return;
        const dy = ev.clientY - d.startY;
        if (dy > SHEET_DRAG_CLOSE_PX || d.velocity > SHEET_FLING_VELOCITY) close();
        else setOffset(0, `${SHEET_SNAP_MS}ms ${cssBezier(EASE_OUT)}`);
      };
      const onCancel = (ev: PointerEvent) => {
        if (ev.pointerId !== d.pointerId) return;
        endDrag.current?.();
        if (d.moved) setOffset(0, `${SHEET_SNAP_MS}ms ${cssBezier(EASE_OUT)}`);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      endDrag.current = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        endDrag.current = null;
      };
    },
  };

  return (
    <View ref={overlayRef} testID={testID} style={styles.overlay}>
      {/* Mouse/touch only (keyboard: Esc). RNW Pressable defaults to tabIndex 0, so opt out explicitly. */}
      <Pressable aria-hidden focusable={false} tabIndex={-1} onPress={close} style={StyleSheet.absoluteFill}>
        <View
          ref={scrimRef}
          style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM[isDark ? 'dark' : 'light'] }, animate ? styles.scrimIn : null]}
        />
      </Pressable>
      <View
        ref={sheetRef}
        role="dialog"
        aria-modal
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : accessibilityLabel}
        tabIndex={-1}
        style={[
          styles.sheet,
          {
            backgroundColor: colors.surface,
            maxHeight: `${Math.round(maxHeight * 100)}%`,
            paddingBottom: insets.bottom + spacing.lg,
          },
          animate ? styles.sheetIn : null,
        ]}>
        <View {...(handlers as object)} style={styles.handleArea}>
          <View style={[styles.grabber, { backgroundColor: colors.separatorStrong }]} />
          {title || headerRight ? (
            <View style={styles.header}>
              {title ? (
                <Text id={titleId} variant="title" role="heading" aria-level={2} style={styles.title}>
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
      </View>
    </View>
  );
}

function asElement(ref: unknown): HTMLElement | null {
  return typeof HTMLElement !== 'undefined' && ref instanceof HTMLElement ? ref : null;
}

/**
 * Makes everything outside `node` inert (no focus, no clicks, hidden from screen readers):
 * every sibling of `node` and of each of its ancestors up to <body>. Returns the undo.
 * (Same rule as the web dialog; also used by `Popover`.)
 */
export function makeOutsideInert(node: HTMLElement): () => void {
  const changed: Element[] = [];
  for (let el: HTMLElement = node; el.parentElement && el !== document.body; el = el.parentElement) {
    for (const sibling of Array.from(el.parentElement.children)) {
      if (sibling === el || sibling.hasAttribute('inert')) continue;
      if (sibling.tagName === 'SCRIPT' || sibling.tagName === 'STYLE' || sibling.tagName === 'LINK') continue;
      sibling.setAttribute('inert', '');
      changed.push(sibling);
    }
  }
  return () => {
    for (const el of changed) el.removeAttribute('inert');
  };
}

// `backwards`: the start frame holds before the animation; afterwards the inline transform (drag) applies.
const styles = StyleSheet.create({
  overlay: {
    position: 'fixed',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 900,
    justifyContent: 'flex-end',
  } as unknown as ViewStyle,
  scrimIn: {
    animationKeyframes: [{ '0%': { opacity: 0 }, '100%': { opacity: 1 } }],
    animationDuration: `${SHEET_OPEN_MS}ms`,
    animationTimingFunction: cssBezier(EASE_SHEET),
    animationFillMode: 'backwards',
  } as unknown as ViewStyle,
  sheet: {
    borderTopLeftRadius: radii.group,
    borderTopRightRadius: radii.group,
    overflow: 'hidden',
    outlineWidth: 0,
  },
  sheetIn: {
    // Keyframe transforms must be strings: react-native-web drops the array form inside keyframes.
    animationKeyframes: [{ '0%': { transform: 'translateY(100%)' }, '100%': { transform: 'translateY(0)' } }],
    animationDuration: `${SHEET_OPEN_MS}ms`,
    animationTimingFunction: cssBezier(EASE_SHEET),
    animationFillMode: 'backwards',
  } as unknown as ViewStyle,
  handleArea: {
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.sm,
    gap: spacing.md,
    touchAction: 'none',
    userSelect: 'none',
    cursor: 'grab',
  } as unknown as ViewStyle,
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, opacity: 0.6 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  title: { flex: 1 },
  shrink: { flexShrink: 1 },
  body: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, gap: spacing.lg },
});
