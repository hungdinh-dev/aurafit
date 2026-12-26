/**
 * Reorderable list (WRK-34 L2b): hold the ⋮⋮ grip of a row and drag it up or down; the other rows
 * slide out of the way and the drop calls `onReorder(from, to)`. Built on React Native's
 * PanResponder + Animated, so one file runs on iOS, Android and web (mouse and touch) without
 * Gesture Handler in the web bundle. Accessible alternative: the grip carries "move up" / "move
 * down" actions (VoiceOver / TalkBack), and on web it is focusable and moves with ↑ / ↓.
 * The parent ScrollView should stop scrolling while a row is dragged: use `onDragStateChange`.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { dropIndex } from './dragOrder';
import { haptics } from './haptics';
import { EASE_OUT } from './motionTokens';
import { useReducedMotion } from './reducedMotion';
import { MIN_TOUCH, radii, spacing } from './theme';
import { useTheme } from './useTheme';

const SHIFT_MS = 160;
const SHIFT_EASING = Easing.bezier(...EASE_OUT);
const LIFT_SCALE = 1.03;
const IS_WEB = Platform.OS === 'web';

export type DragListItemInfo<T> = {
  item: T;
  index: number;
  /** This row is being dragged (lifted). */
  active: boolean;
  /** The ⋮⋮ grip – put it in the row. Dragging it moves the row; it carries the move actions. */
  handle: React.ReactNode;
};

export type DragListProps<T> = {
  data: readonly T[];
  /** Stable key of an item (must follow the item when it moves). */
  keyExtractor: (item: T, index: number) => string;
  renderItem: (info: DragListItemInfo<T>) => React.ReactNode;
  /** A row was dropped (or moved with an action) from `from` to `to`. */
  onReorder: (from: number, to: number) => void;
  /** Accessible name of a row's grip, already translated ("Đổi thứ tự Bench Press"). */
  handleLabel: (item: T, index: number) => string;
  /** Labels of the accessibility actions, already translated. */
  moveUpLabel: string;
  moveDownLabel: string;
  /** True while a row is held: stop the parent ScrollView (`scrollEnabled={!dragging}`). */
  onDragStateChange?: (dragging: boolean) => void;
  /** Background of the lifted row (default `colors.surfaceNested`). */
  activeBackground?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

interface RowEntry {
  shift: Animated.Value;
  y: number;
  h: number;
}

/** A row's element on web. */
type RowNode = { offsetTop?: number; offsetHeight?: number } | null;

/**
 * Web: `onLayout` reports size changes only, so a row that moved (a card above it closed, an earlier
 * reorder) keeps an old `y`. Read the real place (transforms excluded) before using it.
 */
function measureRow(r: RowEntry, node: RowNode | undefined) {
  if (!IS_WEB || node?.offsetTop === undefined || node.offsetHeight === undefined) return;
  r.y = node.offsetTop;
  r.h = node.offsetHeight;
}

interface DragState {
  key: string;
  from: number;
  to: number;
}

export function DragList<T>({
  data,
  keyExtractor,
  renderItem,
  onReorder,
  handleLabel,
  moveUpLabel,
  moveDownLabel,
  onDragStateChange,
  activeBackground,
  disabled = false,
  style,
}: DragListProps<T>) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const keys = data.map((item, i) => keyExtractor(item, i));
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const rows = useRef(new Map<string, RowEntry>());
  const nodes = useRef(new Map<string, RowNode>());
  const order = useRef<string[]>([]);
  const drag = useRef<DragState | null>(null);
  const resetAfterReorder = useRef(false);
  const latest = useRef({ onReorder, onDragStateChange, reduced, disabled });

  useEffect(() => {
    latest.current = { onReorder, onDragStateChange, reduced, disabled };
    order.current = keys;
  });

  // After a drop the parent re-renders in the new order: clear the offsets before paint.
  const signature = keys.join('|');
  useLayoutEffect(() => {
    if (!resetAfterReorder.current) return;
    resetAfterReorder.current = false;
    rows.current.forEach((r) => r.shift.setValue(0));
  }, [signature]);

  const animateTo = (value: Animated.Value, toValue: number) => {
    if (latest.current.reduced) {
      value.setValue(toValue);
      return;
    }
    Animated.timing(value, { toValue, duration: SHIFT_MS, easing: SHIFT_EASING, useNativeDriver: !IS_WEB }).start();
  };

  const [controller] = useState(() => ({
    register: (key: string, entry: RowEntry, node: RowNode) => {
      rows.current.set(key, entry);
      nodes.current.set(key, node);
      return () => {
        if (rows.current.get(key) !== entry) return;
        rows.current.delete(key);
        nodes.current.delete(key);
      };
    },
    layout: (key: string, y: number, h: number) => {
      const r = rows.current.get(key);
      if (r) {
        r.y = y;
        r.h = h;
      }
    },
    canDrag: () => !latest.current.disabled,
    start: (key: string) => {
      const from = order.current.indexOf(key);
      if (from < 0 || drag.current || latest.current.disabled) return;
      rows.current.forEach((r, k) => measureRow(r, nodes.current.get(k)));
      drag.current = { key, from, to: from };
      setActiveKey(key);
      haptics.light();
      latest.current.onDragStateChange?.(true);
    },
    move: (dy: number) => {
      const s = drag.current;
      const me = s ? rows.current.get(s.key) : undefined;
      if (!s || !me) return;
      me.shift.setValue(dy);
      const to = dropIndex(order.current.map((k) => rows.current.get(k)), s.from, dy);
      if (to === s.to) return;
      s.to = to;
      haptics.selection();
      order.current.forEach((k, i) => {
        const r = rows.current.get(k);
        if (i === s.from || !r) return;
        const shift = i > s.from && i <= to ? -me.h : i < s.from && i >= to ? me.h : 0;
        animateTo(r.shift, shift);
      });
    },
    end: (cancelled: boolean) => {
      const s = drag.current;
      drag.current = null;
      if (!s) return;
      setActiveKey(null);
      latest.current.onDragStateChange?.(false);
      if (cancelled || s.to === s.from) {
        rows.current.forEach((r) => animateTo(r.shift, 0));
        return;
      }
      resetAfterReorder.current = true;
      haptics.light();
      latest.current.onReorder(s.from, s.to);
      // Keys that did not change (two equal items swapped) never trigger the layout effect.
      requestAnimationFrame(() => {
        if (!resetAfterReorder.current) return;
        resetAfterReorder.current = false;
        rows.current.forEach((r) => r.shift.setValue(0));
      });
    },
    step: (key: string, delta: -1 | 1) => {
      const from = order.current.indexOf(key);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= order.current.length || drag.current || latest.current.disabled) return;
      haptics.selection();
      latest.current.onReorder(from, to);
    },
  }));

  return (
    <View style={style}>
      {data.map((item, index) => {
        const key = keys[index]!;
        const active = key === activeKey;
        return (
          <DragRow
            key={key}
            itemKey={key}
            index={index}
            count={data.length}
            active={active}
            disabled={disabled}
            controller={controller}
            handleLabel={handleLabel(item, index)}
            moveUpLabel={moveUpLabel}
            moveDownLabel={moveDownLabel}
            gripColor={active ? colors.tint : colors.tertiaryLabel}
            activeStyle={{ backgroundColor: activeBackground ?? colors.surfaceNested }}>
            {(handle) => renderItem({ item, index, active, handle })}
          </DragRow>
        );
      })}
    </View>
  );
}

type Controller = {
  canDrag: () => boolean;
  register: (key: string, entry: RowEntry, node: RowNode) => () => void;
  layout: (key: string, y: number, h: number) => void;
  start: (key: string) => void;
  move: (dy: number) => void;
  end: (cancelled: boolean) => void;
  step: (key: string, delta: -1 | 1) => void;
};

function DragRow({
  itemKey,
  index,
  count,
  active,
  disabled,
  controller,
  handleLabel,
  moveUpLabel,
  moveDownLabel,
  gripColor,
  activeStyle,
  children,
}: {
  itemKey: string;
  index: number;
  count: number;
  active: boolean;
  disabled: boolean;
  controller: Controller;
  handleLabel: string;
  moveUpLabel: string;
  moveDownLabel: string;
  gripColor: string;
  activeStyle: ViewStyle;
  children: (handle: React.ReactNode) => React.ReactNode;
}) {
  const [shift] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(0));
  const [entry] = useState<RowEntry>(() => ({ shift, y: 0, h: 0 }));
  const view = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => controller.register(itemKey, entry, view.current as RowNode), [controller, itemKey, entry]);
  useEffect(() => {
    Animated.timing(lift, { toValue: active ? 1 : 0, duration: SHIFT_MS, useNativeDriver: !IS_WEB }).start();
  }, [active, lift]);

  // The row is keyed by `itemKey`, so the key never changes for this instance.
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => controller.canDrag(),
      onMoveShouldSetPanResponder: () => controller.canDrag(),
      // Keep the gesture: the ScrollView around must not take it over mid-drag.
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => controller.start(itemKey),
      onPanResponderMove: (_, g) => controller.move(g.dy),
      onPanResponderRelease: () => controller.end(false),
      onPanResponderTerminate: () => controller.end(true),
    })
  );

  const onLayout = (e: LayoutChangeEvent) => controller.layout(itemKey, e.nativeEvent.layout.y, e.nativeEvent.layout.height);

  const actions = [
    ...(index > 0 ? [{ name: 'moveUp', label: moveUpLabel }] : []),
    ...(index < count - 1 ? [{ name: 'moveDown', label: moveDownLabel }] : []),
  ];
  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'moveUp') controller.step(itemKey, -1);
    if (e.nativeEvent.actionName === 'moveDown') controller.step(itemKey, 1);
  };
  // Web: the grip takes keyboard focus and moves with the arrow keys; touch must not scroll the page.
  const webProps = IS_WEB
    ? ({
        focusable: !disabled,
        onKeyDown: (e: { key?: string; nativeEvent?: { key?: string }; preventDefault?: () => void }) => {
          const key = e.key ?? e.nativeEvent?.key;
          if (key !== 'ArrowUp' && key !== 'ArrowDown') return;
          e.preventDefault?.();
          controller.step(itemKey, key === 'ArrowUp' ? -1 : 1);
        },
      } as object)
    : {};

  const handle = (
    <View
      {...pan.panHandlers}
      {...webProps}
      accessible
      accessibilityLabel={handleLabel}
      accessibilityActions={actions}
      onAccessibilityAction={onAction}
      accessibilityState={{ disabled }}
      style={[styles.handle, IS_WEB ? (styles.webHandle as ViewStyle) : null, disabled ? styles.dim : null]}>
      <View style={styles.grip}>
        {[0, 1, 2].map((r) => (
          <View key={r} style={styles.gripRow}>
            <View style={[styles.dot, { backgroundColor: gripColor }]} />
            <View style={[styles.dot, { backgroundColor: gripColor }]} />
          </View>
        ))}
      </View>
    </View>
  );

  const scale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, LIFT_SCALE] });
  return (
    <Animated.View
      ref={view}
      onLayout={onLayout}
      style={[
        styles.row,
        active ? [styles.lifted, activeStyle] : null,
        { transform: [{ translateY: shift }, { scale }] },
      ]}>
      {children(handle)}
    </Animated.View>
  );
}

const DOT = 4;

const styles = StyleSheet.create({
  row: { borderRadius: radii.inner },
  lifted: {
    zIndex: 2,
    elevation: 8,
    boxShadow: '0 12px 32px rgba(0,0,0,0.30)',
  },
  handle: { width: 28, minHeight: MIN_TOUCH, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  webHandle: { cursor: 'grab', touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle,
  dim: { opacity: 0.4 },
  grip: { gap: spacing.xxs + 1 },
  gripRow: { flexDirection: 'row', gap: spacing.xxs + 1 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
});
