import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import { Button, GroupedList, ListRow, Text, TextField, haptics, spacing, useTheme } from '@/ui';

import type { MealSlot } from '../analysis';
import { useCreateSavedFood } from '../api';
import { customTrayFood } from '../foodSources';
import { parseCreateFood, type CreateFoodFields } from '../manualForm';
import type { TrayFood } from '../tray';
import { usePortionLabels } from './itemLabels';
import { NumberField } from './NumberField';

export type CreateFoodFormProps = {
  /** Prefilled name (the search text). */
  initialName?: string;
  slot: MealSlot;
  /** Saving to My foods needs an account and a connection. */
  canSave: boolean;
  /** Why saving is off (sign in / offline) – shown under the buttons. */
  saveBlockedReason?: string | null;
  /** Called after the choice: the food (saved or one-off) and whether to add 1 serving to the tray. */
  onDone: (food: TrayFood, result: { saved: boolean; addToTray: boolean }) => void;
};

const EMPTY: CreateFoodFields = {
  name: '',
  serving: '',
  grams: '',
  kcal: '',
  protein: '',
  carb: '',
  fat: '',
  fiber: '',
  sugar: '',
  sodium: '',
};

/**
 * "Tạo món mới" (MyFitnessPal "Create food", Cronometer custom food): name, serving, weight and the
 * nutrients of one serving from a label or a recipe. "Lưu vào Món của tôi" keeps it for next time
 * (`saved_foods`, kind item); "Chỉ thêm vào bữa" uses it once.
 */
export function CreateFoodForm({ initialName = '', slot, canSave, saveBlockedReason, onDone }: CreateFoodFormProps) {
  const { t } = useTranslation(['nutrition', 'common']);
  const { colors } = useTheme();
  const f = useFormat();
  const labels = usePortionLabels();
  const create = useCreateSavedFood();
  const [fields, setFields] = useState<CreateFoodFields>({ ...EMPTY, name: initialName });
  const [details, setDetails] = useState(false);
  const [addToTray, setAddToTray] = useState(true);
  const [failed, setFailed] = useState(false);
  const { allowLeave } = useUnsavedChangesGuard(JSON.stringify(fields) !== JSON.stringify({ ...EMPTY, name: initialName }));
  const set = (key: keyof CreateFoodFields) => (text: string) => setFields((prev) => ({ ...prev, [key]: text }));
  const defaultUnit = labels.unitLabel('serving', 1);
  const res = parseCreateFood(fields, f.locale, defaultUnit);

  const asFood = (saved: Parameters<typeof customTrayFood>[0]['saved']) =>
    customTrayFood({ name: res.name, serving: res.serving, nutrients: res.nutrients!, saved, labels });

  const save = () => {
    if (!res.valid || !res.nutrients || !canSave) return;
    setFailed(false);
    create.mutate(
      { name: res.savedName, nutrients: res.nutrients, slot },
      {
        onSuccess: (row) => {
          haptics.success();
          allowLeave();
          onDone(asFood(row), { saved: true, addToTray });
        },
        onError: () => {
          haptics.error();
          setFailed(true);
        },
      },
    );
  };

  const addOnly = () => {
    if (!res.valid || !res.nutrients) return;
    haptics.light();
    allowLeave();
    onDone(asFood(null), { saved: false, addToTray: true });
  };

  const note =
    res.kcalFromMacros && res.nutrients
      ? t('nutrition:manual.kcalFromMacros', { kcal: f.num(res.nutrients.kcal) })
      : res.mismatchKcal != null
        ? t('nutrition:manual.mismatch', { kcal: f.num(res.mismatchKcal) })
        : null;

  return (
    <View style={styles.gap}>
      <TextField
        label={t('nutrition:manual.name')}
        value={fields.name}
        onChangeText={set('name')}
        placeholder={t('nutrition:manual.namePlaceholder')}
        accessibilityLabel={t('nutrition:manual.name')}
        maxLength={80}
        error={res.nameError === 'tooHigh'}
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField
            label={t('nutrition:manual.serving')}
            value={fields.serving}
            onChangeText={set('serving')}
            placeholder={t('nutrition:manual.servingPlaceholder')}
            accessibilityLabel={t('nutrition:manual.serving')}
            maxLength={30}
            error={!!res.servingError}
            message={res.servingError ? t('nutrition:manual.errors.serving') : t('nutrition:manual.servingHelp')}
          />
        </View>
        <NumberField
          flex
          label={t('nutrition:manual.grams')}
          field="grams"
          value={fields.grams}
          onChangeText={set('grams')}
          error={res.gramsError}
          help={t('nutrition:manual.gramsHelp')}
        />
      </View>

      <Text variant="headline" accessibilityRole="header" style={styles.section}>
        {t('nutrition:manual.perServing', {
          serving: res.serving ? `${f.num(res.serving.qty, 2)} ${res.serving.unit}` : `1 ${defaultUnit}`,
        })}
      </Text>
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
        <Text variant="footnote" color={res.mismatchKcal != null ? colors.warning : 'secondary'} accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}

      {details ? (
        <View style={styles.row}>
          <NumberField flex label={t('nutrition:manual.fiber')} field="fiber" value={fields.fiber} onChangeText={set('fiber')} error={res.errors.fiber} />
          <NumberField flex label={t('nutrition:manual.sugar')} field="sugar" value={fields.sugar} onChangeText={set('sugar')} error={res.errors.sugar} />
          <NumberField flex label={t('nutrition:manual.sodium')} field="sodium" value={fields.sodium} onChangeText={set('sodium')} error={res.errors.sodium} />
        </View>
      ) : (
        <Button title={t('nutrition:manual.moreDetails')} variant="plain" symbol="plus" block={false} onPress={() => setDetails(true)} style={styles.start} />
      )}

      <GroupedList>
        <ListRow
          title={t('nutrition:manual.addServing')}
          trailing={
            <Switch
              value={addToTray}
              onValueChange={setAddToTray}
              trackColor={{ true: colors.success, false: colors.fill }}
              accessibilityLabel={t('nutrition:manual.addServing')}
            />
          }
        />
      </GroupedList>

      <Button
        title={t('nutrition:manual.saveToMine')}
        symbol="star"
        loading={create.isPending}
        disabled={!res.valid || !canSave}
        onPress={save}
      />
      <Button title={t('nutrition:manual.addOnly')} variant="tinted" disabled={!res.valid || create.isPending} onPress={addOnly} />
      {failed ? (
        <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
          {t('common:errors.generic')}
        </Text>
      ) : null}
      {!canSave && saveBlockedReason ? (
        <Text variant="footnote" color="secondary">
          {saveBlockedReason}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  flex: { flex: 1, minWidth: 0 },
  start: { alignSelf: 'flex-start' },
  section: { marginTop: spacing.sm },
});
