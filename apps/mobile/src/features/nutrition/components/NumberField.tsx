import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { TextField } from '@/ui';

import { FIELD_MAX, type FieldError } from '../manualForm';

export type NumberFieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  /** Limit key for the "too high" message. */
  field: keyof typeof FIELD_MAX;
  error?: FieldError | null;
  /** Help text when there is no error. */
  help?: string;
  placeholder?: string;
  /** Takes an equal share of a row (P · C · F). */
  flex?: boolean;
};

/** Decimal field of the manual-add forms ("1,5" or "1.5"), with its validation message. */
export function NumberField({ label, value, onChangeText, field, error, help, placeholder, flex }: NumberFieldProps) {
  const { t } = useTranslation('nutrition');
  const f = useFormat();
  const message =
    error === 'invalid'
      ? t('manual.errors.invalid')
      : error === 'tooHigh'
        ? t('manual.errors.tooHigh', { max: f.num(FIELD_MAX[field]) })
        : error === 'required'
          ? t('manual.errors.required')
          : help;
  return (
    <View style={flex ? styles.flex : undefined}>
      <TextField
        label={label}
        value={value}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
        inputMode="decimal"
        maxLength={8}
        placeholder={placeholder}
        accessibilityLabel={label}
        error={!!error && error !== 'required'}
        message={message}
      />
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1, minWidth: 0 } });
