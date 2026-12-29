import { notes } from '@aurafit/core';
import { useState, type ComponentRef } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { MIN_TOUCH, Text, radii, spacing, useTheme } from '@/ui';

/** The text box of a note (boards GC1, GC2). `children` = the button at its end. */
export function NoteField({ ref, value, onChangeText, onSubmit, keepFocus = false, label, hint, background, children }: {
  ref?: React.Ref<ComponentRef<typeof TextInput>>;
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: () => void;
  /** Enter leaves the cursor here, for the next note. */
  keepFocus?: boolean;
  /** For screen readers. */
  label: string;
  hint: string;
  /** Default: the fill of a card. */
  background?: string;
  children?: React.ReactNode;
}) {
  const { colors, typography } = useTheme();
  const [isFocused, setIsFocused] = useState(false);
  return (
    <View style={[styles.box, { backgroundColor: background ?? colors.surfaceNested, borderColor: isFocused ? colors.tint : 'transparent' }]}>
      <View style={styles.text}>
        {value === '' ? (
          // A real placeholder takes the 17 pt of the field (less makes iOS zoom in) and gets cut at 375 pt.
          <View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, styles.hint]}>
            <Text variant="subheadline" color="secondary" numberOfLines={1}>
              {hint}
            </Text>
          </View>
        ) : null}
        <TextInput
          ref={ref}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          blurOnSubmit={!keepFocus}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          accessibilityLabel={label}
          maxLength={notes.NOTE_TITLE_MAX}
          autoComplete="off"
          returnKeyType="done"
          enterKeyHint="done"
          selectionColor={colors.tint}
          style={[typography.body, styles.input, Platform.OS === 'web' ? styles.noRing : null, { color: colors.label }]}
        />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 48,
    borderRadius: radii.inner,
    borderWidth: 2,
    paddingLeft: spacing.md,
  },
  text: { flex: 1, minWidth: 0 },
  hint: { justifyContent: 'center' },
  input: { width: '100%', minHeight: MIN_TOUCH, paddingVertical: 0, paddingHorizontal: 0 },
  // The box shows the focus. Chromium paints an `auto` outline whatever its width, so the style has to go.
  noRing: { outlineStyle: 'none' } as object,
});
