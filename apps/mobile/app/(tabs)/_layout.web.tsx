import { BottomTabBarHeightCallbackContext, Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { use, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, useWindowDimensions, type KeyDownEvent, type ViewStyle } from 'react-native';

import {
  CAPTURE_BUTTON_SIZE,
  CaptureButton,
  WEB_TAB_BAR,
  webTabBarBottom,
} from '@/features/capture/CaptureButton';
import { CheckinSheet } from '@/features/checkin/components/CheckinSheet';
import { LineIcon, Text, useReducedMotion, useTheme, type SFSymbol } from '@/ui';
import { useFocusRing, useWebGlassMode, webGlassStyle } from '@/ui/glass';
import { cssBezier, EASE_OUT, PRESS_OUT_MS } from '@/ui/motionTokens';

/** Same symbols as the native tabs in _layout.tsx, drawn as outlines (UI-01 line set). */
const TAB_ICONS: Record<string, SFSymbol> = {
  today: 'house',
  plan: 'flag',
  train: 'dumbbell',
  progress: 'chart.xyaxis.line',
  me: 'person',
};

const BAR_PADDING = 5;
const ICON_SIZE = 24;
/** The selected icon is drawn heavier (others use the set's 1.8). */
const SELECTED_STROKE = 2.2;
const LABEL_GAP = 6;
/** Longest the label may grow (the transition needs a number); real labels are 28–60 pt. */
const LABEL_MAX = 92;
/** Narrower than this the pill keeps only its icon, so the other tabs stay easy to hit. */
const LABEL_MIN_WINDOW = 360;

/**
 * Web tabs (Metro picks this file for web; iOS keeps NativeTabs in _layout.tsx).
 * Hôm nay · Kế hoạch · Tập · Tiến độ · Tôi on a floating Liquid-Glass-style bar (CSS backdrop blur,
 * design-language §3.1) with the capture button beside it. Only the open tab has colour and a
 * label: an accent pill around its icon and name (UI-06, board TB2).
 */
export default function TabsLayout() {
  const { t } = useTranslation('common');
  return (
    <View style={styles.fill}>
      <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <GlassTabBar {...props} />}>
        <Tabs.Screen name="today" options={{ title: t('tabs.today') }} />
        <Tabs.Screen name="plan" options={{ title: t('tabs.plan') }} />
        <Tabs.Screen name="train" options={{ title: t('tabs.train') }} />
        <Tabs.Screen name="progress" options={{ title: t('tabs.progress') }} />
        <Tabs.Screen name="me" options={{ title: t('tabs.me') }} />
      </Tabs>
      <CaptureButton />
      <CheckinSheet />
    </View>
  );
}

type ItemNode = React.ComponentRef<typeof View>;

/**
 * Floating glass pill over the screens (they scroll underneath; tab screens already pad their
 * content with CAPTURE_BUTTON_CLEARANCE). ARIA tabs: Tab key enters at the selected tab,
 * ←/→ move, Enter/Space switch.
 */
function GlassTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { colors, isDark } = useTheme();
  const mode = useWebGlassMode();
  const reportHeight = use(BottomTabBarHeightCallbackContext);
  const items = useRef<(ItemNode | null)[]>([]);
  const bottom = webTabBarBottom(insets.bottom);
  const count = state.routes.length;

  const select = (index: number) => {
    const route = state.routes[index];
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (index !== state.index && !event.defaultPrevented) navigateToTab(route.key);
  };

  // React Native Web passes the DOM keyboard event; `nativeEvent.key` is the same on both.
  const onKeyDown = (index: number) => (event: KeyDownEvent) => {
    const { key } = event.nativeEvent;
    if (key === 'ArrowRight' || key === 'ArrowLeft') {
      event.preventDefault();
      const next = (index + (key === 'ArrowRight' ? 1 : -1) + count) % count;
      items.current[next]?.focus();
    } else if (key === ' ' || key === 'Spacebar') {
      event.preventDefault(); // Enter is handled by Pressable; Space would scroll the page
      select(index);
    }
  };

  return (
    <View
      role="tablist"
      // Lets useBottomTabBarHeight() report how much of the screen the floating bar covers.
      onLayout={(e) => reportHeight?.(e.nativeEvent.layout.height + bottom)}
      style={[
        styles.bar,
        webGlassStyle(colors, isDark, mode),
        {
          bottom,
          left: WEB_TAB_BAR.edge + insets.left,
          right: WEB_TAB_BAR.edge + insets.right + CAPTURE_BUTTON_SIZE + WEB_TAB_BAR.gap,
        },
      ]}>
      {state.routes.map((route, index) => {
        const focused = index === state.index;
        const title = descriptors[route.key]?.options.title;
        return (
          <TabItem
            key={route.key}
            ref={(node) => {
              items.current[index] = node;
            }}
            label={typeof title === 'string' ? title : route.name}
            icon={TAB_ICONS[route.name]}
            focused={focused}
            onPress={() => select(index)}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            onKeyDown={onKeyDown(index)}
          />
        );
      })}
    </View>
  );
}

type TabItemProps = {
  ref: React.Ref<ItemNode>;
  label: string;
  icon: SFSymbol | undefined;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onKeyDown: (event: KeyDownEvent) => void;
};

/**
 * One tab: an icon, or – when open – an accent pill with the icon and the name. The name stays in
 * the tree (width 0) so it can slide open; screen readers use `aria-label` on every tab.
 */
function TabItem({ ref, label, icon, focused, onPress, onLongPress, onKeyDown }: TabItemProps) {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  // On the accent pill an accent ring would not show.
  const ring = useFocusRing(focused ? colors.label : colors.tint, 0);
  const showLabel = focused && width >= LABEL_MIN_WINDOW;
  const fg = focused ? colors.onTint : colors.label;
  const motion = reduced ? null : styles.motion;
  return (
    <Pressable
      ref={ref}
      role="tab"
      aria-label={label}
      aria-selected={focused}
      tabIndex={focused ? 0 : -1}
      onPress={onPress}
      onLongPress={onLongPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      onKeyDown={onKeyDown}
      style={({ pressed }) => [
        styles.item,
        motion,
        focused
          ? [styles.pill, { backgroundColor: colors.tint, boxShadow: isDark ? glow(colors.tint) : undefined }]
          : null,
        pressed && !focused ? styles.pressed : null,
        ring.style,
      ]}>
      {icon ? <LineIcon name={icon} size={ICON_SIZE} color={fg} strokeWidth={focused ? SELECTED_STROKE : undefined} /> : null}
      <View aria-hidden style={[styles.labelClip, motion, showLabel ? styles.labelOpen : null]}>
        <Text variant="footnote" weight="700" color={fg} numberOfLines={1} style={styles.label}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** Soft light around the pill in its own colour (dark theme only), 35 % (`59` = alpha). */
const glow = (tint: string) => (/^#[0-9A-Fa-f]{6}$/.test(tint) ? `0 4px 14px ${tint}59` : undefined);

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: {
    position: 'absolute',
    height: WEB_TAB_BAR.height,
    borderRadius: WEB_TAB_BAR.height / 2,
    padding: BAR_PADDING,
    flexDirection: 'row',
  },
  // The full height is tappable; five tabs share the width (38–52 pt each on 360–390 pt phones).
  item: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    // Concentric with the bar.
    borderRadius: WEB_TAB_BAR.height / 2 - BAR_PADDING,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 13 },
  pressed: { opacity: 0.6 },
  labelClip: { maxWidth: 0, opacity: 0, overflow: 'hidden' },
  labelOpen: { maxWidth: LABEL_MAX, opacity: 1, marginLeft: LABEL_GAP },
  label: { fontSize: 14, lineHeight: 20 },
  motion: {
    transitionProperty: 'background-color, box-shadow, max-width, margin-left, opacity, padding-left, padding-right',
    transitionDuration: `${PRESS_OUT_MS}ms`,
    transitionTimingFunction: cssBezier(EASE_OUT),
  } as unknown as ViewStyle,
});
