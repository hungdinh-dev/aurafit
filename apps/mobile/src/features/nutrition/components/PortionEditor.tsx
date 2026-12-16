import { nutrition } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Button, Card, Chip, MIN_TOUCH, SegmentedControl, SymbolIcon, Text, haptics, radii, spacing, useTheme, type SFSymbol } from '@/ui';

import { formatDecimal, parseDecimal } from '../numberInput';
import { stepAmount } from '../portion';
import {
  MAX_GRAMS,
  MAX_SERVINGS,
  MIN_GRAMS,
  MIN_SERVINGS,
  canUseGrams,
  convertMode,
  gramsPerServing,
  isLiquid,
  isValidAmount,
  isWeightOnly,
  itemNutrients,
  portionTextOf,
  servingRefText,
  servingsOf,
  type TrayItem,
  type TrayMode,
} from '../tray';
import { usePortionLabels } from './itemLabels';
import { NutrientSummary } from './NutrientSummary';

export type PortionEditorProps = {
  /** Item to edit (a new item starts at one serving). */
  initial: TrayItem;
  /** The item is already in the tray ("Cập nhật" + "Bỏ khỏi bữa"). */
  editing: boolean;
  onSubmit: (item: TrayItem) => void;
  onRemove?: () => void;
};

const QUICK = nutrition.PORTION_MULTIPLIERS;

/**
 * Portion of one food before it goes into the tray (MyFitnessPal "serving size", MacroFactor
 * serving picker): servings or grams, −/+ stepper, typed amount, ½ · 1 · 1½ · 2 and a live
 * kcal / P / C / F preview. Built-in foods are labelled as estimates.
 */
export function PortionEditor({ initial, editing, onSubmit, onRemove }: PortionEditorProps) {
  const { t } = useTranslation(['nutrition', 'common']);
  const { colors, typography } = useTheme();
  const f = useFormat();
  const labels = usePortionLabels();
  const [item, setItem] = useState<TrayItem>(initial);
  const [text, setText] = useState(() => formatDecimal(initial.amount, f.locale));
  const { food } = item;
  const gram = item.mode === 'gram';
  const liquid = isLiquid(food);
  const valid = isValidAmount(item.mode, item.amount);
  const n = itemNutrients(item);

  const setAmount = (amount: number) => {
    setItem((prev) => ({ ...prev, amount }));
    setText(formatDecimal(amount, f.locale));
  };
  const onType = (s: string) => {
    setText(s);
    const v = parseDecimal(s, f.locale);
    setItem((prev) => ({ ...prev, amount: v ?? Number.NaN }));
  };
  const step = (dir: 1 | -1) => {
    haptics.selection();
    const current = Number.isFinite(item.amount) ? item.amount : gram ? 100 : 1;
    setAmount(stepAmount(gram ? 'gram' : 'serving', current, dir));
  };
  const setMode = (mode: TrayMode) => {
    const next = convertMode({ ...item, amount: Number.isFinite(item.amount) ? item.amount : 1 }, mode);
    setItem(next);
    setText(formatDecimal(next.amount, f.locale));
  };

  const unitText = gram
    ? liquid
      ? 'ml'
      : 'g'
    : food.serving && food.serving.qty === 1
      ? nutrition.servingUnitLabel(food.serving, item.amount, labels.lang)
      : labels.unitLabel('serving', item.amount);
  // Servings: "1½ đĩa (≈ 600 g)"; grams: the same food in servings, nothing for "100 g" foods.
  const portionText = !valid
    ? null
    : !gram
      ? portionTextOf(item, labels)
      : isWeightOnly(food)
        ? null
        : portionTextOf({ ...item, mode: 'serving', amount: servingsOf(item) }, labels);
  const refText = servingRefText(food, labels);
  // ½ · 1 · 1½ · 2 servings – in grams when entering a weight.
  const servingGrams = gramsPerServing(food) ?? 100;
  const quick = gram ? QUICK.map((m) => Math.round(m * servingGrams)) : [...QUICK];
  const min = gram ? MIN_GRAMS : MIN_SERVINGS;
  const max = gram ? MAX_GRAMS : MAX_SERVINGS;
  const fromVdd = food.builtinId?.startsWith('vdd:');
  const source = t(`nutrition:portion.sources.${food.source}`);
  const meta = fromVdd && !food.logged
    ? food.builtinId?.startsWith('vdd:dish:') ? t('nutrition:add.vddDish') : t('nutrition:add.vddIngredient')
    : [source, refText ? t('nutrition:portion.oneServing', { text: refText }) : null].filter(Boolean).join(' · ');

  return (
    <View style={styles.gap}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          {food.name}
        </Text>
        <Text variant="footnote" color="secondary">
          {meta}
        </Text>
      </View>

      {canUseGrams(food) && !isWeightOnly(food) ? (
        <SegmentedControl
          accessibilityLabel={t('nutrition:portion.modeA11y')}
          value={item.mode}
          onChange={setMode}
          options={[
            { value: 'serving', label: t('nutrition:portion.byServing') },
            { value: 'gram', label: liquid ? t('nutrition:portion.byVolume') : t('nutrition:portion.byWeight') },
          ]}
        />
      ) : null}

      <Card style={styles.amountCard}>
        <View style={styles.stepRow}>
          <StepButton symbol="minus" label={t('nutrition:portion.less')} onPress={() => step(-1)} />
          <View style={styles.amount}>
            <View style={styles.amountLine}>
              <TextInput
                value={text}
                onChangeText={onType}
                keyboardType="decimal-pad"
                inputMode="decimal"
                selectTextOnFocus
                maxLength={6}
                accessibilityLabel={t('nutrition:portion.amountA11y', { unit: unitText })}
                placeholderTextColor={colors.tertiaryLabel}
                selectionColor={colors.tint}
                maxFontSizeMultiplier={1.4}
                style={[
                  typography.metric,
                  styles.input,
                  {
                    color: colors.label,
                    backgroundColor: colors.surfaceNested,
                    borderColor: valid ? 'transparent' : colors.destructive,
                  },
                ]}
              />
              <Text variant="headline" color="secondary" numberOfLines={1} style={styles.unit}>
                {unitText}
              </Text>
            </View>
            {portionText ? (
              <Text variant="footnote" color="secondary" align="center">
                {t('nutrition:portion.summary', { text: portionText })}
              </Text>
            ) : null}
          </View>
          <StepButton symbol="plus" label={t('nutrition:portion.more')} onPress={() => step(1)} />
        </View>
        <View style={styles.quick} accessibilityLabel={t('nutrition:portion.quickA11y')}>
          {quick.map((q, i) => {
            const on = Math.abs(item.amount - q) < (gram ? 0.5 : 0.01);
            const label = gram ? `${q} ${liquid ? 'ml' : 'g'}` : nutrition.formatQty(q, labels.decimal);
            return <Chip key={`${i}-${q}`} label={label} selected={on} onPress={() => setAmount(q)} style={styles.quickChip} />;
          })}
        </View>
        {!valid ? (
          <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
            {t('nutrition:portion.invalid', { min: f.num(min, 1), max: f.num(max) })}
          </Text>
        ) : null}
      </Card>

      <NutrientSummary nutrients={n} missing={food.missing} details accessibilityLabel={t('nutrition:portion.nutritionA11y')} />

      <Button
        title={editing ? t('nutrition:portion.update', { kcal: f.num(n.kcal) }) : t('nutrition:portion.add', { kcal: f.num(n.kcal) })}
        symbol={editing ? 'checkmark' : 'plus'}
        disabled={!valid}
        onPress={() => {
          haptics.light();
          onSubmit(item);
        }}
      />
      {editing && onRemove ? (
        <Button title={t('nutrition:portion.remove')} variant="plain" destructive symbol="trash" onPress={onRemove} />
      ) : null}

      {food.source === 'builtin' ? (
        <Text variant="footnote" color="secondary">
          {fromVdd ? t('nutrition:add.vddNote') : t('nutrition:portion.estimate')}
        </Text>
      ) : null}
    </View>
  );
}

function StepButton({ symbol, label, onPress }: { symbol: SFSymbol; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.stepBtn, { backgroundColor: colors.fill, opacity: pressed ? 0.6 : 1 }]}>
      <SymbolIcon name={symbol} size={18} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.lg },
  head: { gap: spacing.xs },
  amountCard: { gap: spacing.md },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepBtn: { width: MIN_TOUCH + 4, height: MIN_TOUCH + 4, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  amount: { flex: 1, alignItems: 'center', gap: spacing.xs },
  amountLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    minWidth: 84,
    maxWidth: 120,
    minHeight: MIN_TOUCH + 4,
    borderRadius: radii.field,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    textAlign: 'center',
  },
  unit: { flexShrink: 1 },
  quick: { flexDirection: 'row', gap: spacing.sm },
  quickChip: { flex: 1, justifyContent: 'center', minHeight: MIN_TOUCH },
});
