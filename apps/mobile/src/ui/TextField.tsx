import { useState, type ComponentProps } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Text } from './Text';
import { MAX_FONT_SCALE, radii, spacing } from './theme';
import { useTheme } from './useTheme';

/** All TextInput props (including `ref`, React 19 style) plus: */
export type TextFieldProps = ComponentProps<typeof TextInput> & {
  /** Label above the field (already translated). */
  label?: string;
  /** Error/help text below the field (already translated). */
  message?: string;
  error?: boolean;
  /** Large rounded digits (OTP, weights). */
  numeric?: boolean;
};

/**
 * Filled iOS-style text field (radius 14, height 52). The fill and the outline differ from both the
 * page and a `Card`, so an empty field is visible wherever it sits (it used to share the card's fill).
 * Outline: grey (≥ 3:1), accent while typing, red with `error`.
 */
export function TextField({ label, message, error, numeric, style, onFocus, onBlur, ...rest }: TextFieldProps) {
  // Text styles at the user's text size (Settings → Appearance), like <Text>.
  const { colors, typography } = useTheme();
  const [focused, setFocused] = useState(false);
  // Large digits only for a value: a "e.g. 120" hint in that size does not fit half a row.
  const large = numeric && !(rest.value === '' && rest.placeholder);
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {label}
        </Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.secondaryLabel}
        selectionColor={colors.tint}
        accessibilityLabel={rest.accessibilityLabel ?? label}
        // Same Dynamic Type cap as <Text variant="metric"> (the scaled typography assumes it).
        maxFontSizeMultiplier={numeric ? MAX_FONT_SCALE.metric : undefined}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          large ? typography.metric : typography.body,
          styles.input,
          {
            backgroundColor: colors.surfaceNested,
            color: colors.label,
            borderColor: error ? colors.destructive : focused ? colors.tint : colors.separatorStrong,
          },
          // Our own ring: the browser's default one is white and hid the accent border.
          focused ? { outlineStyle: 'solid', outlineWidth: 1, outlineColor: error ? colors.destructive : colors.tint } : null,
          style,
        ]}
      />
      {message ? (
        <Text
          variant="footnote"
          color={error ? 'destructive' : 'secondary'}
          role={error ? 'alert' : undefined}
          style={styles.caption}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  caption: { paddingHorizontal: spacing.xs },
  input: {
    minHeight: 52,
    borderRadius: radii.field,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
  },
});
