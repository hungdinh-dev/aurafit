import { useEffect, useRef, useState } from 'react';
import { PanResponder, Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { MIN_TOUCH } from '@/ui';

/** Finger travel (pt) before a press on the handle becomes a drag; less is a tap. */
const DRAG_SLOP = 6;

export type DragHandleProps = {
  /** Dot colour (decorative: the row says what it moves). */
  color: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
  /** The finger moved past the slop: the drag starts. */
  onDragStart: () => void;
  /** Vertical travel since the press, in pt. */
  onDragMove: (dy: number) => void;
  /** `drop`: released (true) or taken over by the system (false). */
  onDragEnd: (drop: boolean) => void;
  /** Pressed and let go without moving (and the screen-reader activate action). */
  onTap: () => void;
};

/**
 * Six-dot grip at the start of a meal item (NUT-22). Drag it onto another meal of the card, or
 * tap it to pick one – the same move either way, so it also works with VoiceOver and a keyboard-
 * less mouse click. Uses the responder system (as `DayStrip`), which React Native Web drives from
 * mouse and touch; on web `touch-action: none` keeps the page from scrolling under the finger.
 */
export function DragHandle({ color, accessibilityLabel, accessibilityHint, onDragStart, onDragMove, onDragEnd, onTap }: DragHandleProps) {
  // The responder is created once; it reads the latest callbacks through a ref (as DayStrip).
  const latest = useRef<Callbacks>({ onDragStart, onDragMove, onDragEnd, onTap });
  useEffect(() => {
    latest.current = { onDragStart, onDragMove, onDragEnd, onTap };
  });
  const [calls] = useState<Callbacks>(() => ({
    onDragStart: () => latest.current.onDragStart(),
    onDragMove: (dy) => latest.current.onDragMove(dy),
    onDragEnd: (drop) => latest.current.onDragEnd(drop),
    onTap: () => latest.current.onTap(),
  }));
  const [responder] = useState(() => createResponder(calls));

  return (
    <View
      {...responder.panHandlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate') onTap();
      }}
      hitSlop={{ left: 12, right: 4 }}
      style={[styles.hit, Platform.OS === 'web' ? webStyle : null]}>
      <View style={styles.grid} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[0, 1, 2].map((r) => (
          <View key={r} style={styles.row}>
            <View style={[styles.dot, { backgroundColor: color }]} />
            <View style={[styles.dot, { backgroundColor: color }]} />
          </View>
        ))}
      </View>
    </View>
  );
}

type Callbacks = Pick<DragHandleProps, 'onDragStart' | 'onDragMove' | 'onDragEnd' | 'onTap'>;

function createResponder(cb: Callbacks) {
  let dragging = false;
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    // Keep the gesture once it is ours: the list must not scroll away mid-drag.
    onPanResponderTerminationRequest: () => !dragging,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => {
      dragging = false;
    },
    onPanResponderMove: (_, g) => {
      if (!dragging) {
        if (Math.abs(g.dx) + Math.abs(g.dy) < DRAG_SLOP) return;
        dragging = true;
        cb.onDragStart();
      }
      cb.onDragMove(g.dy);
    },
    onPanResponderRelease: () => {
      if (dragging) cb.onDragEnd(true);
      else cb.onTap();
      dragging = false;
    },
    onPanResponderTerminate: () => {
      if (dragging) cb.onDragEnd(false);
      dragging = false;
    },
  });
}

const webStyle = { touchAction: 'none', userSelect: 'none', cursor: 'grab' } as unknown as ViewStyle;

const DOT = 4;

const styles = StyleSheet.create({
  hit: { width: 28, minHeight: MIN_TOUCH, alignSelf: 'stretch', alignItems: 'flex-start', justifyContent: 'center' },
  grid: { gap: 3 },
  row: { flexDirection: 'row', gap: 3 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
});
