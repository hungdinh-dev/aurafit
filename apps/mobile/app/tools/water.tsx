import { nutrition } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { useFormat } from '@/features/coach/lib/format';
import {
  FIBER_FOODS,
  PROTEIN_FOODS,
  PROTEIN_FOOD_BAR_MAX_KCAL,
  computeNeedsView,
  defaultNeedsInputs,
  knownHeight,
  type NeedsInputs,
  type NeedsTab,
} from '@/features/tools/calculators';
import { NumberField, ValueRow } from '@/features/tools/components';
import { LIMITS } from '@/features/tools/tdee';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useTdeePrefill } from '@/features/tools/useTdeePrefill';
import {
  Button,
  Card,
  FadeIn,
  SegmentedControl,
  SkeletonCard,
  SkeletonText,
  Screen,
  Stepper,
  SymbolIcon,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';
import { useFocusRing } from '@/ui/glass';

const KCAL = nutrition.MACRO_LIMITS.kcal;
const HOURS = nutrition.EXERCISE_HOURS_RANGE;

/**
 * Water, protein, fiber – CalcWater mockup (CAL-05). Three tiles pick the section; weight and kcal
 * are shared. Water = the app's daily target (35 ml/kg, as on Today) + 500 ml per exercise hour +
 * hot weather; protein = the goal's range with the app's own g/kg as the suggestion; fiber = 14 g
 * per 1,000 kcal. Public: works signed out with the example values. Nothing is saved – the
 * mockup's "Lưu làm mục tiêu hằng ngày" waits for a stored water / fiber target.
 */
export default function WaterScreen() {
  const { t } = useTranslation(['tools', 'common']);
  const { colors } = useTheme();
  const fmt = useFormat();
  const state = useTdeePrefill();
  useDocumentTitle(`${t('water.docTitle')} · ${t('common:appName')}`);

  const ctx = { prefill: state.prefill.values, currentTargets: state.currentTargets, goalType: state.goalType };
  const [tab, setTab] = useState<NeedsTab>('water');
  const [edits, setEdits] = useState<Partial<NeedsInputs>>({});
  const inputs: NeedsInputs = { ...defaultNeedsInputs(ctx), ...edits };
  const set = <K extends keyof NeedsInputs>(key: K, value: NeedsInputs[K]) => setEdits((e) => ({ ...e, [key]: value }));
  const view = computeNeedsView(inputs, knownHeight(ctx));
  const { water, protein } = view;

  const n = (v: number) => fmt.num(v);
  const liters = (ml: number) => fmt.liters(ml);
  const dec1 = (v: number) => new Intl.NumberFormat(fmt.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
  const hoursText = (h: number) => (h === 0 ? t('water.water.noExercise') : t('water.water.hours', { h: fmt.num(h, 1) }));

  const proteinRange = t('water.protein.range', { low: n(protein.lowG), high: n(protein.highG) });

  const tiles: { id: NeedsTab; value: string; unit: string; color: string; icon: SFSymbol }[] = [
    { id: 'water', value: liters(water.totalMl), unit: t('water.units.liters'), color: colors.data.water, icon: 'drop.fill' },
    { id: 'protein', value: n(protein.suggestedG), unit: t('water.units.grams'), color: colors.data.protein, icon: 'fork.knife' },
    { id: 'fiber', value: n(view.fiberG), unit: t('water.units.grams'), color: colors.data.fiber, icon: 'leaf.fill' },
  ];

  if (state.loading) {
    return (
      <>
        <BackHeader />
        <Screen title={t('water.title')}>
          <Text variant="subheadline" color="secondary">
            {t('water.lead')}
          </Text>
          {[0, 1].map((i) => (
            <SkeletonCard key={i} style={styles.block}>
              <SkeletonText variant="footnote" width="40%" />
              <SkeletonText variant="title" width="50%" />
              <SkeletonText variant="footnote" lines={2} lastWidth="70%" />
            </SkeletonCard>
          ))}
        </Screen>
      </>
    );
  }

  return (
    <>
      <BackHeader />
      <Screen title={t('water.title')}>
        <Text variant="subheadline" color="secondary">
          {t('water.lead')}
        </Text>

        <FadeIn style={styles.form}>
          <View style={styles.tiles} accessibilityRole="tablist" accessibilityLabel={t('water.title')}>
            {tiles.map((tile) => (
              <Tile
                key={tile.id}
                selected={tab === tile.id}
                label={t(`water.tabs.${tile.id}`)}
                value={tile.value}
                unit={tile.unit}
                color={tile.color}
                onPress={() => setTab(tile.id)}
              />
            ))}
          </View>

          <View style={styles.grid}>
            <NumberField
              label={t('macro.weight')}
              unit="kg"
              value={inputs.weightKg}
              onChange={(v) => set('weightKg', v)}
              {...LIMITS.weight}
              decimals
              format={(v) => fmt.num(v, 1)}
              rangeMessage={t('tdee.issues.weight_out_of_range')}
              decrementLabel={t('tdee.decrease', { name: t('tdee.fields.weight') })}
              incrementLabel={t('tdee.increase', { name: t('tdee.fields.weight') })}
            />
            <NumberField
              label={t('water.kcal')}
              unit="kcal"
              value={inputs.kcal}
              onChange={(v) => set('kcal', v)}
              {...KCAL}
              format={n}
              rangeMessage={t('water.kcalRange', { min: n(KCAL.min), max: n(KCAL.max) })}
              decrementLabel={t('macro.kcalDec', { step: KCAL.step })}
              incrementLabel={t('macro.kcalInc', { step: KCAL.step })}
            />
          </View>

          {tab === 'water' ? (
            <Card padding={spacing.lg} style={styles.block}>
              <SectionHead icon="drop.fill" color={colors.data.water} title={t('water.tabs.water')} />
              <View style={styles.bigRow} accessible accessibilityLabel={t('water.water.a11y', { l: liters(water.totalMl), count: water.glasses })}>
                <Text variant="metricLarge">{liters(water.totalMl)}</Text>
                <Text variant="title" color="secondary">
                  {t('water.units.liters')}
                </Text>
                <Text variant="subheadline" color="secondary">
                  {t('water.water.glasses', { count: water.glasses })}
                </Text>
              </View>
              <View style={styles.cups} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {Array.from({ length: water.glasses }, (_, i) => (
                  <SymbolIcon key={i} name="drop.fill" size={18} color={colors.data.water} />
                ))}
              </View>
              <Text variant="footnote" color="secondary">
                {t('water.water.formula', {
                  w: fmt.num(inputs.weightKg, 1),
                  base: n(water.baseMl),
                  exercise: n(water.exerciseMl),
                  heat: n(water.climateMl),
                  total: n(water.totalMl),
                })}
              </Text>
              <ValueRow
                title={t('water.water.exercise')}
                subtitle={t('water.water.exerciseSub', { ml: nutrition.EXERCISE_ML_PER_HOUR })}
                trailing={
                  <Stepper
                    value={inputs.exerciseHours}
                    onChange={(v) => set('exerciseHours', v)}
                    {...HOURS}
                    format={hoursText}
                    accessibilityLabel={t('water.water.exercise')}
                    decrementLabel={t('water.water.exerciseDec')}
                    incrementLabel={t('water.water.exerciseInc')}
                  />
                }
              />
              <View style={styles.block}>
                <Text variant="body">{t('water.water.climate')}</Text>
                <SegmentedControl
                  accessibilityLabel={t('water.water.climate')}
                  value={inputs.climate}
                  onChange={(v) => set('climate', v)}
                  options={nutrition.CLIMATES.map((c) => ({ value: c, label: t(`water.water.climates.${c}`) }))}
                />
                <Text variant="footnote" color="secondary">
                  {t('water.water.climateNote', {
                    hot: n(nutrition.CLIMATE_EXTRA_ML.hot),
                    veryHot: n(nutrition.CLIMATE_EXTRA_ML.very_hot),
                  })}
                </Text>
              </View>
              <Text variant="footnote" color="secondary">
                {t('water.water.why')}
              </Text>
              {state.canSave ? (
                <Button
                  title={t('water.water.reminders')}
                  variant="gray"
                  symbol="bell.fill"
                  onPress={() => router.push('/settings' as Href)}
                />
              ) : null}
            </Card>
          ) : null}

          {tab === 'protein' ? (
            <Card padding={spacing.lg} style={styles.block}>
              <SectionHead icon="fork.knife" color={colors.data.protein} title={t('water.tabs.protein')} />
              <SegmentedControl
                accessibilityLabel={t('water.protein.goalLabel')}
                value={inputs.goal}
                onChange={(v) => set('goal', v)}
                options={nutrition.PROTEIN_GOALS.map((g) => ({ value: g, label: t(`tdee.goals.${g}`) }))}
              />
              <View accessible accessibilityLabel={t('water.protein.a11y', { low: n(protein.lowG), high: n(protein.highG), g: n(protein.suggestedG) })}>
                <View style={styles.bigRow}>
                  <Text variant="metricLarge">{proteinRange}</Text>
                  <Text variant="title" color="secondary">
                    {t('water.units.gPerDay')}
                  </Text>
                </View>
                <Text variant="footnote" color="secondary">
                  {t('water.protein.note', {
                    low: dec1(protein.gPerKg.low),
                    high: dec1(protein.gPerKg.high),
                    g: n(protein.suggestedG),
                    gkg: dec1(protein.gPerKg.suggested),
                    meal: n(protein.perMealG),
                    meals: nutrition.PROTEIN_MEALS,
                  })}
                </Text>
                {protein.capped ? (
                  <Text variant="footnote" color="secondary">
                    {t('water.protein.capped', { kg: fmt.num(protein.referenceWeightKg, 1) })}
                  </Text>
                ) : null}
              </View>
              <View style={[styles.foods, { borderTopColor: colors.separator }]}>
                <Text variant="subheadline" weight="600">
                  {t('water.protein.foodsTitle')}
                </Text>
                {PROTEIN_FOODS.map((f, i) => (
                  <View
                    key={f.id}
                    style={[styles.food, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}
                    accessible
                    accessibilityLabel={`${t(`water.protein.foods.${f.id}.name`)}, ${t(`water.protein.foods.${f.id}.amount`)}, ${t('water.protein.kcal', { kcal: n(f.kcal) })}`}>
                    <View style={styles.foodHead}>
                      <Text variant="body" style={styles.flex}>
                        {t(`water.protein.foods.${f.id}.name`)}
                      </Text>
                      <Text variant="subheadline" color="secondary">
                        {t(`water.protein.foods.${f.id}.amount`)}
                      </Text>
                    </View>
                    <View style={styles.foodHead}>
                      <View style={[styles.barTrack, { backgroundColor: colors.fill }]}>
                        <View
                          style={[
                            styles.barFill,
                            { width: `${Math.min(100, (f.kcal / PROTEIN_FOOD_BAR_MAX_KCAL) * 100)}%`, backgroundColor: colors.data.protein },
                          ]}
                        />
                      </View>
                      <Text variant="footnote" color="secondary" style={styles.foodKcal}>
                        {t('water.protein.kcal', { kcal: n(f.kcal) })}
                      </Text>
                    </View>
                  </View>
                ))}
                <Text variant="footnote" color="secondary">
                  {t('water.protein.foodsNote')}
                </Text>
              </View>
            </Card>
          ) : null}

          {tab === 'fiber' ? (
            <Card padding={spacing.lg} style={styles.block}>
              <SectionHead icon="leaf.fill" color={colors.data.fiber} title={t('water.tabs.fiber')} />
              <View>
                <View style={styles.bigRow}>
                  <Text variant="metricLarge">{n(view.fiberG)}</Text>
                  <Text variant="title" color="secondary">
                    {t('water.units.gPerDay')}
                  </Text>
                </View>
                <Text variant="footnote" color="secondary">
                  {t('water.fiber.note', { per: nutrition.FIBER_G_PER_1000_KCAL, kcal: n(inputs.kcal) })}
                </Text>
              </View>
              <View style={styles.tags}>
                {FIBER_FOODS.map((id) => (
                  <View key={id} style={[styles.tag, { backgroundColor: colors.fill }]}>
                    <Text variant="footnote">{t(`water.fiber.foods.${id}`)}</Text>
                  </View>
                ))}
              </View>
              <Text variant="subheadline" style={[styles.foods, { borderTopColor: colors.separator }]}>
                {t('water.fiber.why')}
              </Text>
            </Card>
          ) : null}

          <Text variant="footnote" color="secondary">
            {t('water.disclaimer')}
          </Text>
        </FadeIn>
      </Screen>
    </>
  );
}

function SectionHead({ icon, color, title }: { icon: SFSymbol; color: string; title: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHead}>
      <View style={[styles.iconTile, { backgroundColor: colors.fill }]}>
        <SymbolIcon name={icon} size={18} color={color} />
      </View>
      <Text variant="title" accessibilityRole="header" style={styles.flex}>
        {title}
      </Text>
    </View>
  );
}

/** Result tile that picks the section below (CalcWater mockup: ring when selected). */
function Tile({
  selected,
  label,
  value,
  unit,
  color,
  onPress,
}: {
  selected: boolean;
  label: string;
  value: string;
  unit: string;
  color: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}: ${value} ${unit}`}
      onPress={() => {
        if (!selected) haptics.selection();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: colors.surface,
          borderColor: selected ? colors.tint : 'transparent',
          opacity: pressed ? 0.7 : 1,
        },
        ring.style,
      ]}>
      <View style={styles.tileLabel}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text variant="footnote" color="secondary" numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text variant="title" numberOfLines={1}>
        {value}
      </Text>
      <Text variant="footnote" color="secondary">
        {unit}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { gap: 20 },
  block: { gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, minHeight: 104, padding: spacing.md, gap: 6, borderRadius: 22, borderWidth: 2 },
  tileLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, flexWrap: 'wrap' },
  cups: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconTile: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  foods: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md, gap: 4 },
  food: { gap: 6, paddingVertical: 10 },
  foodHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  foodKcal: { width: 92, textAlign: 'right' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: { borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
});
