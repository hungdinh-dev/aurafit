import { nutrition } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFormat } from '@/features/coach/lib/format';
import { Button, Card, Chip, GlassButton, GlassSurface, MIN_TOUCH, SymbolIcon, Text, dialog, haptics, radii, spacing, useTheme } from '@/ui';

import { MEAL_SLOTS, type MealSlot } from '../analysis';
import { useCreateSavedFood, useDeleteSavedFood, useFoodPhoto, useRemoveFoodPhoto, useSavedFoods, useSetFoodPhoto } from '../api';
import { compressMealPhoto, pickMealPhoto } from '../draft';
import { energySplit, foodPhotoKey, itemWater, labelRows, scoreItem, vddCode, type LabelRow } from '../foodLabel';
import { formatDecimal, parseDecimal } from '../numberInput';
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
import { FoodThumb } from './FoodThumb';
import { usePortionLabels } from './itemLabels';
import { ScoreBar, bandColor, useScoreText } from './scoreText';

/** What the goal-fit line needs; null before the user has a plan. */
export type FitContext = {
  targetKcal: number;
  targetProtein_g: number | null;
  /** Already in this meal today (logged + tray, without this food). */
  slotKcal: number;
  slotProtein_g: number;
  goal: nutrition.GoalType | null;
};

export type FoodDetailProps = {
  initial: TrayItem;
  /** The item is already in the tray ("Cập nhật" + "Bỏ khỏi bữa"). */
  editing: boolean;
  slot: MealSlot;
  onSlot: (slot: MealSlot) => void;
  fit: FitContext | null;
  signedIn: boolean;
  onSubmit: (item: TrayItem) => void;
  onRemove?: () => void;
  onBack: () => void;
  onClose: () => void;
  /** Opens screen 91 for what is on screen. */
  onWhy: (item: TrayItem) => void;
  onMessage: (text: string) => void;
};

const QUICK = nutrition.PORTION_MULTIPLIERS;
/** A VDD serving above this is flagged: often a whole plate, pot or a serving for several people. */
export const LARGE_SERVING_KCAL = 700;
const HERO = 260;
const PROTEIN_GOALS: readonly nutrition.GoalType[] = ['lose_fat', 'recomp', 'gain_muscle'];

/**
 * Chi tiết món trước khi thêm (canvas screen 90 · NUT-13 · NUT-19 · NUT-20): the user's photo or
 * the dish picture with back, save and photo buttons; name and source; kcal with the share of the
 * day; protein / carb / fat with their share of energy; the dish score with goal fit (→ 91); the
 * portion as amount + unit with ½ · 1 · 1½ · 2; the nutrition label for that portion; and a bar
 * that stays at the bottom to pick the meal and add.
 */
export function FoodDetail({ initial, editing, slot, onSlot, fit, signedIn, onSubmit, onRemove, onBack, onClose, onWhy, onMessage }: FoodDetailProps) {
  const { t } = useTranslation(['nutrition', 'common', 'today']);
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const f = useFormat();
  const labels = usePortionLabels();
  const scoreText = useScoreText();
  const [item, setItem] = useState<TrayItem>(initial);
  const [text, setText] = useState(() => formatDecimal(initial.amount, f.locale));
  const { food } = item;
  const gram = item.mode === 'gram';
  const liquid = isLiquid(food);
  const valid = isValidAmount(item.mode, item.amount);
  const n = itemNutrients(item);
  const missing = food.missing ?? [];

  // ---------------------------------------------------------------- photo and My foods
  const photoKey = foodPhotoKey(food);
  const photo = useFoodPhoto(signedIn ? photoKey : null);
  const setPhoto = useSetFoodPhoto();
  const removePhoto = useRemoveFoodPhoto();
  const photoPath = photo.data ?? null;
  const saved = useSavedFoods();
  const createSaved = useCreateSavedFood();
  const deleteSaved = useDeleteSavedFood();
  const savedName = nutrition.encodeSavedFoodName(food.name, food.serving);
  const savedRow =
    food.source === 'mine' && food.savedFood
      ? (saved.data ?? []).find((s) => s.id === food.savedFood!.id) ?? null
      : (saved.data ?? []).find((s) => s.name === savedName || s.name === food.name) ?? null;
  const isSaved = !!savedRow;
  const canSave = signedIn && !food.parts?.length && !food.logged;

  const toggleSaved = async () => {
    if (!signedIn) return onMessage(t('nutrition:foodDetail.signInToSave'));
    haptics.light();
    if (savedRow) {
      const ok = await dialog.confirm({
        title: t('nutrition:foodDetail.unsaveTitle'),
        message: t('nutrition:foodDetail.unsaveMessage', { name: food.name }),
        confirmLabel: t('nutrition:foodDetail.saved'),
        cancelLabel: t('common:actions.cancel'),
        destructive: true,
      });
      if (!ok) return;
      deleteSaved.mutate(savedRow.id, { onSuccess: () => onMessage(t('nutrition:foodDetail.unsavedToast', { name: food.name })) });
      return;
    }
    createSaved.mutate(
      { name: savedName, nutrients: food.per, slot },
      {
        onSuccess: () => onMessage(t('nutrition:foodDetail.savedToast', { name: food.name })),
        onError: () => onMessage(t('common:errors.generic')),
      },
    );
  };

  const openPhoto = async () => {
    if (!signedIn || !photoKey) return onMessage(t('nutrition:foodDetail.signInToSave'));
    const choice = await dialog.choose<'camera' | 'library' | 'remove'>({
      title: t('nutrition:foodDetail.photoTitle'),
      message: t('nutrition:foodDetail.photoMessage'),
      options: [
        { label: t('nutrition:foodDetail.takePhoto'), value: 'camera' },
        { label: t('nutrition:foodDetail.pickPhoto'), value: 'library' },
        ...(photoPath ? [{ label: t('nutrition:foodDetail.removePhoto'), value: 'remove' as const, destructive: true }] : []),
      ],
      cancelLabel: t('common:actions.cancel'),
    });
    if (!choice) return;
    if (choice === 'remove') {
      if (!photoPath) return;
      removePhoto.mutate(
        { foodKey: photoKey, path: photoPath },
        { onSuccess: () => onMessage(t('nutrition:foodDetail.photoRemoved')), onError: () => onMessage(t('nutrition:foodDetail.photoError')) },
      );
      return;
    }
    const picked = await pickMealPhoto(choice);
    if (!picked) return;
    if ('error' in picked) return onMessage(t('nutrition:foodDetail.photoPermission'));
    try {
      const uri = await compressMealPhoto(picked.uri);
      await setPhoto.mutateAsync({ foodKey: photoKey, localUri: uri, previous: photoPath });
      haptics.success();
      onMessage(t('nutrition:foodDetail.photoSaved'));
    } catch {
      onMessage(t('nutrition:foodDetail.photoError'));
    }
  };

  // ---------------------------------------------------------------- amount
  const setAmount = (amount: number) => {
    haptics.selection();
    setItem((prev) => ({ ...prev, amount }));
    setText(formatDecimal(amount, f.locale));
  };
  const onType = (s: string) => {
    setText(s);
    const v = parseDecimal(s, f.locale);
    setItem((prev) => ({ ...prev, amount: v ?? Number.NaN }));
  };
  const setMode = (mode: TrayMode) => {
    const next = convertMode({ ...item, amount: Number.isFinite(item.amount) ? item.amount : 1 }, mode);
    setItem(next);
    setText(formatDecimal(next.amount, f.locale));
  };

  const servingUnit =
    food.serving && food.serving.qty === 1 ? nutrition.servingUnitLabel(food.serving, 1, labels.lang) : labels.unitLabel('serving', 1);
  const perServingGrams = gramsPerServing(food);
  const weightUnit = liquid ? 'ml' : 'g';
  const servingOption = perServingGrams
    ? t('nutrition:foodDetail.unitServing', { unit: servingUnit, weight: `${f.num(perServingGrams)} ${weightUnit}` })
    : servingUnit;
  const gramOption = liquid ? t('nutrition:foodDetail.ml') : t('nutrition:foodDetail.gram');
  const twoUnits = canUseGrams(food) && !isWeightOnly(food);
  const unitLabel = gram ? gramOption : servingOption;
  const pickUnit = async () => {
    if (!twoUnits) return;
    const next = await dialog.choose<TrayMode>({
      title: t('nutrition:foodDetail.unitTitle'),
      options: [
        { label: servingOption, value: 'serving' },
        { label: gramOption, value: 'gram' },
      ],
      cancelLabel: t('common:actions.cancel'),
    });
    if (next) setMode(next);
  };

  // "1½ đĩa (≈ 600 g)" or "150 g".
  const portionText = !valid
    ? null
    : !gram
      ? portionTextOf(item, labels)
      : isWeightOnly(food)
        ? null
        : portionTextOf({ ...item, mode: 'serving', amount: servingsOf(item) }, labels);
  const portionFor = portionText ?? (valid && gram ? `${f.num(item.amount)} ${weightUnit}` : null);
  const refText = servingRefText(food, labels);
  const quick = gram ? QUICK.map((m) => Math.round(m * (perServingGrams ?? 100))) : [...QUICK];
  const min = gram ? MIN_GRAMS : MIN_SERVINGS;
  const max = gram ? MAX_GRAMS : MAX_SERVINGS;

  // ---------------------------------------------------------------- source and VDD notes
  const fromVdd = food.builtinId?.startsWith('vdd:');
  const vddDish = food.builtinId?.startsWith('vdd:dish:');
  const code = vddCode(food.builtinId);
  const builtin = food.builtinId && !fromVdd ? nutrition.FOOD_DB.find((x) => x.id === food.builtinId) : null;
  const usdaRef = builtin ? nutrition.builtinExtrasSources(builtin.id).find((s) => s.source.includes('USDA'))?.source ?? null : null;
  const meta = fromVdd && !food.logged
    ? vddDish ? t('nutrition:add.vddDish') : t('nutrition:add.vddIngredient')
    : [t(`nutrition:portion.sources.${food.source}`), refText ? t('nutrition:portion.oneServing', { text: refText }) : null].filter(Boolean).join(' · ');
  const sourceLine = code ? t('nutrition:portion.sourceVdd', { code }) : null;
  const vdd = !food.logged ? food.vdd ?? null : null;
  const region = t(`nutrition:add.vddRegion.${vdd?.region ?? 'VPF'}`);
  const vddKcal = f.num(food.per.kcal);
  const servingNote = vdd
    ? vdd.estimated && food.serving?.grams
      ? t('nutrition:add.vddServingEstimated', { region, kcal: vddKcal, weight: nutrition.weightText(food.serving.grams, liquid) })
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

  // ---------------------------------------------------------------- energy, score, fit, label
  const split = energySplit(n, missing);
  const dayPct = fit && valid ? Math.round((n.kcal / fit.targetKcal) * 100) : null;
  const macros = [
    ['protein', n.protein_g, split.protein, colors.data.protein],
    ['carb', n.carb_g, split.carb, colors.data.carb],
    ['fat', n.fat_g, split.fat, colors.data.fat],
  ] as const;
  const macroText = (key: string, g: number) => (missing.includes(`${key}_g`) ? '—' : t('nutrition:grams', { g: f.num(g, 1) }));
  const score = valid ? scoreItem(item) : null;
  const meal = t(`nutrition:meals.${slot}`);
  const goalFit =
    fit && valid
      ? nutrition.goalFit({
          kcal: n.kcal,
          protein_g: n.protein_g,
          targetKcal: fit.targetKcal,
          targetProtein_g: fit.targetProtein_g,
          slot,
          slotKcal: fit.slotKcal,
          slotProtein_g: fit.slotProtein_g,
          proteinFocus: !!fit.goal && PROTEIN_GOALS.includes(fit.goal),
        })
      : null;
  const goalName = fit?.goal ? t(`nutrition:goals.${fit.goal}`) : '';
  const fitText = goalFit
    ? goalFit.level === 'fits'
      ? t('nutrition:foodDetail.fit.fits', { goal: goalName, meal, left: f.num(goalFit.leftKcal) })
      : goalFit.level === 'consider'
        ? t('nutrition:foodDetail.fit.consider', { meal: meal.toLowerCase(), over: f.num(-goalFit.leftKcal) })
        : t('nutrition:foodDetail.fit.over', { meal: meal.toLowerCase(), over: f.num(-goalFit.leftKcal) })
    : null;
  const fitProtein = goalFit?.proteinShort_g ? t('nutrition:foodDetail.fit.protein', { g: f.num(goalFit.proteinShort_g) }) : null;
  const rows = labelRows(n, itemExtras(item), missing, itemWater(item));
  const rowValue = (r: LabelRow) =>
    r.value == null ? '—' : r.unit === 'kcal' ? `${f.num(r.value)} kcal` : `${f.num(r.value, r.unit === 'g' ? 1 : 0)} ${r.unit}`;
  const energyA11y = [
    t('nutrition:kcalValue', { kcal: f.num(n.kcal) }),
    portionFor,
    dayPct != null ? t('nutrition:portion.dayShare', { pct: f.num(dayPct) }) : null,
    ...macros.map(([key, g, pct]) =>
      [`${t(`today:macros.${key}`)} ${macroText(key, g)}`, pct != null ? t('nutrition:portion.energyShare', { pct: f.num(pct) }) : null].filter(Boolean).join(', '),
    ),
  ]
    .filter(Boolean)
    .join('; ');

  const pickSlot = async () => {
    const next = await dialog.choose<MealSlot>({
      title: t('nutrition:foodDetail.slotTitle'),
      options: MEAL_SLOTS.map((s) => ({ label: t(`nutrition:meals.${s}`), value: s })),
      cancelLabel: t('common:actions.cancel'),
    });
    if (next) onSlot(next);
  };
  const submit = () => {
    haptics.light();
    onSubmit(item);
  };
  const top = Platform.OS === 'web' ? insets.top + spacing.md : spacing.md;
  const barBottom = insets.bottom + spacing.sm;

  return (
    <View style={styles.fill}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={{ paddingBottom: barBottom + 92 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'web' ? 'none' : 'on-drag'}
        automaticallyAdjustKeyboardInsets>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={photoPath ? t('nutrition:foodDetail.heroPhotoA11y', { name: food.name }) : t('nutrition:foodDetail.heroA11y', { name: food.name })}
          style={styles.hero}>
          <FoodThumb name={food.name} builtinId={food.builtinId} category={builtin?.category ?? null} photoPath={photoPath} size={HERO + top} variant="cover" />
        </View>
        <View style={[styles.heroBar, { top }]}>
          <GlassButton symbol="chevron.left" size={40} overMedia accessibilityLabel={t('nutrition:foodDetail.back')} onPress={onBack} />
          <View style={styles.heroRight}>
            {canSave ? (
              <GlassButton
                symbol={isSaved ? 'heart.fill' : 'heart'}
                size={40}
                overMedia
                color={isSaved ? colors.destructive : undefined}
                accessibilityLabel={isSaved ? t('nutrition:foodDetail.saved') : t('nutrition:foodDetail.save')}
                onPress={toggleSaved}
              />
            ) : null}
            <GlassButton symbol="xmark" size={40} overMedia accessibilityLabel={t('nutrition:foodDetail.close')} onPress={onClose} />
          </View>
        </View>
        {photoKey ? (
          <View style={[styles.photoBtn, { top: HERO + top - 36 - spacing.md }]}>
            <GlassButton
              symbol="camera"
              size={36}
              label={setPhoto.isPending ? t('nutrition:foodDetail.savingPhoto') : photoPath ? t('nutrition:foodDetail.changePhoto') : t('nutrition:foodDetail.addPhoto')}
              accessibilityLabel={photoPath ? t('nutrition:foodDetail.changePhoto') : t('nutrition:foodDetail.addPhoto')}
              onPress={openPhoto}
            />
          </View>
        ) : null}

        <View style={styles.body}>
          <View style={styles.head}>
            <Text variant="largeTitle" accessibilityRole="header">
              {food.name}
            </Text>
            <Text variant="subheadline" color="secondary">
              {meta}
            </Text>
            {sourceLine || usdaRef ? (
              <View style={styles.sourceRow}>
                <SymbolIcon name="checkmark.seal.fill" size={15} color={colors.tint} />
                <Text variant="footnote" color="tint" style={styles.flex}>
                  {sourceLine ?? t('nutrition:foodDetail.sourceUsda', { ref: usdaRef })}
                </Text>
              </View>
            ) : null}
          </View>

          <Card style={styles.gapMd}>
            <View accessible accessibilityLabel={`${t('nutrition:portion.nutritionA11y')}: ${energyA11y}`} accessibilityLiveRegion="polite" style={styles.gapMd}>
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

          {score ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('nutrition:foodDetail.score.a11y', { score: score.total, band: t(`nutrition:score.bands.${score.band}`), summary: scoreText.summary(score) })}
              onPress={() => onWhy(item)}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
              <Card style={styles.gapSm}>
                <View style={styles.rowBetween}>
                  <Text variant="subheadline" weight="600">
                    {t('nutrition:foodDetail.score.title')}
                  </Text>
                  <View style={styles.why}>
                    <Text variant="subheadline" color="tint" weight="600">
                      {t('nutrition:foodDetail.score.why')}
                    </Text>
                    <SymbolIcon name="chevron.right" size={12} color={colors.tint} weight="semibold" />
                  </View>
                </View>
                <View style={styles.kcalLine}>
                  <Text variant="metric">{score.total}</Text>
                  <Text variant="subheadline" color="secondary">
                    {t('nutrition:foodDetail.score.outOf')}
                  </Text>
                  <Text variant="subheadline" weight="600" color={bandColor(score.band, colors)} style={styles.bandLabel}>
                    {t(`nutrition:score.bands.${score.band}`)}
                  </Text>
                  {score.missing.length || vddDish ? (
                    <View style={[styles.pill, { backgroundColor: colors.fill }]}>
                      <Text variant="caption">{t('nutrition:score.estimate')}</Text>
                    </View>
                  ) : null}
                </View>
                <ScoreBar total={score.total} band={score.band} />
                <Text variant="subheadline" color="secondary">
                  {scoreText.summary(score)}
                </Text>
                {score.missing.length ? (
                  <Text variant="footnote" color="secondary">
                    {t('nutrition:foodDetail.score.missingNote', { list: scoreText.nutrientList(score.missing) })}
                  </Text>
                ) : null}
                {fitText || !fit ? (
                  <View style={[styles.fitRow, { borderTopColor: colors.separator }]}>
                    <SymbolIcon
                      name={!goalFit ? 'info.circle' : goalFit.level === 'fits' ? 'checkmark.circle.fill' : 'exclamationmark.triangle.fill'}
                      size={18}
                      color={!goalFit ? colors.secondaryLabel : goalFit.level === 'fits' ? colors.success : colors.warning}
                    />
                    <Text variant="subheadline" style={styles.flex}>
                      {fitText ? [fitText, fitProtein].filter(Boolean).join(' ') : t('nutrition:foodDetail.fit.noTarget')}
                    </Text>
                  </View>
                ) : null}
              </Card>
            </Pressable>
          ) : n.kcal > 0 ? (
            <Card>
              <Text variant="footnote" color="secondary">
                {t('nutrition:foodDetail.score.noScore', { list: scoreText.nutrientList(scoreText.missingFor(item)) })}
              </Text>
            </Card>
          ) : null}

          <View style={styles.gapSm}>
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
            <View style={styles.amountRow}>
              <TextInput
                value={text}
                onChangeText={onType}
                keyboardType="decimal-pad"
                inputMode="decimal"
                selectTextOnFocus
                maxLength={6}
                accessibilityLabel={t('nutrition:portion.amountA11y', { unit: unitLabel })}
                selectionColor={colors.tint}
                maxFontSizeMultiplier={1.4}
                style={[
                  typography.headline,
                  styles.input,
                  { color: colors.label, backgroundColor: colors.surfaceNested, borderColor: valid ? 'transparent' : colors.destructive },
                ]}
              />
              <Pressable
                accessibilityRole={twoUnits ? 'button' : 'text'}
                accessibilityLabel={t('nutrition:foodDetail.unitA11y', { unit: unitLabel })}
                disabled={!twoUnits}
                onPress={pickUnit}
                style={({ pressed }) => [styles.unit, { backgroundColor: colors.surfaceNested, opacity: pressed ? 0.7 : 1 }]}>
                <Text variant="body" numberOfLines={1} style={styles.unitText}>
                  {unitLabel}
                </Text>
                {twoUnits ? <SymbolIcon name="chevron.down" size={14} color={colors.secondaryLabel} /> : null}
              </Pressable>
            </View>
            <View style={styles.quick} accessibilityLabel={t('nutrition:foodDetail.quickA11y')}>
              {quick.map((q, i) => {
                const on = Math.abs(item.amount - q) < (gram ? 0.5 : 0.01);
                const label = gram ? `${q} ${weightUnit}` : nutrition.formatQty(q, labels.decimal);
                return <Chip key={`${i}-${q}`} label={label} selected={on} onPress={() => setAmount(q)} style={styles.quickChip} />;
              })}
            </View>
            {!valid ? (
              <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
                {t('nutrition:portion.invalid', { min: f.num(min, 1), max: f.num(max) })}
              </Text>
            ) : gram && portionText ? (
              <Text variant="footnote" color="secondary">
                {t('nutrition:portion.summary', { text: portionText })}
              </Text>
            ) : !gram && twoUnits && perServingGrams ? (
              <Text variant="footnote" color="secondary">
                {t('nutrition:foodDetail.hintWeight', { unit: servingUnit, weight: `${f.num(perServingGrams)} ${weightUnit}` })}
              </Text>
            ) : null}
          </View>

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

          {editing && onRemove ? (
            <Button title={t('nutrition:portion.remove')} variant="plain" destructive symbol="trash" onPress={onRemove} />
          ) : null}
          {food.source === 'builtin' ? (
            <Text variant="footnote" color="secondary" style={styles.section}>
              {fromVdd ? t('nutrition:add.vddNote') : t('nutrition:portion.estimate')}
            </Text>
          ) : null}
        </View>
      </ScrollView>

      <GlassSurface style={[styles.bar, { bottom: barBottom }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('nutrition:foodDetail.slotA11y', { meal })}
          onPress={pickSlot}
          style={({ pressed }) => [styles.slot, { backgroundColor: colors.fill, opacity: pressed ? 0.7 : 1 }]}>
          <Text variant="subheadline" weight="600" numberOfLines={1}>
            {meal}
          </Text>
          <SymbolIcon name="chevron.down" size={13} color={colors.secondaryLabel} />
        </Pressable>
        <Button
          title={editing ? t('nutrition:foodDetail.update', { kcal: f.num(n.kcal) }) : t('nutrition:foodDetail.add', { kcal: f.num(n.kcal) })}
          disabled={!valid}
          onPress={submit}
          style={styles.flex}
        />
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  hero: { overflow: 'hidden' },
  heroBar: { position: 'absolute', left: spacing.gutter, right: spacing.gutter, flexDirection: 'row', justifyContent: 'space-between' },
  heroRight: { flexDirection: 'row', gap: spacing.sm },
  photoBtn: { position: 'absolute', right: spacing.gutter },
  body: { paddingHorizontal: spacing.gutter, paddingTop: spacing.lg, gap: spacing.lg },
  head: { gap: spacing.xs },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  gapMd: { gap: spacing.md },
  gapSm: { gap: spacing.sm },
  kcalRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  kcalLine: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  bandLabel: { marginLeft: spacing.sm },
  pill: { borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 2, marginLeft: spacing.xs, alignSelf: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  why: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 24 },
  fitRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, marginTop: spacing.xs },
  macros: { flexDirection: 'row', gap: spacing.md },
  macro: { flex: 1, gap: 2 },
  macroName: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  section: { paddingHorizontal: spacing.xs },
  altRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.field },
  amountRow: { flexDirection: 'row', gap: spacing.sm },
  input: { flex: 1, minWidth: 0, minHeight: 50, borderRadius: radii.field, borderWidth: 1, paddingHorizontal: spacing.lg },
  unit: { width: 150, minHeight: 50, borderRadius: radii.field, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  unitText: { flex: 1 },
  quick: { flexDirection: 'row', gap: spacing.sm },
  quickChip: { flex: 1, justifyContent: 'center', minHeight: MIN_TOUCH },
  label: { paddingVertical: spacing.sm },
  labelHead: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: 2 },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, minHeight: 40, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  labelSub: { paddingLeft: spacing.lg * 2, minHeight: 34, paddingVertical: 6 },
  labelFoot: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  num: { fontVariant: ['tabular-nums'] },
  bar: {
    position: 'absolute',
    left: spacing.gutter,
    right: spacing.gutter,
    borderRadius: 33,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  slot: { minHeight: MIN_TOUCH + 6, paddingHorizontal: spacing.md, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 140 },
});
