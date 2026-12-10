import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassSurface, MIN_TOUCH, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { useUndoToast } from '../undo';

import { useFocusRing } from './focusRing';

export type UndoToastProps = {
  /** Distance from the bottom edge above the safe area (e.g. to clear a tab bar). */
  bottom?: number;
};

/**
 * Floating glass toast with "Hoàn tác" (mockups 61 / 63). Shows the app-wide toast from
 * `useUndoToast`, closes itself when the undo window ends. Put it last inside a `flex: 1` screen
 * container; it does not block touches outside its own box.
 */
export function UndoToast({ bottom = spacing.lg }: UndoToastProps) {
  const { t } = useTranslation('nutrition');
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useUndoToast((s) => s.toast);
  const dismiss = useUndoToast((s) => s.dismiss);
  const [busy, setBusy] = useState(false);
  const [failedId, setFailedId] = useState<number | null>(null);

  useEffect(() => {
    if (!toast || busy) return;
    const timer = setTimeout(() => dismiss(toast.id), Math.max(0, toast.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [toast, busy, dismiss]);

  if (!toast) return null;
  const failed = failedId === toast.id;

  const undo = async () => {
    if (!toast.onUndo || busy) return;
    setBusy(true);
    try {
      await toast.onUndo();
      haptics.success();
      dismiss(toast.id);
    } catch {
      haptics.error();
      setFailedId(toast.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.layer, { bottom: insets.bottom + bottom }]}>
      <GlassSurface style={styles.toast}>
        <View style={styles.row} accessibilityLiveRegion="polite" accessible accessibilityRole="text">
          <SymbolIcon
            name={failed ? 'exclamationmark.triangle.fill' : 'checkmark.circle.fill'}
            size={20}
            color={failed ? colors.warning : colors.tintText}
          />
          <Text variant="subheadline" style={styles.message} numberOfLines={3}>
            {failed ? t('undoFailed') : toast.message}
          </Text>
        </View>
        {toast.link ? (
          <ToastButton
            label={toast.link.label}
            onPress={() => {
              dismiss(toast.id);
              toast.link?.onPress();
            }}
          />
        ) : null}
        {toast.onUndo ? (
          busy ? (
            <View style={styles.button}>
              <ActivityIndicator color={colors.tintText} accessibilityLabel={t('undo')} />
            </View>
          ) : (
            <ToastButton label={t('undo')} onPress={() => void undo()} />
          )
        ) : null}
      </GlassSurface>
    </View>
  );
}

function ToastButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const ring = useFocusRing(colors.tint);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: pressed ? colors.fill : hovered ? colors.tintSoft : 'transparent' },
        ring.style,
      ]}>
      <Text variant="subheadline" weight="600" color="tint">
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: spacing.gutter,
    right: spacing.gutter,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  toast: {
    width: '100%',
    maxWidth: 480,
    minHeight: 56,
    borderRadius: radii.inner + 2,
    paddingVertical: spacing.xs + 2,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  message: { flex: 1 },
  button: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    paddingHorizontal: spacing.md,
    borderRadius: radii.inner,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
