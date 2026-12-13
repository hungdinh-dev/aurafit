import { useRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type KeyDownEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { haptics } from './haptics';
import { MIN_TOUCH } from './theme';
import { useTheme } from './useTheme';

export type RangeSliderProps = {
  min: number;
  max: number;
  /** Values snap to `min + k × step`; the thumbs stay at least one step apart. */
  step: number;
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  /** Muted look (e.g. its filter is off). Still works: moving it is how a row gets turned on. */
  dimmed?: boolean;
  disabled?: boolean;
  /** Accessible names of the two thumbs (already translated), e.g. "Minimum calories". */
  lowLabel: string;
  highLabel: string;
  /** Spoken / aria value text of a thumb, e.g. `(v) => '200 kcal'`. */
  formatValue?: (value: number) => string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

type Thumb = 'low' | 'high';
type Pair = { low: number; high: number };
type Drag = Pair & { thumb: Thumb | null; startValue: number; startX: number };

/** Visible thumb; each sits in a 44-pt hit / accessibility box. */
const THUMB = 28;
const HIT = MIN_TOUCH;
const TRACK = 4;
/** The thumbs' centres travel between these insets, so their boxes stay inside the slider. */
const INSET = HIT / 2;
/** Thumb colour: white in both themes (iOS sliders and switches). */
const KNOB = '#FFFFFF';
/** Keyboard: Page Up / Page Down move this many steps. */
const PAGE_STEPS = 10;
const IS_WEB = Platform.OS === 'web';

/** Decimals of a step (0.5 → 1), to keep `min + k × step` free of float noise. */
function decimalsOf(step: number): number {
  const text = String(step);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

function snap(value: number, min: number, max: number, step: number): number {
  const k = Math.round((value - min) / step);
  const v = Math.min(max, Math.max(min, min + k * step));
  return Number(v.toFixed(decimalsOf(step)));
}

/**
 * Two-thumb range slider (nutrient filters): drag a thumb, or press the track to bring the nearest
 * thumb there and keep dragging. Values snap to `step`; the thumbs cannot cross. Built on the
 * responder system + `onLayout`, so the same code runs on iOS, Android and react-native-web.
 * Each thumb is an `adjustable` element (VoiceOver swipe up/down, TalkBack volume keys, web
 * `role="slider"` with arrow / Page / Home / End keys).
 */
export function RangeSlider({
  min,
  max,
  step,
  low,
  high,
  onChange,
  dimmed = false,
  disabled = false,
  lowLabel,
  highLabel,
  formatValue,
  style,
  testID,
}: RangeSliderProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState<Thumb | null>(null);
  const span = Math.max(step, max - min);
  const travel = Math.max(0, width - 2 * INSET);
  const xOf = (value: number) => INSET + ((Math.min(max, Math.max(min, value)) - min) / span) * travel;

  // The drag in progress: which thumb, where it started, and the live pair (props lag a frame).
  const drag = useRef<Drag | null>(null);

  /** Moves one thumb within its bounds; reports the pair when it changed. */
  const apply = (thumb: Thumb, raw: number, pair: Pair): Pair => {
    const v = snap(raw, min, max, step);
    const places = decimalsOf(step);
    const next =
      thumb === 'low'
        ? { low: Math.max(min, Math.min(v, Number((pair.high - step).toFixed(places)))), high: pair.high }
        : { low: pair.low, high: Math.min(max, Math.max(v, Number((pair.low + step).toFixed(places)))) };
    if (next.low === pair.low && next.high === pair.high) return pair;
    onChange(next.low, next.high);
    return next;
  };

  // Plain responder props (not PanResponder): the handlers see the current props on every event.
  const onGrant = (e: GestureResponderEvent) => {
    const { locationX: x, pageX } = e.nativeEvent;
    const valueAt = min + Math.min(1, Math.max(0, (x - INSET) / Math.max(1, travel))) * span;
    const lowX = xOf(low);
    const highX = xOf(high);
    const dLow = Math.abs(x - lowX);
    const dHigh = Math.abs(x - highX);
    const pair = { low, high };
    haptics.selection();
    // Thumbs on top of each other: the first move's direction picks one.
    if (highX - lowX < THUMB && x >= lowX - HIT / 2 && x <= highX + HIT / 2) {
      drag.current = { thumb: null, startValue: 0, startX: pageX, ...pair };
      return;
    }
    const thumb: Thumb = x <= lowX ? 'low' : x >= highX ? 'high' : dLow <= dHigh ? 'low' : 'high';
    const onThumb = (thumb === 'low' ? dLow : dHigh) <= HIT / 2;
    // A press on the track brings the thumb there; a press on a thumb does not make it jump.
    const next = onThumb ? pair : apply(thumb, valueAt, pair);
    drag.current = { thumb, startValue: thumb === 'low' ? next.low : next.high, startX: pageX, ...next };
  };
  const onMove = (e: GestureResponderEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.nativeEvent.pageX - d.startX;
    if (!d.thumb) {
      if (Math.abs(dx) < 2) return;
      d.thumb = dx > 0 ? 'high' : 'low';
      d.startValue = d.thumb === 'low' ? d.low : d.high;
    }
    const next = apply(d.thumb, d.startValue + (dx / Math.max(1, travel)) * span, d);
    d.low = next.low;
    d.high = next.high;
  };
  const onEnd = () => {
    drag.current = null;
  };

  const nudge = (thumb: Thumb, steps: number) => {
    if (disabled) return;
    const value = thumb === 'low' ? low : high;
    apply(thumb, value + steps * step, { low, high });
  };

  const onAction = (thumb: Thumb) => (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') nudge(thumb, 1);
    else if (e.nativeEvent.actionName === 'decrement') nudge(thumb, -1);
  };

  // React Native Web passes the DOM keyboard event; `nativeEvent.key` is the same on every platform.
  const onKeyDown = (thumb: Thumb) => (e: KeyDownEvent) => {
    const { key } = e.nativeEvent;
    const bounds = thumb === 'low' ? { from: min, to: high } : { from: low, to: max };
    const moves: Record<string, () => void> = {
      ArrowRight: () => nudge(thumb, 1),
      ArrowUp: () => nudge(thumb, 1),
      ArrowLeft: () => nudge(thumb, -1),
      ArrowDown: () => nudge(thumb, -1),
      PageUp: () => nudge(thumb, PAGE_STEPS),
      PageDown: () => nudge(thumb, -PAGE_STEPS),
      Home: () => apply(thumb, bounds.from, { low, high }),
      End: () => apply(thumb, bounds.to, { low, high }),
    };
    const move = moves[key];
    if (!move || disabled) return;
    e.preventDefault();
    move();
  };

  const fill = dimmed || disabled ? colors.separatorStrong : colors.tint;
  const thumbs: { thumb: Thumb; value: number; label: string }[] = [
    { thumb: 'low', value: low, label: lowLabel },
    { thumb: 'high', value: high, label: highLabel },
  ];

  return (
    <View
      testID={testID}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.root, { opacity: disabled ? 0.4 : dimmed ? 0.55 : 1 }, style]}>
      <View style={[styles.track, { backgroundColor: colors.fill }]} />
      <View style={[styles.fill, { left: xOf(low), width: Math.max(0, xOf(high) - xOf(low)), backgroundColor: fill }]} />
      {thumbs.map(({ thumb, value, label }) => (
        <View
          key={thumb}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityState={{ disabled }}
          // aria-* (not accessibilityValue): react-native-web only maps these; native reads them too.
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={formatValue?.(value)}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={onAction(thumb)}
          tabIndex={IS_WEB && !disabled ? 0 : undefined}
          onKeyDown={IS_WEB ? onKeyDown(thumb) : undefined}
          onFocus={() => setFocused(thumb)}
          onBlur={() => setFocused(null)}
          style={[styles.hit, { left: xOf(value) - HIT / 2, opacity: width > 0 ? 1 : 0 }, IS_WEB ? styles.noOutline : null]}>
          <View
            style={[
              styles.knob,
              { backgroundColor: KNOB, borderColor: focused === thumb && IS_WEB ? colors.tint : colors.separator },
              focused === thumb && IS_WEB ? styles.knobFocused : null,
            ]}
          />
        </View>
      ))}
      {/* One touch layer over the whole slider: its own coordinates locate the press (no children). */}
      <View
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => false}
        // A vertical scroll view around the slider must not take a horizontal drag away.
        onResponderTerminationRequest={() => false}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={onEnd}
        onResponderTerminate={onEnd}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={[StyleSheet.absoluteFill, IS_WEB ? styles.webTouch : null]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: HIT, justifyContent: 'center' },
  track: { position: 'absolute', left: INSET, right: INSET, top: (HIT - TRACK) / 2, height: TRACK, borderRadius: TRACK / 2 },
  fill: { position: 'absolute', top: (HIT - TRACK) / 2, height: TRACK, borderRadius: TRACK / 2 },
  hit: { position: 'absolute', top: 0, width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' },
  knob: {
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  knobFocused: { borderWidth: 2 },
  noOutline: { outlineWidth: 0 },
  // Web: vertical pans keep scrolling the page; horizontal drags belong to the slider.
  webTouch: { cursor: 'pointer', touchAction: 'pan-y', userSelect: 'none' } as unknown as ViewStyle,
});
