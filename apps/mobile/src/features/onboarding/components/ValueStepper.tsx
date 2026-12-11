import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useLanguage } from '@/i18n';
import { MIN_TOUCH, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

const round = (v: number, decimals: number) => Math.round(v * 10 ** decimals) / 10 ** decimals;

/** "65,5" (vi) / "65.5" (en) with a fixed number of decimals; no grouping (years stay "1999"). */
export function formatFixed(value: number, decimals: number, language: 'vi' | 'en'): string {
  const s = value.toFixed(decimals);
  return language === 'vi' ? s.replace('.', ',') : s;
}

export function parseNumber(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) ? n : null;
}

/**
 * Big number with −/+ buttons (height, weight, target weight, birth year – OnbSize/OnbTarget).
 * The number itself is a text field: type a value directly; −/+ step and clamp to [min, max].
 */
export function ValueStepper({
  label,
  value,
  onChange,
  min,
  max,
  step,
  decimals = 0,
  unit,
  invalid = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  unit?: string;
  invalid?: boolean;
}) {
  const { t } = useTranslation('onboarding');
  const { colors, typography } = useTheme();
  const [language] = useLanguage();
  const [editing, setEditing] = useState<string | null>(null);
  const shown = editing ?? formatFixed(value, decimals, language);

  const bump = (dir: 1 | -1) => {
    const next = Math.min(max, Math.max(min, round(value + dir * step, decimals)));
    if (next === value) {
      haptics.warning();
      return;
    }
    haptics.selection();
    setEditing(null);
    onChange(next);
  };

  return (
    <View style={styles.row}>
      <RoundButton symbol="minus" label={t('stepper.decrease', { label })} disabled={value <= min} onPress={() => bump(-1)} />
      <View style={styles.center}>
        <TextInput
          value={shown}
          onFocus={() => setEditing(formatFixed(value, decimals, language))}
          onBlur={() => setEditing(null)}
          onChangeText={(text) => {
            setEditing(text);
            const n = parseNumber(text);
            if (n != null) onChange(round(n, decimals));
          }}
          keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
          inputMode={decimals > 0 ? 'decimal' : 'numeric'}
          selectTextOnFocus
          maxLength={6}
          accessibilityLabel={unit ? `${label} (${unit})` : label}
          selectionColor={colors.tint}
          style={[
            typography.metricLarge,
            styles.input,
            { color: invalid ? colors.warning : colors.label, borderBottomColor: invalid ? colors.warning : colors.separator },
          ]}
          textAlign="center"
        />
        {unit ? (
          <Text variant="title" color="secondary">
            {unit}
          </Text>
        ) : null}
      </View>
      <RoundButton symbol="plus" label={t('stepper.increase', { label })} disabled={value >= max} onPress={() => bump(1)} />
    </View>
  );
}

function RoundButton({
  symbol,
  label,
  disabled,
  onPress,
}: {
  symbol: 'minus' | 'plus';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: colors.fill, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}>
      <SymbolIcon name={symbol} size={18} color="label" weight="semibold" fallback={<PlusMinus kind={symbol} />} />
    </Pressable>
  );
}

/** Drawn −/+ where the symbol font has no glyph (web map, Android). */
function PlusMinus({ kind }: { kind: 'minus' | 'plus' }) {
  const { colors } = useTheme();
  return (
    <View style={styles.glyph}>
      <View style={[styles.glyphH, { backgroundColor: colors.label }]} />
      {kind === 'plus' ? <View style={[styles.glyphV, { backgroundColor: colors.label }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  center: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: spacing.xs },
  input: { minWidth: 96, paddingVertical: spacing.xs, borderBottomWidth: 2, borderRadius: radii.tile },
  round: { width: MIN_TOUCH + 4, height: MIN_TOUCH + 4, borderRadius: (MIN_TOUCH + 4) / 2, alignItems: 'center', justifyContent: 'center' },
  glyph: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  glyphH: { position: 'absolute', width: 14, height: 2.5, borderRadius: 1 },
  glyphV: { position: 'absolute', width: 2.5, height: 14, borderRadius: 1 },
});
