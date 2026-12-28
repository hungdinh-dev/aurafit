/**
 * Web dialogs. React Native Web ignores `Alert.alert` and has no `ActionSheetIOS`, so the same
 * `dialog` API (dialog.types.ts) draws its own sheet here through `<DialogHost />` (app/_layout.tsx):
 * - rendered in the app tree (no portal to <body>), so it stays inside the 480-px desktop column of #root;
 * - action-sheet layout: actions in one group, cancel in its own group (bottom sheet; centered when the app is wide);
 * - `role="dialog"` / `"alertdialog"`, `aria-modal`, labelled by the title, described by the message;
 * - keyboard: focus moves in (safe button first), Tab / Shift+Tab / ↑ / ↓ cycle inside, Esc = cancel,
 *   the rest of the page is `inert`, focus returns to the trigger on close; backdrop click = cancel;
 * - 56-pt rows, destructive in the `destructive` token, both themes, no motion with Reduce Motion.
 */
import { useEffect, useId, useRef, useState, useSyncExternalStore, type Ref } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type HostInstance,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ChooseOptions, ConfirmOptions, DialogApi, NotifyOptions } from './dialog.types';
import {
  choiceValue,
  chooseSpec,
  confirmSpec,
  createDialogQueue,
  notifySpec,
  type DialogResult,
  type DialogSpec,
  type PendingDialog,
} from './dialogQueue';
import { Text } from './Text';
import { MIN_TOUCH, motion, radii, spacing } from './theme';
import { useTheme } from './useTheme';

const queue = createDialogQueue();

/** App area wider than this: centered dialog instead of a bottom sheet. Measured on the overlay, not the
 * window – on desktop the app is a 480-px column (public/index.html), which keeps the mobile bottom sheet. */
const WIDE_MIN_WIDTH = 640;
const PANEL_MAX_WIDTH = 440;
const PANEL_MAX_WIDTH_WIDE = 400;
const ROW_HEIGHT = MIN_TOUCH + 12;
const SCRIM = { light: 'rgba(0,0,0,0.32)', dark: 'rgba(0,0,0,0.6)' } as const;
/** Frosted backdrop (design-language §3.1 – glass for floating layers). RNW adds the -webkit- prefix. */
const BACKDROP_BLUR = { backdropFilter: 'blur(6px)' } as unknown as ViewStyle;
const FOCUSABLE = '[tabindex]:not([tabindex="-1"]), button:not([disabled]), a[href], input:not([disabled]), select, textarea';

/** Only if no host is mounted (it is, in app/_layout.tsx): the browser's own blocking dialogs. */
function browserFallback(spec: DialogSpec): DialogResult {
  if (typeof window === 'undefined') return null;
  const text = [spec.title, spec.message].filter(Boolean).join('\n\n');
  if (spec.actions.length === 0) {
    window.alert(text);
    return null;
  }
  if (spec.actions.length === 1) return window.confirm(text) ? 0 : null;
  return null;
}

function open(spec: DialogSpec): Promise<DialogResult> {
  if (!queue.hasHost()) {
    if (__DEV__) console.warn('[dialog] <DialogHost /> is not mounted – using the browser fallback.');
    return Promise.resolve(browserFallback(spec));
  }
  return queue.open(spec);
}

async function confirm(options: ConfirmOptions): Promise<boolean> {
  return (await open(confirmSpec(options))) === 0;
}

async function choose<T>(options: ChooseOptions<T>): Promise<T | null> {
  return choiceValue(options.options, await open(chooseSpec(options)));
}

async function notify(options: NotifyOptions): Promise<void> {
  await open(notifySpec(options));
}

export const dialog: DialogApi = { confirm, choose, notify };

/** Mount once near the app root; renders the dialog at the head of the queue. */
export function DialogHost() {
  const current = useSyncExternalStore(queue.subscribe, queue.current, queue.current);
  return current ? <DialogView key={current.id} dialog={current} /> : null;
}

function DialogView({ dialog: d }: { dialog: PendingDialog }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const wide = width >= WIDE_MIN_WIDTH;
  const titleId = useId();
  const messageId = useId();
  const overlayRef = useRef<HostInstance>(null);
  const panelRef = useRef<HostInstance>(null);
  const initialRef = useRef<HostInstance>(null);
  const [reduceMotion] = useState(prefersReducedMotion);
  const [progress] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  // Captured during the first render, before focus moves into the dialog.
  const [returnFocus] = useState(() => (typeof document === 'undefined' ? null : document.activeElement));

  useEffect(() => {
    if (reduceMotion) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: motion.duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduceMotion]);

  useEffect(() => {
    const overlay = asElement(overlayRef.current);
    const panel = asElement(panelRef.current);
    if (!overlay || !panel) return;
    const restoreOutside = makeOutsideInert(overlay);
    (asElement(initialRef.current) ?? panel).focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        d.settle(null);
        return;
      }
      if (e.key !== 'Tab' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      const back = e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey);
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      e.preventDefault();
      if (items.length === 0) return;
      const at = document.activeElement instanceof HTMLElement ? items.indexOf(document.activeElement) : -1;
      const next = at === -1 ? (back ? items.length - 1 : 0) : (at + (back ? -1 : 1) + items.length) % items.length;
      items[next]?.focus();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      restoreOutside();
      if (returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus();
    };
  }, [d, returnFocus]);

  const cancel = () => d.settle(null);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [wide ? 8 : 24, 0] });
  const hasHeader = !!(d.title || d.message);
  // `aria-describedby` works in React Native Web but is not in the RN prop types.
  const describedBy = d.message ? ({ 'aria-describedby': messageId } as object) : null;

  return (
    <View
      ref={overlayRef}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.overlay,
        {
          justifyContent: wide ? 'center' : 'flex-end',
          paddingTop: insets.top + spacing.xl,
          paddingBottom: wide ? spacing.xl : insets.bottom + spacing.sm,
        },
      ]}>
      {/* Mouse/touch only (keyboard: Esc). RNW Pressable defaults to tabIndex 0, so opt out explicitly. */}
      <Pressable aria-hidden focusable={false} tabIndex={-1} onPress={cancel} style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[StyleSheet.absoluteFill, BACKDROP_BLUR, { backgroundColor: SCRIM[isDark ? 'dark' : 'light'], opacity: progress }]}
        />
      </Pressable>

      <Animated.View
        ref={panelRef}
        role={d.role}
        aria-modal
        aria-labelledby={d.title ? titleId : undefined}
        aria-label={d.title ? undefined : d.message}
        tabIndex={-1}
        {...describedBy}
        style={[
          styles.panel,
          { maxWidth: wide ? PANEL_MAX_WIDTH_WIDE : PANEL_MAX_WIDTH, opacity: progress, transform: [{ translateY }] },
          width === 0 ? styles.unmeasured : null, // no jump from bottom to center before the first layout
        ]}>
        {hasHeader || d.actions.length > 0 ? (
          <View style={[styles.group, styles.shrink, { backgroundColor: colors.surface }]}>
            <ScrollView style={styles.shrink} bounces={false}>
              {hasHeader ? (
                <View style={styles.header}>
                  {d.title ? (
                    <Text id={titleId} variant="headline" align="center">
                      {d.title}
                    </Text>
                  ) : null}
                  {d.message ? (
                    <Text id={messageId} variant="subheadline" align="center">
                      {d.message}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              {d.actions.map((action, i) => (
                <View key={i}>
                  {hasHeader || i > 0 ? <View style={[styles.separator, { backgroundColor: colors.separator }]} /> : null}
                  <DialogButton
                    ref={i === 0 && d.initialFocus === 'firstAction' ? initialRef : undefined}
                    label={action.label}
                    detail={action.detail}
                    destructive={action.destructive}
                    emphasized={action.emphasized}
                    onPress={() => d.settle(i)}
                  />
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          <DialogButton
            ref={d.initialFocus === 'cancel' || d.actions.length === 0 ? initialRef : undefined}
            label={d.cancelLabel}
            emphasized
            onPress={cancel}
          />
        </View>
      </Animated.View>
    </View>
  );
}

function DialogButton({
  label,
  detail,
  destructive,
  emphasized,
  onPress,
  ref,
}: {
  label: string;
  detail?: string;
  destructive?: boolean;
  emphasized?: boolean;
  onPress: () => void;
  ref?: Ref<HostInstance>;
}) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const [focusVisible, setFocusVisible] = useState(false);
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={(e) => setFocusVisible(isFocusVisible(e))}
      onBlur={() => setFocusVisible(false)}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: pressed ? colors.surfaceNested : hovered ? colors.fill : 'transparent' },
        focusVisible ? { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: -4, outlineColor: colors.tint } : null,
      ]}>
      <Text
        variant="body"
        weight={emphasized ? '600' : '400'}
        color={destructive ? 'destructive' : 'label'}
        align="center"
        numberOfLines={2}>
        {label}
      </Text>
      {detail ? (
        <Text variant="footnote" color="secondary" align="center" numberOfLines={2}>
          {detail}
        </Text>
      ) : null}
    </Pressable>
  );
}

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** React Native Web refs are DOM nodes. */
function asElement(ref: unknown): HTMLElement | null {
  return typeof HTMLElement !== 'undefined' && ref instanceof HTMLElement ? ref : null;
}

/** Show the focus ring for keyboard focus only (`:focus-visible`), not after a click. */
function isFocusVisible(event: unknown): boolean {
  const target = asElement((event as { currentTarget?: unknown } | null)?.currentTarget);
  if (!target) return true;
  try {
    return target.matches(':focus-visible');
  } catch {
    return true;
  }
}

/**
 * Makes everything outside `node` inert (no focus, no clicks, hidden from screen readers):
 * every sibling of `node` and of each of its ancestors up to <body>. Returns the undo.
 */
function makeOutsideInert(node: HTMLElement): () => void {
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

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  panel: { width: '100%', gap: spacing.sm, flexShrink: 1 },
  unmeasured: { opacity: 0 },
  group: { borderRadius: radii.group, overflow: 'hidden' },
  shrink: { flexShrink: 1 },
  header: {
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  separator: { height: StyleSheet.hairlineWidth },
  button: {
    minHeight: ROW_HEIGHT,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
});
