import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { SectionHead } from '@/features/progress/components/SectionHead';
import { Button, LineIcon, MIN_TOUCH, PressScale, Text, haptics, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

/** Room beside a text button that ends at the page edge: its text lines up with the cards. */
const TEXT_BUTTON_PAD = 10;

/** Button without a background; a toggle when `isOn` is given. */
export function TextButton({ title, label, isOn, isBusy = false, isAtEdge = false, onPress }: {
  title: string;
  /** For screen readers, when the title alone does not say enough. */
  label?: string;
  isOn?: boolean;
  isBusy?: boolean;
  isAtEdge?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityState={{ selected: isOn, disabled: isBusy, busy: isBusy }}
      aria-pressed={isOn}
      aria-busy={isBusy || undefined}
      disabled={isBusy}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={[styles.textButton, isAtEdge ? styles.atEdge : null, ring.style]}
      pressedStyle={styles.pressed}>
      {isBusy ? (
        <ActivityIndicator color={colors.tintText} />
      ) : (
        <Text variant="subheadline" weight="600" color="tint">
          {title}
        </Text>
      )}
    </PressScale>
  );
}

/** A row or link of this tab. `isRow`: it fills when pressed, as `ListRow` does, instead of fading. */
export function Tap({ label, isOpen, isRow = false, onPress, style, children }: {
  label?: string;
  /** For a row that opens something under it. */
  isOpen?: boolean;
  isRow?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-expanded={isOpen}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [style, pressed ? (isRow ? { backgroundColor: colors.surfaceNested } : styles.pressed) : null, ring.style]}>
      {children}
    </Pressable>
  );
}

/** "Xem cân nặng ›" at the bottom of a card. */
export function MoreLink({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={styles.more}>
      <Text variant="subheadline" weight="600" color="tint">
        {title}
      </Text>
      <LineIcon name="chevron.right" size={14} strokeWidth={2.2} color="tertiary" />
    </Tap>
  );
}

/** Title of a section with its content right under it. */
export function Section({ title, label, right, children }: { title: string; label?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View role="region" aria-label={label ?? title} style={styles.section}>
      <SectionHead title={title} right={right} />
      {children}
    </View>
  );
}

/** A part that could not be loaded, inside its card. The button stays while the retry runs. */
export function LoadFailed({ text, isRetrying, onRetry }: { text: string; isRetrying: boolean; onRetry: () => void }) {
  const { t } = useTranslation('common');
  return (
    <View style={styles.failed}>
      <Text variant="subheadline" color="secondary" style={styles.failedText} accessibilityLiveRegion="polite">
        {text}
      </Text>
      <Button title={t('actions.retry')} variant="tinted" size="small" loading={isRetrying} onPress={onRetry} style={rowButton} />
    </View>
  );
}

/** The button at the end of a row (board P6 "Mở"): small text, full touch height. */
export const rowButton: ViewStyle = { minHeight: MIN_TOUCH, paddingHorizontal: spacing.lg, alignSelf: 'center' };

const styles = StyleSheet.create({
  textButton: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, paddingHorizontal: TEXT_BUTTON_PAD, borderRadius: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  atEdge: { marginRight: -TEXT_BUTTON_PAD },
  pressed: { opacity: 0.6 },
  more: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, minHeight: MIN_TOUCH, borderRadius: spacing.sm },
  // 20 pt above a title, 16 between cards (board P6).
  section: { marginTop: spacing.xs },
  failed: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  failedText: { flex: 1, minWidth: 0 },
});
