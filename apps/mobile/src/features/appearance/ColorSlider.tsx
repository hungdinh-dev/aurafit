import { useId, useRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type KeyDownEvent,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { decorativeSvgProps } from '@/features/auth/icons';
import { MIN_TOUCH, Text, haptics } from '@/ui';

const IS_WEB = Platform.OS === 'web';
const TRACK = 28;
const THUMB = 32;
const PAGE_STEPS = 10;
/** Thumb edge: white in both themes, so it shows on every hue. */
const EDGE = '#FFFFFF';

/**
 * Web, mouse: keep the focus where it is on press. Focus leaving the sheet makes react-native-web end
 * the gesture (blur of an ancestor of the responder), so the first drag would stop after the press.
 */
const WEB_PRESS_PROPS = IS_WEB ? ({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object) : null;

export type ColorSliderProps = {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
  /** Track colours, evenly spaced from `min` to `max`. */
  stops: readonly string[];
  /** Fill of the thumb. */
  thumbColor: string;
  formatValue: (value: number) => string;
};

/**
 * One-thumb slider on a colour track (board 40d). Whole numbers; drag, press the track, arrow /
 * Page / Home / End keys on web, swipe up / down with VoiceOver. Same responder approach as `RangeSlider`.
 */
export function ColorSlider({ label, min, max, value, onChange, stops, thumbColor, formatValue }: ColorSliderProps) {
  const gradientId = `cs${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [width, setWidth] = useState(0);
  const drag = useRef({ startX: 0, startValue: 0 });
  const travel = Math.max(1, width - THUMB);

  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)));
  const set = (v: number) => {
    const next = clamp(v);
    if (next !== value) onChange(next);
    return next;
  };

  const onGrant = (e: GestureResponderEvent) => {
    const { locationX, pageX } = e.nativeEvent;
    haptics.selection();
    const thumbX = THUMB / 2 + ((value - min) / (max - min)) * travel;
    // A press on the thumb does not make it jump; on the track it brings the thumb there.
    const onThumb = Math.abs(locationX - thumbX) <= THUMB / 2;
    const startValue = onThumb ? value : set(min + ((locationX - THUMB / 2) / travel) * (max - min));
    drag.current = { startX: pageX, startValue };
  };
  const onMove = (e: GestureResponderEvent) => {
    const { startX, startValue } = drag.current;
    set(startValue + ((e.nativeEvent.pageX - startX) / travel) * (max - min));
  };

  const onKeyDown = (e: KeyDownEvent) => {
    const to: Record<string, number> = {
      ArrowRight: value + 1,
      ArrowUp: value + 1,
      ArrowLeft: value - 1,
      ArrowDown: value - 1,
      PageUp: value + PAGE_STEPS,
      PageDown: value - PAGE_STEPS,
      Home: min,
      End: max,
    };
    const next = to[e.nativeEvent.key];
    if (next === undefined) return;
    e.preventDefault();
    set(next);
  };
  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') set(value + PAGE_STEPS / 2);
    else if (e.nativeEvent.actionName === 'decrement') set(value - PAGE_STEPS / 2);
  };

  return (
    <View>
      <Text variant="footnote" color="secondary" aria-hidden>
        {label}
      </Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={formatValue(value)}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
        tabIndex={IS_WEB ? 0 : undefined}
        onKeyDown={IS_WEB ? onKeyDown : undefined}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        style={styles.root}>
        <View style={styles.track}>
          <Svg width="100%" height="100%" preserveAspectRatio="none" {...decorativeSvgProps}>
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
                {stops.map((c, i) => (
                  <Stop key={i} offset={i / (stops.length - 1)} stopColor={c} />
                ))}
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradientId})`} />
          </Svg>
        </View>
        <View
          style={[
            styles.thumb,
            { left: ((value - min) / (max - min)) * travel, backgroundColor: thumbColor, opacity: width > 0 ? 1 : 0 },
          ]}
        />
        <View
          {...WEB_PRESS_PROPS}
          onStartShouldSetResponder={() => true}
          // A scroll view around the slider must not take the drag away.
          onResponderTerminationRequest={() => false}
          onResponderGrant={onGrant}
          onResponderMove={onMove}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[StyleSheet.absoluteFill, IS_WEB ? styles.webTouch : null]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: MIN_TOUCH, justifyContent: 'center' },
  track: { height: TRACK, borderRadius: TRACK / 2, overflow: 'hidden' },
  thumb: {
    position: 'absolute',
    top: (MIN_TOUCH - THUMB) / 2,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 4,
    borderColor: EDGE,
    boxShadow: '0 1px 5px rgba(0,0,0,0.4)',
  },
  webTouch: { cursor: 'pointer', touchAction: 'pan-y', userSelect: 'none' } as unknown as ViewStyle,
});
