import { nutrition } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { useFormat } from '@/features/coach/lib/format';
import {
  applyPreset,
  computeMacroView,
  defaultMacroInputs,
  knownHeight,
  referenceTdee,
  withFatShare,
  withProtein,
  type MacroInputs,
} from '@/features/tools/calculators';
import { Donut, Note, NumberField, ValueRow } from '@/features/tools/components';
import { LIMITS } from '@/features/tools/tdee';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useTdeePrefill } from '@/features/tools/useTdeePrefill';
import {
  Button,
  Card,
  Chip,
  FadeIn,
  SegmentedControl,
  SkeletonCard,
  SkeletonText,
  Screen,
  Stepper,
  Text,
  spacing,
  useTheme,
} from '@/ui';

const L = nutrition.MACRO_LIMITS;

/**
 * Macro – CalcMacro mockup (CAL-03). kcal (today's target, else the TDEE calculator's result) split
 * into protein (g/kg of the reference weight), fat (% of kcal, never below 0.6 g/kg) and carb (the
 * rest), with presets, a g / % view and an even split per meal. Public: works signed out with the
 * example values. Nothing is saved – "Đặt làm mục tiêu" waits for an API that stores custom macros.
 */
export default function MacroScreen() {
  const { t } = useTranslation(['tools', 'common']);
  const { colors } = useTheme();
  const fmt = useFormat();
  const state = useTdeePrefill();
  useDocumentTitle(`${t('macro.docTitle')} · ${t('common:appName')}`);

  const ctx = { prefill: state.prefill.values, currentTargets: state.currentTargets, goalType: state.goalType };
  // Edits on top of the defaults; the defaults follow the profile once it has loaded.
  const [edits, setEdits] = useState<Partial<MacroInputs>>({});
  const inputs: MacroInputs = { ...defaultMacroInputs(ctx), ...edits };
  const update = (next: MacroInputs) => setEdits(next);
  const view = computeMacroView(inputs, knownHeight(ctx));
  const { result } = view;
  const tdee = referenceTdee(ctx);

  const n = (v: number) => fmt.num(v);
  const g1 = (v: number) => fmt.num(v, 1);
  const gPerKg = (v: number) => new Intl.NumberFormat(fmt.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
  const pctOfShare = (share: number) => Math.round(share * 100);

  const diff = inputs.kcal - tdee;
  const kcalNote =
    diff < 0
      ? t('macro.kcalBelow', { tdee: n(tdee), kcal: n(-diff) })
      : diff > 0
        ? t('macro.kcalAbove', { tdee: n(tdee), kcal: n(diff) })
        : t('macro.kcalEqual', { tdee: n(tdee) });
  const kcalSource = state.currentTargets
    ? t('macro.sourceTarget')
    : state.signedIn
      ? t('macro.sourceProfile')
      : t('macro.sourceExample');

  const fatNote = view.keto
    ? t('macro.fatKeto', { g: n(result.fat_g) })
    : result.fatAtMinimum
      ? t('macro.fatAtMin', { g: n(result.fat_g) })
      : t('macro.fatNote', { g: n(result.fat_g), min: n(result.fatMinG) });

  const macros = [
    { key: 'protein', color: colors.data.protein, g: result.protein_g, kcal: result.kcal.protein, pct: result.pct.protein },
    { key: 'carb', color: colors.data.carb, g: result.carb_g, kcal: result.kcal.carb, pct: result.pct.carb },
    { key: 'fat', color: colors.data.fat, g: result.fat_g, kcal: result.kcal.fat, pct: result.pct.fat },
  ] as const;
  const pctView = inputs.unit === 'pct';

  if (state.loading) {
    return (
      <>
        <BackHeader />
        <Screen title={t('macro.title')}>
          <Text variant="subheadline" color="secondary">
            {t('macro.lead')}
          </Text>
          {[0, 1, 2].map((i) => (
            <SkeletonCard key={i} style={styles.block}>
              <SkeletonText variant="footnote" width="40%" />
              <SkeletonText variant="title" width="55%" />
              <SkeletonText variant="footnote" lines={2} lastWidth="60%" />
            </SkeletonCard>
          ))}
        </Screen>
      </>
    );
  }

  return (
    <>
      <BackHeader />
      <Screen title={t('macro.title')}>
        <Text variant="subheadline" color="secondary">
          {t('macro.lead')}
        </Text>

        <FadeIn style={styles.form}>
          <Card padding={spacing.md} style={styles.block}>
            <View style={styles.kcalRow}>
              <View
                style={styles.flex}
                accessible
                accessibilityLabel={`${t('macro.kcalCaption')}: ${t('macro.kcalValue', { kcal: n(inputs.kcal) })}`}>
                <Text variant="footnote" color="secondary">
                  {t('macro.kcalCaption')}
                </Text>
                <View style={styles.bigRow}>
                  <Text variant="metricLarge">{n(inputs.kcal)}</Text>
                  <Text variant="subheadline" color="secondary">
                    {t('macro.kcalUnit')}
                  </Text>
                </View>
              </View>
              <Stepper
                value={inputs.kcal}
                onChange={(kcal) => update({ ...inputs, kcal })}
                {...L.kcal}
                accessibilityLabel={t('macro.kcalCaption')}
                decrementLabel={t('macro.kcalDec', { step: L.kcal.step })}
                incrementLabel={t('macro.kcalInc', { step: L.kcal.step })}
              />
            </View>
            <Text variant="footnote" color="secondary">
              {t('macro.kcalLine', { source: kcalSource, note: kcalNote })}
            </Text>
            <Button
              title={t('macro.toTdee')}
              variant="plain"
              size="small"
              symbol="flame.fill"
              onPress={() => router.push('/tools/tdee' as Href)}
              style={styles.start}
            />
          </Card>

          <NumberField
            label={t('macro.weight')}
            unit="kg"
            value={inputs.weightKg}
            onChange={(weightKg) => update({ ...inputs, weightKg })}
            {...LIMITS.weight}
            decimals
            format={g1}
            rangeMessage={t('tdee.issues.weight_out_of_range')}
            decrementLabel={t('tdee.decrease', { name: t('tdee.fields.weight') })}
            incrementLabel={t('tdee.increase', { name: t('tdee.fields.weight') })}
          />

          <Card padding={spacing.md} style={styles.block}>
            <Text variant="headline" accessibilityRole="header">
              {t('macro.presetTitle')}
            </Text>
            <View style={styles.chips}>
              {nutrition.MACRO_PRESET_IDS.map((id) => (
                <Chip
                  key={id}
                  label={t(`macro.presets.${id}.name`)}
                  selected={inputs.preset === id}
                  onPress={() => update(applyPreset(inputs, id))}
                />
              ))}
            </View>
            <Text variant="footnote" color="secondary">
              {inputs.preset === 'keto'
                ? t('macro.presets.keto.desc', { carb: nutrition.KETO_CARB_G, max: nutrition.KETO_CARB_MAX_G })
                : inputs.preset === 'custom'
                  ? t('macro.presets.custom.desc')
                  : t(`macro.presets.${inputs.preset}.desc`, {
                      gkg: gPerKg(nutrition.MACRO_PRESETS[inputs.preset].proteinGPerKg),
                      fat: pctOfShare(nutrition.MACRO_PRESETS[inputs.preset].fatShare ?? 0),
                    })}
            </Text>
          </Card>

          <Card padding={spacing.md} style={styles.rows}>
            <ValueRow
              first
              dot={colors.data.protein}
              title={t('tdee.macros.protein')}
              subtitle={t('macro.proteinNote', { gkg: gPerKg(inputs.proteinGPerKg), g: n(result.protein_g) })}
              trailing={
                <Stepper
                  value={inputs.proteinGPerKg}
                  onChange={(v) => update(withProtein(inputs, v))}
                  {...L.proteinGPerKg}
                  accessibilityLabel={t('macro.proteinA11y')}
                  decrementLabel={t('macro.proteinDec')}
                  incrementLabel={t('macro.proteinInc')}
                />
              }
            />
            <Text variant="caption" color="secondary">
              {t('macro.proteinGuide')}
            </Text>
            <ValueRow
              dot={colors.data.fat}
              title={t('tdee.macros.fat')}
              subtitle={fatNote}
              trailing={
                view.keto ? null : (
                  <Stepper
                    value={pctOfShare(inputs.fatShare)}
                    onChange={(v) => update(withFatShare(inputs, v / 100))}
                    min={pctOfShare(L.fatShare.min)}
                    max={pctOfShare(L.fatShare.max)}
                    step={pctOfShare(L.fatShare.step)}
                    format={(v) => `${v} %`}
                    accessibilityLabel={t('macro.fatA11y')}
                    decrementLabel={t('macro.fatDec')}
                    incrementLabel={t('macro.fatInc')}
                  />
                )
              }
            />
            <ValueRow
              dot={colors.data.carb}
              title={t('tdee.macros.carb')}
              subtitle={
                view.keto
                  ? t('macro.carbKeto', { carb: nutrition.KETO_CARB_G, max: nutrition.KETO_CARB_MAX_G })
                  : t('macro.carbNote')
              }
              trailing={<Text variant="headline">{t('tdee.macros.grams', { g: n(result.carb_g) })}</Text>}
            />
          </Card>

          {result.short ? <Note tone="warning" text={t('macro.short')} /> : null}

          <Card padding={spacing.md} style={styles.block}>
            <View style={styles.headRow}>
              <Text variant="headline" accessibilityRole="header" style={styles.flex}>
                {t('macro.dayTitle')}
              </Text>
              <SegmentedControl
                accessibilityLabel={t('macro.unitLabel')}
                value={inputs.unit}
                onChange={(unit) => update({ ...inputs, unit })}
                segmentWidth={56}
                options={[
                  { value: 'g', label: 'g', accessibilityLabel: t('macro.unitG') },
                  { value: 'pct', label: '%', accessibilityLabel: t('macro.unitPct') },
                ]}
              />
            </View>
            <View style={styles.dayRow}>
              <Donut
                parts={macros.map((m) => ({ value: m.kcal, color: m.color }))}
                center={n(inputs.kcal)}
                centerUnit="kcal"
                accessibilityLabel={t('tdee.macros.barA11y', { p: result.pct.protein, c: result.pct.carb, f: result.pct.fat })}
              />
              <View style={styles.flex}>
                {macros.map((m, i) => {
                  const name = t(`tdee.macros.${m.key}`);
                  const main = pctView ? `${m.pct} %` : t('tdee.macros.grams', { g: n(m.g) });
                  const sub = t('macro.itemSub', {
                    kcal: n(m.kcal),
                    other: pctView ? t('tdee.macros.grams', { g: n(m.g) }) : `${m.pct} %`,
                    gkg: gPerKg(m.g / view.referenceWeightKg),
                  });
                  return (
                    <View
                      key={m.key}
                      style={[styles.macroItem, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}
                      accessible
                      accessibilityLabel={`${name}: ${main}, ${sub}`}>
                      <View style={styles.headRow}>
                        <View style={[styles.dot, { backgroundColor: m.color }]} />
                        <Text variant="subheadline" style={styles.flex}>
                          {name}
                        </Text>
                        <Text variant="headline">{main}</Text>
                      </View>
                      <Text variant="caption" color="secondary" style={styles.itemSub}>
                        {sub}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </Card>

          <Card padding={spacing.md} style={styles.block}>
            <View style={styles.headRow}>
              <View style={styles.flex}>
                <Text variant="headline" accessibilityRole="header">
                  {t('macro.mealTitle')}
                </Text>
                <Text variant="footnote" color="secondary">
                  {t('macro.mealSub')}
                </Text>
              </View>
              <SegmentedControl
                accessibilityLabel={t('macro.mealsLabel')}
                value={String(inputs.meals) as '3' | '4' | '5'}
                onChange={(v) => update({ ...inputs, meals: Number(v) as MacroInputs['meals'] })}
                segmentWidth={48}
                options={L.meals.map((k) => ({
                  value: String(k) as '3' | '4' | '5',
                  label: String(k),
                  accessibilityLabel: t('macro.mealsA11y', { count: k }),
                }))}
              />
            </View>
            <View style={styles.tiles}>
              {[
                { key: 'kcal', value: n(view.meal.kcal), label: 'kcal', color: colors.tertiaryLabel },
                { key: 'protein', value: `${n(view.meal.protein_g)} g`, label: t('tdee.macros.protein'), color: colors.data.protein },
                { key: 'carb', value: `${n(view.meal.carb_g)} g`, label: t('tdee.macros.carb'), color: colors.data.carb },
                { key: 'fat', value: `${n(view.meal.fat_g)} g`, label: t('macro.fatShort'), color: colors.data.fat },
              ].map((tile) => (
                <View
                  key={tile.key}
                  style={[styles.tile, { backgroundColor: colors.fill }]}
                  accessible
                  accessibilityLabel={`${tile.label}: ${tile.value}`}>
                  <Text variant="headline">{tile.value}</Text>
                  <View style={styles.tileLabel}>
                    <View style={[styles.dotSmall, { backgroundColor: tile.color }]} />
                    <Text variant="caption" color="secondary" numberOfLines={1}>
                      {tile.label}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </Card>

          <Text variant="footnote" color="secondary">
            {t('macro.footnote', { kg: g1(view.referenceWeightKg) })}
          </Text>
          {view.referenceWeightKg < inputs.weightKg ? (
            <Text variant="footnote" color="secondary">
              {t('macro.capped', { kg: g1(view.referenceWeightKg) })}
            </Text>
          ) : null}
          <Text variant="footnote" color="secondary">
            {t('hub.disclaimer')}
          </Text>
        </FadeIn>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { gap: 20 },
  block: { gap: spacing.sm },
  rows: { gap: 0, paddingVertical: spacing.xs },
  kcalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  start: { alignSelf: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, flexWrap: 'wrap' },
  macroItem: { paddingVertical: spacing.sm, gap: 2, minWidth: 160 },
  itemSub: { paddingLeft: 18 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotSmall: { width: 8, height: 8, borderRadius: 4 },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: spacing.xs, borderRadius: 16 },
  tileLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
