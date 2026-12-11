import { nutrition } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Button, Text, TextField, haptics, spacing, useTheme } from '@/ui';

import { quickTrayFood } from '../foodSources';
import { parseQuickAdd } from '../manualForm';
import type { TrayFood } from '../tray';
import { usePortionLabels } from './itemLabels';
import { NumberField } from './NumberField';
import { NutrientSummary } from './NutrientSummary';

export type QuickAddFormProps = {
  /** Prefilled name (the search text). */
  initialName?: string;
  onSubmit: (food: TrayFood) => void;
};

/**
 * "Thêm nhanh calo" (MyFitnessPal / Lose It! quick add): just a number of kcal, or protein · carb ·
 * fat (kcal = 4·P + 4·C + 9·F when left empty), with an optional name. Goes into the tray.
 */
export function QuickAddForm({ initialName = '', onSubmit }: QuickAddFormProps) {
  const { t } = useTranslation(['nutrition', 'today']);
  const { colors } = useTheme();
  const f = useFormat();
  const labels = usePortionLabels();
  const [fields, setFields] = useState({ name: initialName, kcal: '', protein: '', carb: '', fat: '' });
  const set = (key: keyof typeof fields) => (text: string) => setFields((prev) => ({ ...prev, [key]: text }));
  const res = parseQuickAdd(fields, f.locale);
  const n = res.nutrients;

  const note = res.kcalFromMacros && n
    ? t('nutrition:manual.kcalFromMacros', { kcal: f.num(n.kcal) })
    : res.mismatchKcal != null
      ? t('nutrition:manual.mismatch', { kcal: f.num(res.mismatchKcal) })
      : null;

  const submit = () => {
    if (!n) return;
    haptics.light();
    onSubmit(quickTrayFood(res.name || t('nutrition:manual.quickDefaultName'), n, labels));
  };

  return (
    <View style={styles.gap}>
      <Text variant="subheadline" color="secondary">
        {t('nutrition:manual.quickIntro')}
      </Text>
      <TextField
        label={t('nutrition:manual.nameOptional')}
        value={fields.name}
        onChangeText={set('name')}
        placeholder={t('nutrition:manual.quickDefaultName')}
        accessibilityLabel={t('nutrition:manual.nameOptional')}
        maxLength={80}
        returnKeyType="next"
      />
      <NumberField
        label={t('nutrition:manual.kcal')}
        field="kcal"
        value={fields.kcal}
        onChangeText={set('kcal')}
        error={res.errors.kcal === 'required' ? null : res.errors.kcal}
        help={t('nutrition:manual.kcalHelp')}
      />
      <View style={styles.row}>
        <NumberField flex label={t('nutrition:manual.protein')} field="protein" value={fields.protein} onChangeText={set('protein')} error={res.errors.protein} />
        <NumberField flex label={t('nutrition:manual.carb')} field="carb" value={fields.carb} onChangeText={set('carb')} error={res.errors.carb} />
        <NumberField flex label={t('nutrition:manual.fat')} field="fat" value={fields.fat} onChangeText={set('fat')} error={res.errors.fat} />
      </View>
      {note ? (
        <Text
          variant="footnote"
          color={res.mismatchKcal != null ? colors.warning : 'secondary'}
          accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
      <NutrientSummary nutrients={n ?? nutrition.zeroNutrients()} accessibilityLabel={t('nutrition:portion.nutritionA11y')} />
      <Button
        title={t('nutrition:portion.add', { kcal: f.num(n?.kcal ?? 0) })}
        symbol="plus"
        disabled={!n}
        onPress={submit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
});
