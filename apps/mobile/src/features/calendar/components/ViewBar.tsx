/**
 * Floating glass bar of the calendar (WRK-34 L1e → LC1): how many days are shown, and "+". Render it next
 * to the scroll view, not in it.
 */
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type HostInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { onSpace } from '@/features/notes/components/press';
import { GlassSurface, MIN_TOUCH, SymbolIcon, Text, haptics, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { TIME_SPANS, type TimeSpan } from '../grid';
import type { CalendarLabels } from '../useCalendarLabels';

const IS_WEB = Platform.OS === 'web';
const BAR_PX = 56;
/** Space the page leaves under its last row for the bar. */
export const VIEW_BAR_CLEARANCE = BAR_PX + spacing.xl;

export function ViewBar({
  span,
  labels,
  onSpan,
  onAdd,
}: {
  span: TimeSpan;
  labels: CalendarLabels;
  onSpan: (span: TimeSpan) => void;
  /** Without it there is no "+". */
  onAdd?: () => void;
}) {
  const { t } = labels;
  const bottom = useSafeAreaInsets().bottom + spacing.xl;
  const [isOpen, setOpen] = useState(false);
  const trigger = useRef<HostInstance>(null);
  const close = () => {
    setOpen(false);
    // The option that had the keyboard focus is gone.
    if (IS_WEB) trigger.current?.focus();
  };

  useEffect(() => {
    if (!isOpen || !IS_WEB) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  return (
    <>
      {isOpen ? <Pressable aria-hidden focusable={false} tabIndex={-1} onPress={close} style={StyleSheet.absoluteFill} /> : null}
      <GlassSurface style={[styles.bar, { bottom }]}>
        <Pressable
          ref={trigger}
          accessibilityRole="button"
          accessibilityLabel={`${t('spanMenu')}, ${t(`span.${span}`)}`}
          aria-expanded={isOpen}
          onPress={() => {
            haptics.selection();
            setOpen((v) => !v);
          }}
          style={({ pressed }) => [styles.button, styles.wide, { opacity: pressed ? 0.6 : 1 }]}>
          <SymbolIcon name="calendar" size={21} color="label" />
          <Text variant="headline" maxFontSizeMultiplier={1.3} numberOfLines={1}>
            {t(`span.${span}`)}
          </Text>
        </Pressable>
        {onAdd ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('add')}
            onPress={() => {
              haptics.light();
              setOpen(false);
              onAdd();
            }}
            style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}>
            <SymbolIcon name="plus" size={22} color="label" weight="semibold" />
          </Pressable>
        ) : null}
      </GlassSurface>
      {isOpen ? (
        <GlassSurface style={[styles.menu, { bottom: bottom + BAR_PX + spacing.md }]}>
          <View role="radiogroup" aria-label={t('spanTitle')}>
            {TIME_SPANS.map((s) => (
              <SpanOption
                key={s}
                label={t(`span.${s}`)}
                isChosen={s === span}
                onPress={() => {
                  haptics.selection();
                  onSpan(s);
                  close();
                }}
              />
            ))}
          </View>
        </GlassSurface>
      ) : null}
    </>
  );
}

function SpanOption({ label, isChosen, onPress }: { label: string; isChosen: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  // Inside the row: the menu cuts off what is drawn around it.
  const ring = useFocusRing(colors.tint, -2);
  return (
    <Pressable
      role="radio"
      aria-checked={isChosen}
      onPress={onPress}
      {...onSpace(onPress)}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.option, ring.style, pressed ? { backgroundColor: colors.fill } : null]}>
      <Text variant="body" style={styles.optionText}>
        {label}
      </Text>
      {isChosen ? <SymbolIcon name="checkmark" size={17} color="tint" weight="semibold" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    right: spacing.gutter,
    height: BAR_PX,
    borderRadius: BAR_PX / 2,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    overflow: 'hidden',
  },
  button: { minWidth: 52, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  wide: { flexDirection: 'row', gap: 6, paddingHorizontal: spacing.md },
  menu: { position: 'absolute', right: spacing.gutter, width: 200, borderRadius: 22, paddingVertical: 6, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, paddingHorizontal: spacing.lg },
  optionText: { flex: 1 },
});
