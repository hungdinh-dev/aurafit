import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Button, GroupedList, ListRow, MIN_TOUCH, Text, TextField, spacing, useTheme } from '@/ui';

import type { MealSlot } from '../analysis';
import { itemNutrients, portionTextOf, trayTotals, type TrayItem } from '../tray';
import { usePortionLabels } from './itemLabels';
import { NutrientSummary } from './NutrientSummary';
import { RowActionButton } from './RowActionButton';

export type TrayReviewProps = {
  items: readonly TrayItem[];
  slot: MealSlot;
  /** "Còn 1.250 kcal hôm nay" after this meal – or null. */
  note: string | null;
  noteColor?: string;
  onEdit: (item: TrayItem) => void;
  onRemove: (item: TrayItem) => void;
  onClear: () => void;
  /** "Lưu cả bữa vào Món của tôi" (combo) – only with an account. */
  canSaveCombo: boolean;
  saveCombo: boolean;
  onSaveCombo: (on: boolean) => void;
  comboName: string;
  onComboName: (name: string) => void;
  /** Default combo name (the foods joined). */
  comboPlaceholder: string;
  onSave: () => void;
  saving: boolean;
  saveDisabled: boolean;
  /** Under the save button: sign in / offline / error. */
  message?: string | null;
  messageColor?: string;
};

/** The tray before saving: totals, every food (tap = portion, trash = remove), save as one meal. */
export function TrayReview(props: TrayReviewProps) {
  const { items, slot, note, noteColor } = props;
  const { t } = useTranslation(['nutrition', 'common']);
  const { colors } = useTheme();
  const f = useFormat();
  const labels = usePortionLabels();
  const totals = trayTotals(items);
  const meal = t(`nutrition:mealsLower.${slot}`);

  return (
    <View style={styles.gap}>
      <NutrientSummary missing={items.flatMap(item => item.food.missing ?? [])} nutrients={totals} note={note} noteColor={noteColor} accessibilityLabel={t('nutrition:tray.totalsA11y')} />

      <GroupedList header={t('nutrition:tray.items', { count: items.length })}>
        {items.map((item) => {
          const n = itemNutrients(item);
          const portion = portionTextOf(item, labels);
          const kcal = t('nutrition:kcalValue', { kcal: f.num(n.kcal) });
          return (
            <View key={item.food.key} style={styles.itemRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('nutrition:tray.editA11y', { name: item.food.name, portion: portion ?? '', kcal: f.num(n.kcal) })}
                onPress={() => props.onEdit(item)}
                style={({ pressed }) => [styles.itemMain, { backgroundColor: pressed ? colors.surfaceNested : 'transparent' }]}>
                <View style={styles.flex}>
                  <Text variant="body" numberOfLines={2}>
                    {item.food.name}
                  </Text>
                  <Text variant="footnote" color="secondary" numberOfLines={2}>
                    {[portion, t(`nutrition:portion.sources.${item.food.source}`)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Text variant="subheadline" color="secondary" numberOfLines={1}>
                  {kcal}
                </Text>
              </Pressable>
              <RowActionButton
                symbol="trash"
                destructive
                accessibilityLabel={t('nutrition:tray.removeA11y', { name: item.food.name })}
                onPress={() => props.onRemove(item)}
              />
            </View>
          );
        })}
      </GroupedList>

      {props.canSaveCombo && items.length > 1 ? (
        <>
          <GroupedList>
            <ListRow
              title={t('nutrition:tray.saveCombo')}
              trailing={
                <Switch
                  value={props.saveCombo}
                  onValueChange={props.onSaveCombo}
                  trackColor={{ true: colors.success, false: colors.fill }}
                  accessibilityLabel={t('nutrition:tray.saveCombo')}
                />
              }
            />
          </GroupedList>
          {props.saveCombo ? (
            <TextField
              value={props.comboName}
              onChangeText={props.onComboName}
              maxLength={120}
              placeholder={props.comboPlaceholder}
              accessibilityLabel={t('nutrition:tray.comboName')}
            />
          ) : null}
        </>
      ) : null}

      <Button
        title={t('nutrition:tray.save', { meal, kcal: f.num(totals.kcal) })}
        symbol="checkmark"
        loading={props.saving}
        disabled={props.saveDisabled}
        onPress={props.onSave}
      />
      {props.message ? (
        <Text variant="footnote" color={props.messageColor ?? 'secondary'} accessibilityLiveRegion="polite">
          {props.message}
        </Text>
      ) : null}
      <Button title={t('nutrition:tray.clear')} variant="plain" destructive symbol="trash" onPress={props.onClear} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.lg },
  flex: { flex: 1, gap: 2 },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.xs },
  itemMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm + 2,
    minHeight: MIN_TOUCH + 16,
  },
});
