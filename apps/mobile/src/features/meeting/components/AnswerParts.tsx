import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button, LineIcon, MIN_TOUCH, PressScale, Text, haptics, spacing, useTheme, type SFSymbol } from '@/ui';
import { useFocusRing } from '@/ui/glass';

/** Outlined answer: a toggle when `pressed` is given, else a plain button. */
export function AnswerChip({ title, label, pressed, busy = false, disabled = false, grow = false, large = false, onPress }: {
  title: string;
  /** For screen readers, when several chips on the page have the same title. */
  label?: string;
  pressed?: boolean;
  busy?: boolean;
  disabled?: boolean;
  /** Shares the row with the one beside it. */
  grow?: boolean;
  large?: boolean;
  onPress: () => void;
}) {
  const { colors, typography } = useTheme();
  const ring = useFocusRing(colors.tint);
  const color = pressed ? colors.tintText : colors.label;
  // 14 pt, so three answers fit one line at 375 pt.
  const { fontSize = 15 } = typography.subheadline;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityState={{ selected: pressed, disabled, busy }}
      aria-pressed={pressed}
      aria-busy={busy || undefined}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={[
        styles.chip,
        large ? styles.large : null,
        grow ? styles.grow : null,
        {
          backgroundColor: pressed ? colors.tintSoft : 'transparent',
          borderColor: pressed ? colors.tint : colors.separator,
          opacity: disabled && !busy ? 0.4 : 1,
        },
        ring.style,
      ]}
      pressedStyle={styles.held}>
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <Text variant="subheadline" weight="600" color={color} align="center" style={large ? null : { fontSize: (fontSize * 14) / 15 }}>
          {title}
        </Text>
      )}
    </PressScale>
  );
}

/** One of several choices, as a card (role `radio`: put it in a `radiogroup`). */
export function ChoiceCard({ title, text, symbol, tag, checked, onPress }: {
  title: string;
  text: string;
  symbol?: SFSymbol;
  tag?: string;
  checked: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <PressScale
      accessibilityRole="radio"
      accessibilityLabel={`${[title, tag].filter(Boolean).join(', ')}. ${text}`}
      accessibilityState={{ checked }}
      aria-checked={checked}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: checked ? colors.tint : 'transparent' }, ring.style]}
      pressedStyle={styles.held}>
      {symbol ? <LineIcon name={symbol} /> : null}
      <View style={styles.texts}>
        <Text variant="body" weight="600">
          {title}
        </Text>
        <Text variant="footnote" color="secondary">
          {text}
        </Text>
      </View>
      {tag ? (
        <View style={[styles.tag, { backgroundColor: colors.tintSoft }]}>
          <Text variant="caption" weight="600" color="tint">
            {tag}
          </Text>
        </View>
      ) : null}
    </PressScale>
  );
}

/** A failed action: what did not work and a way to try it again. */
export function RetryNote({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { t } = useTranslation('common');
  return (
    <View accessibilityRole="alert" style={styles.retry}>
      <Text variant="footnote" color="destructive" style={styles.texts}>
        {text}
      </Text>
      <Button title={t('actions.retry')} variant="plain" size="medium" onPress={onRetry} style={styles.retryButton} />
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: MIN_TOUCH,
    paddingHorizontal: 14,
    paddingVertical: spacing.xs,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { minHeight: 48, borderRadius: 24 },
  grow: { flex: 1, paddingHorizontal: spacing.sm },
  held: { opacity: 0.7 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 68,
    // 12 / 16 with the border, which is always there so nothing moves when it turns green.
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 2,
  },
  texts: { flex: 1, minWidth: 0 },
  tag: { borderRadius: 10, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  retry: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  retryButton: { paddingHorizontal: spacing.md, alignSelf: 'center' },
});
