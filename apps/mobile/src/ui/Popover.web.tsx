/**
 * Web build of `Popover`: portalled into #root like `BottomSheet`, so it covers the tab bar and stays
 * inside the 480-px desktop column. `role="dialog"`: focus moves in, the rest of the page is `inert`,
 * Esc or a click outside closes, focus returns to the button. Reduced motion: no fade.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type HostInstance, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeOutsideInert } from './BottomSheet.web';
import { cssBezier, EASE_OUT } from './motionTokens';
import type { PopoverProps } from './Popover';
import { POPOVER_GAP, POPOVER_MARGIN, POPOVER_WIDTH, PopoverCard } from './PopoverCard';
import { prefersReducedMotionNow } from './reducedMotion';

export type { PopoverProps };

const OPEN_MS = 180;
const CLOSE_MS = 120;

// react-dom has no type declarations in this project (no @types/react-dom); this file only runs on web.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ReactDOM = require('react-dom') as { createPortal(children: ReactNode, container: Element): ReactNode };

export function Popover(props: PopoverProps) {
  // In the DOM while open and while fading out after `visible` turned false.
  const [shown, setShown] = useState(false);
  if (props.visible && !shown) setShown(true);
  if (!shown || typeof document === 'undefined') return null;
  const host = document.getElementById('root') ?? document.body;
  return ReactDOM.createPortal(
    <PopoverView {...props} hostTop={host.getBoundingClientRect().top} onGone={() => setShown(false)} />,
    host,
  );
}

type PopoverViewProps = PopoverProps & { hostTop: number; onGone: () => void };

function PopoverView({ visible, onClose, anchorBottom, accessibilityLabel, children, hostTop, onGone }: PopoverViewProps) {
  const insets = useSafeAreaInsets();
  const [animate] = useState(() => !prefersReducedMotionNow());
  const overlayRef = useRef<HostInstance>(null);
  const cardRef = useRef<HostInstance>(null);
  const latest = useRef({ onClose, onGone });
  useEffect(() => {
    latest.current = { onClose, onGone };
  });

  useEffect(() => {
    if (visible) return;
    const timer = setTimeout(() => latest.current.onGone(), animate ? CLOSE_MS : 0);
    return () => clearTimeout(timer);
  }, [visible, animate]);

  useEffect(() => {
    const overlay = overlayRef.current as unknown as HTMLElement | null;
    const card = cardRef.current as unknown as HTMLElement | null;
    if (!visible || !overlay || !card) return;
    const returnFocus = document.activeElement;
    const restoreOutside = makeOutsideInert(overlay);
    card.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      latest.current.onClose();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      restoreOutside();
      if (returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
    };
  }, [visible]);

  return (
    <View ref={overlayRef} style={[styles.overlay, visible ? null : styles.leaving, visible || !animate ? null : styles.fadeOut]}>
      {/* Mouse/touch only (keyboard: Esc). RNW Pressable defaults to tabIndex 0, so opt out explicitly. */}
      <Pressable aria-hidden focusable={false} tabIndex={-1} onPress={onClose} style={StyleSheet.absoluteFill} />
      <View
        pointerEvents="box-none"
        style={[styles.place, { top: anchorBottom - hostTop + POPOVER_GAP, bottom: insets.bottom + POPOVER_MARGIN }]}>
        <View
          ref={cardRef}
          role="dialog"
          aria-modal
          aria-label={accessibilityLabel}
          tabIndex={-1}
          style={[styles.card, animate ? styles.popIn : null]}>
          <PopoverCard>{children}</PopoverCard>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'fixed', top: 0, right: 0, bottom: 0, left: 0, zIndex: 900 } as unknown as ViewStyle,
  // Taps already reach the page while the card fades.
  leaving: { opacity: 0, pointerEvents: 'none' },
  fadeOut: { transitionProperty: 'opacity', transitionDuration: `${CLOSE_MS}ms` } as unknown as ViewStyle,
  place: { position: 'absolute', left: POPOVER_MARGIN, right: POPOVER_MARGIN, alignItems: 'flex-end' },
  // No wider than the visible card: a tap beside it must reach the backdrop.
  card: { width: '100%', maxWidth: POPOVER_WIDTH, flexShrink: 1, outlineWidth: 0 },
  popIn: {
    transformOrigin: 'top right',
    // Keyframe transforms must be strings: react-native-web drops the array form inside keyframes.
    animationKeyframes: [{ '0%': { opacity: 0, transform: 'scale(0.94)' }, '100%': { opacity: 1, transform: 'scale(1)' } }],
    animationDuration: `${OPEN_MS}ms`,
    animationTimingFunction: cssBezier(EASE_OUT),
    animationFillMode: 'backwards',
  } as unknown as ViewStyle,
});
