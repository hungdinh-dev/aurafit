import { health } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Text, TextField, haptics, spacing } from '@/ui';

import { parseNumberInput } from '../cardioForm';

/** HRmax used for the zones, with its source and an inline editor for the user's own value. */
export function HrMaxRow({
  hrMax,
  onChange,
}: {
  hrMax: health.HrMaxResolution;
  onChange: (bpm: number | null) => void;
}) {
  const { t } = useTranslation(['health', 'common']);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState(false);

  const source =
    hrMax.source === 'override'
      ? t('health:cardio.zones.hrMaxOverride')
      : hrMax.source === 'age'
        ? t('health:cardio.zones.hrMaxAge', { age: hrMax.age ?? '' })
        : t('health:cardio.zones.hrMaxDefault');

  const save = () => {
    const n = parseNumberInput(text);
    if (n == null || !Number.isInteger(n) || n < health.HR_MAX_LIMITS.min || n > health.HR_MAX_LIMITS.max) {
      setError(true);
      haptics.error();
      return;
    }
    onChange(n);
    haptics.success();
    setEditing(false);
  };

  if (!editing) {
    return (
      <View className="flex-row items-center" style={{ gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="subheadline" weight="600">
            {t('health:cardio.zones.hrMax', { value: hrMax.bpm })}
          </Text>
          <Text variant="caption" color="secondary">
            {source}
          </Text>
        </View>
        <Button
          title={t('common:actions.edit')}
          accessibilityLabel={t('health:cardio.zones.hrMaxEdit')}
          variant="gray"
          size="medium"
          block={false}
          onPress={() => {
            setText(String(hrMax.bpm));
            setError(false);
            setEditing(true);
          }}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <TextField
        label={t('health:cardio.zones.hrMaxLabel')}
        placeholder={t('health:cardio.zones.hrMaxPlaceholder')}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setError(false);
        }}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={3}
        numeric
        error={error}
        message={error ? t('health:cardio.zones.hrMaxError') : undefined}
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <View className="flex-row flex-wrap" style={{ gap: spacing.sm }}>
        <Button title={t('common:actions.save')} variant="tinted" size="medium" block={false} onPress={save} />
        <Button title={t('common:actions.cancel')} variant="plain" size="medium" block={false} onPress={() => setEditing(false)} />
        {hrMax.source === 'override' ? (
          <Button
            title={t('health:cardio.zones.hrMaxReset')}
            variant="plain"
            size="medium"
            block={false}
            onPress={() => {
              onChange(null);
              setEditing(false);
            }}
          />
        ) : null}
      </View>
    </View>
  );
}
