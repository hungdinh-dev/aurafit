import { useState, type ComponentRef, type Ref } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { Text, radii, useTheme } from '@/ui';

import { OTP_LENGTH, sanitizeOtp } from './otp';

export type OtpInputProps = {
  value: string;
  onChangeText: (code: string) => void;
  /** Already translated; read by screen readers (the boxes are decorative). */
  accessibilityLabel: string;
  accessibilityHint?: string;
  /** Red rings (wrong code). */
  error?: boolean;
  /** Dimmed and read-only (expired code). */
  disabled?: boolean;
  autoFocus?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
  testID?: string;
};

/**
 * Six digit boxes (LoginOtp.dc.html) over ONE transparent TextInput, so typing, paste, iOS
 * "From Mail" autofill (`oneTimeCode`) and the web `autocomplete="one-time-code"` all go through a
 * single field.
 */
export function OtpInput({
  value,
  onChangeText,
  accessibilityLabel,
  accessibilityHint,
  error = false,
  disabled = false,
  autoFocus,
  ref,
  testID,
}: OtpInputProps) {
  const { colors, typography } = useTheme();
  const [focused, setFocused] = useState(false);
  const digits = value.split('');
  const active = Math.min(digits.length, OTP_LENGTH - 1);

  return (
    <View style={[styles.wrap, disabled ? styles.dimmed : null]}>
      <View aria-hidden style={styles.row}>
        {Array.from({ length: OTP_LENGTH }, (_, i) => {
          // Idle boxes keep a visible edge (≥ 3:1): the strong separator, 1 pt like the mockup.
          const ring = error
            ? { borderColor: colors.destructive, borderWidth: 2 }
            : focused && i === active
              ? { borderColor: colors.tint, borderWidth: 2 }
              : { borderColor: colors.separatorStrong, borderWidth: 1 };
          return (
            <View key={i} style={[styles.box, { backgroundColor: colors.surface }, ring]}>
              <Text style={[typography.metric, styles.digit]}>{digits[i] ?? ''}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={ref}
        testID={testID}
        value={value}
        onChangeText={(text) => onChangeText(sanitizeOtp(text))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        editable={!disabled}
        autoFocus={autoFocus}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoCorrect={false}
        spellCheck={false}
        caretHidden
        contextMenuHidden={false}
        selectionColor="transparent"
        style={[styles.input, Platform.OS === 'web' ? styles.inputWeb : null]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  dimmed: { opacity: 0.45 },
  row: { flexDirection: 'row', gap: 8 },
  box: {
    flex: 1,
    minWidth: 0,
    height: 58,
    borderRadius: radii.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: { fontSize: 26, lineHeight: 32 },
  input: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    color: 'transparent',
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: radii.field,
    padding: 0,
    // ≥ 16 px keeps iPhone Safari from zooming in on focus.
    fontSize: 16,
  },
  inputWeb: { outlineStyle: 'none', caretColor: 'transparent' } as object,
});
