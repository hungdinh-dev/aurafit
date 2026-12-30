/**
 * Shared controller of the snapping scroll pickers (UI-04). `SnapScroller.tsx` (native: snapToInterval)
 * and `SnapScroller.web.tsx` (CSS scroll-snap) only differ in the ScrollView props; the index logic is
 * here:
 * - a user scroll reports every detent it crosses (`onIndexChange` + a selection haptic), so the value
 *   and the CTA follow the finger;
 * - a value changed from outside (± button, tap on an item, typed value) scrolls there, animated,
 *   without reporting the values it passes;
 * - when the scroll settles, the position is snapped onto the item and, if the parent refused the
 *   value (clamped), scrolled back to the value it kept;
 * - items that repeat (`period`, a wheel that goes round) rest in the middle lap, so there is always
 *   room to go on in both directions. The jump there shows the same items and is not seen.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance, StyleProp, ViewStyle } from 'react-native';

import { haptics } from './haptics';
import { indexToOffset, middleLap, offsetToIndex } from './pickerMath';

export type SnapScrollerProps = {
  horizontal?: boolean;
  /** Number of items. */
  count: number;
  /** Size of one item along the scroll axis (one detent). */
  itemSize: number;
  /** Size of the visible window along the scroll axis (its centre is the selection line). */
  viewport: number;
  /** Size across the scroll axis. */
  cross: number;
  /** Selected item (controlled). */
  index: number;
  /** The items repeat after this many; `count` is a whole number of laps. */
  period?: number;
  /** Called for every detent the user scrolls over, and once more when the scroll settles. */
  onIndexChange: (index: number) => void;
  renderItem: (index: number) => ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Time without scroll events after which a scroll counts as settled. */
const SETTLE_MS = 140;

export function useSnapScroll({
  horizontal = false,
  count,
  itemSize,
  viewport,
  index,
  period,
  onIndexChange,
  animateJumps = true,
}: Pick<SnapScrollerProps, 'horizontal' | 'count' | 'itemSize' | 'viewport' | 'index' | 'period' | 'onIndexChange'> & {
  /**
   * Animate scrolls the picker makes itself (± button, tap, typed value). Off on web: a smooth
   * scrollTo inside a CSS scroll-snap container is re-snapped by the browser mid-way, which made a
   * tap on "10" bounce back to "12" and fast ± taps lose a step.
   */
  animateJumps?: boolean;
}) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  /** Index under the centre line right now. */
  const posIndex = useRef(index);
  const lastOffset = useRef(indexToOffset(index, itemSize));
  /** Latest controlled index (props lag the scroll by a render). */
  const indexRef = useRef(index);
  /** Index a programmatic scroll is heading to; its scroll events are not reported. */
  const target = useRef<number | null>(null);
  const positioned = useRef(false);
  /** A finger rests on it: no jump to the middle lap under it. */
  const held = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fixTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = viewport > 0 && itemSize > 0 && count > 0;

  const scrollToIndex = (i: number, animated: boolean) => {
    const offset = indexToOffset(i, itemSize);
    target.current = animated ? i : null;
    if (!animated) {
      posIndex.current = i;
      lastOffset.current = offset;
    }
    scrollRef.current?.scrollTo(horizontal ? { x: offset, y: 0, animated } : { x: 0, y: offset, animated });
  };

  useEffect(() => {
    indexRef.current = index;
    if (!ready) return;
    if (!positioned.current) {
      positioned.current = true;
      scrollToIndex(index, false);
      return;
    }
    if (index !== posIndex.current && target.current !== index) scrollToIndex(index, animateJumps);
    // scrollToIndex only reads refs and props already listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, ready, itemSize, viewport]);

  useEffect(
    () => () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      if (fixTimer.current) clearTimeout(fixTimer.current);
    },
    []
  );

  const settle = () => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = null;
    target.current = null;
    const at = posIndex.current;
    const i = period && !held.current ? middleLap(at, period, count / period) : at;
    if (i !== at) scrollToIndex(i, false);
    if (i !== indexRef.current) onIndexChange(i);
    // Rest exactly on the item (web without snap support, a drag released between two items).
    if (Math.abs(lastOffset.current - indexToOffset(i, itemSize)) > 2) scrollToIndex(i, animateJumps);
    // The parent may have refused the value (clamped range): go back to the value it kept.
    if (fixTimer.current) clearTimeout(fixTimer.current);
    fixTimer.current = setTimeout(() => {
      if (target.current === null && indexRef.current !== posIndex.current) scrollToIndex(indexRef.current, animateJumps);
    }, 60);
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset } = e.nativeEvent;
    const offset = horizontal ? contentOffset.x : contentOffset.y;
    lastOffset.current = offset;
    const i = offsetToIndex(offset, itemSize, count);
    const prev = posIndex.current;
    posIndex.current = i;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(settle, SETTLE_MS);
    if (target.current !== null) return;
    if (i !== prev) {
      haptics.selection();
      if (i !== indexRef.current) onIndexChange(i);
    }
  };

  /** The user took over (drag, touch, wheel): stop ignoring scroll events. */
  const onUserStart = () => {
    target.current = null;
  };

  const onHold = (down: boolean) => {
    held.current = down;
  };

  return { scrollRef, onScroll, onUserStart, onHold, settle, ready };
}
