import { nutrition } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Button, Card, Chip, MIN_TOUCH, SegmentedControl, SymbolIcon, Text, haptics, radii, spacing, useTheme, type SFSymbol } from '@/ui';

import { useCurrentTargets } from '../api';
import { energySplit, labelRows, vddCode, type LabelRow } from '../foodLabel';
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
  itemExtras,
  itemNutrients,
  portionTextOf,
  servingRefText,
  servingsOf,
  type TrayItem,
  type TrayMode,
} from '../tray';
import { usePortionLabels } from './itemLabels';

export type PortionEditorProps = {
  /** Item to edit (a new item starts at one serving). */
  initial: TrayItem;
  /** The item is already in the tray ("Cập nhật" + "Bỏ khỏi bữa"). */
  editing: boolean;
  onSubmit: (item: TrayItem) => void;
  onRemove?: () => void;
};

const QUICK = nutrition.PORTION_MULTIPLIERS;
/** A VDD serving above this is flagged: often a whole plate, pot or a serving for several people. */
export const LARGE_SERVING_KCAL = 700;

/**
 * Food detail before it goes into the tray (canvas screen 90, NUT-13): name and source, kcal with
 * the share of the day's target, protein / carb / fat with their share of energy, the portion
 * (servings or grams, −/+, typed amount, ½ · 1 · 1½ · 2) and the nutrition label for that
 * portion. Dish photo and dish score (NUT-19 / NUT-20) are not built yet.
 */
export function PortionEditor({ initial, editing, onSubmit, onRemove }: PortionEditorProps) {
  const { t } = useTranslation(['nutrition', 'common', 'today']);
  const { colors, typography } = useTheme();
  const f = useFormat();
  const labels = usePortionLabels();
  const targetKcal = useCurrentTargets().data?.current?.kcal ?? null;
  const [item, setItem] = useState<TrayItem>(initial);
  const [text, setText] = useState(() => formatDecimal(initial.amount, f.locale));
  const { food } = item;
  const gram = item.mode === 'gram';
  const liquid = isLiquid(food);
  const valid = isValidAmount(item.mode, item.amount);
  const n = itemNutrients(item);
  const missing = food.missing ?? [];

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
  // What the kcal and the label are for: "1½ đĩa (≈ 600 g)" or "150 g".
  const portionFor = portionText ?? (valid && gram ? `${f.num(item.amount)} ${liquid ? 'ml' : 'g'}` : null);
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
  const code = vddCode(food.builtinId);
  // VDD dishes: what "1 phần" means, a warning for big servings, the same food per 100 g.
  const vdd = !food.logged ? food.vdd ?? null : null;
  const region = t(`nutrition:add.vddRegion.${vdd?.region ?? 'VPF'}`);
  const vddKcal = f.num(food.per.kcal);
  const servingNote = vdd
    ? vdd.estimated && food.serving?.grams
      ? t('nutrition:add.vddServingEstimated', { region, kcal: vddKcal, weight: nutrition.weightText(food.serving.grams, isLiquid(food)) })
      : t('nutrition:add.vddServing', { region, kcal: vddKcal })
    : null;
  const large = !!vdd && food.per.kcal >= LARGE_SERVING_KCAL;
  const per100 = vdd?.per100 ?? null;
  const usePer100 = () => {
    if (!per100) return;
    haptics.selection();
    setItem({ food: per100, mode: 'gram', amount: 100 });
    setText(formatDecimal(100, f.locale));
  };

  // Energy card and nutrition label.
  const split = energySplit(n, missing);
  const dayPct = targetKcal && valid ? Math.round((n.kcal / targetKcal) * 100) : null;
  const macros = [
    ['protein', n.protein_g, split.protein, colors.data.protein],
    ['carb', n.carb_g, split.carb, colors.data.carb],
    ['fat', n.fat_g, split.fat, colors.data.fat],
  ] as const;
  const macroText = (key: string, g: number) => (missing.includes(`${key}_g`) ? '—' : t('nutrition:grams', { g: f.num(g, 1) }));
  const rows = labelRows(n, itemExtras(item), missing);
  const rowValue = (r: LabelRow) =>
    r.value == null ? '—' : r.unit === 'kcal' ? `${f.num(r.value)} kcal` : `${f.num(r.value, r.unit === 'g' ? 1 : 0)} ${r.unit}`;
  const energyA11y = [
    t('nutrition:kcalValue', { kcal: f.num(n.kcal) }),
    portionFor,
    dayPct != null ? t('nutrition:portion.dayShare', { pct: f.num(dayPct) }) : null,
    ...macros.map(([key, g, pct]) =>
      [`${t(`today:macros.${key}`)} ${macroText(key, g)}`, pct != null ? t('nutrition:portion.energyShare', { pct: f.num(pct) }) : null]
        .filter(Boolean)
        .join(', '),
    ),
  ]
    .filter(Boolean)
    .join('; ');

  return (
    <View style={styles.gap}>
      <View style={styles.head}>
        <Text variant="largeTitle" accessibilityRole="header">
          {food.name}
        </Text>
        <Text variant="subheadline" color="secondary">
          {meta}
        </Text>
        {code ? (
          <View style={styles.sourceRow}>
            <SymbolIcon name="checkmark.seal.fill" size={15} color={colors.tint} />
            <Text variant="footnote" color="tint" style={styles.flex}>
              {t('nutrition:portion.sourceVdd', { code })}
            </Text>
          </View>
        ) : null}
      </View>

      <Card style={styles.energy}>
        <View accessible accessibilityLabel={`${t('nutrition:portion.nutritionA11y')}: ${energyA11y}`} accessibilityLiveRegion="polite" style={styles.energyInner}>
          <View style={styles.kcalRow}>
            <View style={styles.kcalLine}>
              <Text variant="metric">{f.num(n.kcal)}</Text>
              <Text variant="subheadline" color="secondary">
                {t('nutrition:kcal')}
              </Text>
            </View>
            <View style={styles.flex}>
              {portionFor ? (
                <Text variant="footnote" color="secondary" align="right">
                  {portionFor}
                </Text>
              ) : null}
              {dayPct != null ? (
                <Text variant="footnote" color="secondary" align="right">
                  {t('nutrition:portion.dayShare', { pct: f.num(dayPct) })}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={styles.macros}>
            {macros.map(([key, g, pct, color]) => (
              <View key={key} style={styles.macro}>
                <View style={styles.macroName}>
                  <View style={[styles.dot, { backgroundColor: color }]} />
                  <Text variant="footnote" color="secondary">
                    {t(`today:macros.${key}`)}
                  </Text>
                </View>
                <Text variant="headline">{macroText(key, g)}</Text>
                {pct != null ? (
                  <Text variant="caption" color="secondary">
                    {t('nutrition:portion.energyShare', { pct: f.num(pct) })}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      </Card>

      <View style={styles.portion}>
        <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.section}>
          {t('nutrition:portion.title')}
        </Text>
        {servingNote ? (
          <Text variant="footnote" color="secondary">
            {servingNote}
          </Text>
        ) : null}
        {large ? (
          <Text variant="footnote" color="warning">
            {t('nutrition:add.vddLarge', { kcal: vddKcal })}
          </Text>
        ) : null}

        {per100 ? (
          <Pressable
            accessibilityRole="button"
            onPress={usePer100}
            style={({ pressed }) => [styles.altRow, { backgroundColor: colors.fill, opacity: pressed ? 0.6 : 1 }]}>
            <SymbolIcon name="scalemass" size={18} color={colors.tint} />
            <Text variant="subheadline" color="tint" style={styles.flex}>
              {t('nutrition:add.vddUse100', { name: per100.name, kcal: f.num(per100.per.kcal) })}
            </Text>
          </Pressable>
        ) : null}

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
      </View>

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

      <Card padding={0} style={styles.label}>
        <View style={styles.labelHead}>
          <Text variant="headline" accessibilityRole="header">
            {t('nutrition:portion.labelTitle')}
          </Text>
          {portionFor ? (
            <Text variant="footnote" color="secondary">
              {t('nutrition:portion.labelFor', { text: portionFor })}
            </Text>
          ) : null}
        </View>
        {rows.map((r, i) => {
          const sub = r.level === 1;
          return (
            <View
              key={r.key}
              accessible
              accessibilityLabel={`${t(`nutrition:portion.rows.${r.key}`)}: ${r.value == null ? t('nutrition:portion.noData') : rowValue(r)}`}
              style={[
                styles.labelRow,
                sub && styles.labelSub,
                i > 0 && !sub ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null,
              ]}>
              <Text variant={sub ? 'subheadline' : 'body'} color={sub ? 'secondary' : 'label'} weight={r.bold ? '600' : undefined} style={styles.flex}>
                {t(`nutrition:portion.rows.${r.key}`)}
              </Text>
              <Text variant={sub ? 'subheadline' : 'body'} color={r.value == null ? 'secondary' : 'label'} weight={r.bold ? '700' : '600'} style={styles.num}>
                {rowValue(r)}
              </Text>
            </View>
          );
        })}
        <Text variant="footnote" color="secondary" style={styles.labelFoot}>
          {t('nutrition:portion.microLater')}
        </Text>
      </Card>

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
  flex: { flex: 1 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  energy: { gap: spacing.md },
  energyInner: { gap: spacing.md },
  kcalRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  kcalLine: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  macros: { flexDirection: 'row', gap: spacing.md },
  macro: { flex: 1, gap: 2 },
  macroName: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  portion: { gap: spacing.sm },
  section: { paddingHorizontal: spacing.xs },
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
  altRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.field },
  quick: { flexDirection: 'row', gap: spacing.sm },
  quickChip: { flex: 1, justifyContent: 'center', minHeight: MIN_TOUCH },
  label: { paddingVertical: spacing.sm },
  labelHead: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: 2 },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, minHeight: 40, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  labelSub: { paddingLeft: spacing.lg * 2, minHeight: 34, paddingVertical: 6 },
  labelFoot: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  num: { fontVariant: ['tabular-nums'] },
});
