import { BottomTabBarHeightCallbackContext, Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { use, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type KeyDownEvent } from 'react-native';

import {
  CAPTURE_BUTTON_SIZE,
  CaptureButton,
  WEB_TAB_BAR,
  webTabBarBottom,
} from '@/features/capture/CaptureButton';
import { MIN_TOUCH, SymbolIcon, Text, spacing, useTheme, type SFSymbol } from '@/ui';
import { useFocusRing, useWebGlassMode, webGlassStyle } from '@/ui/glass';

/** Same icons as the native tabs in _layout.tsx: outline, filled when selected. */
const TAB_ICONS: Record<string, { icon: SFSymbol; selected: SFSymbol }> = {
  today: { icon: 'house', selected: 'house.fill' },
  diary: { icon: 'book', selected: 'book.fill' },
  train: { icon: 'dumbbell', selected: 'dumbbell.fill' },
  me: { icon: 'person', selected: 'person.fill' },
};

const BAR_PADDING = 4;
const ICON_SIZE = 18;

/**
 * Web tabs (Metro picks this file for web; iOS keeps NativeTabs in _layout.tsx).
 * Hôm nay · Nhật ký · Tập · Tôi as a floating Liquid-Glass-style pill (CSS backdrop blur,
 * design-language §3.1) with the capture button beside it, as in the Main mockup.
 */
export default function TabsLayout() {
  const { t } = useTranslation('common');
  return (
    <View style={styles.fill}>
      <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <GlassTabBar {...props} />}>
        <Tabs.Screen name="today" options={{ title: t('tabs.today') }} />
        <Tabs.Screen name="diary" options={{ title: t('tabs.diary') }} />
        <Tabs.Screen name="train" options={{ title: t('tabs.train') }} />
        <Tabs.Screen name="me" options={{ title: t('tabs.me') }} />
      </Tabs>
      <CaptureButton />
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
          left: spacing.gutter + insets.left,
          right: spacing.gutter + insets.right + CAPTURE_BUTTON_SIZE + WEB_TAB_BAR.gap,
        },
      ]}>
      {state.routes.map((route, index) => {
        const focused = index === state.index;
        const title = descriptors[route.key]?.options.title;
        const icons = TAB_ICONS[route.name];
        return (
          <TabItem
            key={route.key}
            ref={(node) => {
              items.current[index] = node;
            }}
            label={typeof title === 'string' ? title : route.name}
            icon={icons ? (focused ? icons.selected : icons.icon) : undefined}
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

function TabItem({ ref, label, icon, focused, onPress, onLongPress, onKeyDown }: TabItemProps) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, 0);
  // Selected: accent text on `--fill` laid over the opaque glass color, so it keeps ≥ 4.5:1
  // (dark 6.5:1, light 5.7:1) whatever scrolls under the bar. Others: label color (≥ 6.7:1).
  const fg = focused ? colors.tintText : colors.label;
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
        focused ? { backgroundColor: colors.glassSolid } : null,
        pressed && !focused ? styles.pressed : null,
        ring.style,
      ]}>
      {focused ? <View style={[styles.selectedFill, { backgroundColor: colors.fill }]} /> : null}
      {icon ? <SymbolIcon name={icon} size={ICON_SIZE} color={fg} /> : null}
      <Text variant="caption" weight={focused ? '600' : '500'} color={fg} numberOfLines={1} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: {
    position: 'absolute',
    height: WEB_TAB_BAR.height,
    borderRadius: WEB_TAB_BAR.height / 2,
    padding: BAR_PADDING,
    flexDirection: 'row',
    gap: 2,
  },
  item: {
    flex: 1,
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    // Concentric with the pill.
    borderRadius: WEB_TAB_BAR.height / 2 - BAR_PADDING,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  selectedFill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: WEB_TAB_BAR.height / 2 - BAR_PADDING,
  },
  pressed: { opacity: 0.6 },
  label: { fontSize: 10, lineHeight: 12 },
});
