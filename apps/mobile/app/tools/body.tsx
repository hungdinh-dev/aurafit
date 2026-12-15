import { nutrition, time } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect, Text as SvgText } from 'react-native-svg';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { useFormat } from '@/features/coach/lib/format';
import { useMeasureSamples } from '@/features/health/tracking';
import {
  BODY_LIMITS,
  BODY_TABS,
  BMI_GAUGE,
  bmiGaugePosition,
  bmiGaugeSegments,
  computeBodyView,
  resolveBodyInputs,
  type BodyInputs,
  type BodyTab,
} from '@/features/tools/calculators';
import { CategoryPill, Dot, Note, NumberField, ValueRow } from '@/features/tools/components';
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
  Text,
  spacing,
  useTheme,
  type ThemeColors,
} from '@/ui';

const BMI_TICKS = [18.5, 23, 25] as const;

function bmiColor(category: nutrition.BmiCategory, colors: ThemeColors): string {
  switch (category) {
    case 'underweight':
      return colors.data.carb;
    case 'normal':
      return colors.success;
    case 'overweight':
      return colors.warning;
    default:
      return colors.destructive;
  }
}

/**
 * Body indices – CalcBody mockup (CAL-04). Three tabs: BMI on the Asia-Pacific scale (WHO 2000;
 * WHO 2004 action points 23 / 27.5 explained), body fat by tape (US Navy) with lean / fat mass and
 * waist-to-height ratio, and the healthy weight range plus the weight at a target body fat.
 * Prefilled from the profile, the latest weigh-in and the latest waist reading; edits stay local.
 * Public: works signed out with the example values. Nothing is saved.
 */
export default function BodyScreen() {
  const { t } = useTranslation(['tools', 'common']);
  const { colors } = useTheme();
  const fmt = useFormat();
  const state = useTdeePrefill();
  // Latest waist reading of the last year (health tracking v2), if any.
  const waist = useMeasureSamples('waist', time.addDays(state.today, -365));
  useDocumentTitle(`${t('body.docTitle')} · ${t('common:appName')}`);

  const [tab, setTab] = useState<BodyTab>('bmi');
  const [edits, setEdits] = useState<Partial<BodyInputs>>({});
  const waistSample = waist.data?.[0] ?? null;
  const latestWaist = waistSample?.value ?? null;
  const inputs = resolveBodyInputs(edits, state.prefill.values, latestWaist);
  const view = computeBodyView(inputs);
  const set = <K extends keyof BodyInputs>(key: K, value: BodyInputs[K]) => setEdits((e) => ({ ...e, [key]: value }));

  const fixed = (v: number, d: number) =>
    new Intl.NumberFormat(fmt.locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const kg = (v: number) => fmt.num(v, 1);
  const cm = (v: number) => fmt.num(v, 1);
  const loading = state.loading || waist.isLoading;

  const numberField = (key: 'heightCm' | 'weightKg' | 'neckCm' | 'waistCm' | 'hipCm', limits: { min: number; max: number; step: number }, unit: string) => (
    <NumberField
      key={key}
      label={t(`body.fields.${key}`)}
      unit={unit}
      value={inputs[key]}
      onChange={(v) => set(key, v)}
      {...limits}
      decimals={key !== 'heightCm'}
      format={key === 'heightCm' ? (v) => fmt.num(v) : cm}
      rangeMessage={t('body.range', { min: fmt.num(limits.min), max: fmt.num(limits.max), unit })}
      decrementLabel={t('tdee.decrease', { name: t(`body.fields.${key}`).toLowerCase() })}
      incrementLabel={t('tdee.increase', { name: t(`body.fields.${key}`).toLowerCase() })}
    />
  );

  const categoryName = t(`body.bmi.categories.${view.category}`);

  return (
    <>
      <BackHeader />
      <Screen title={t('body.title')}>
        <Text variant="subheadline" color="secondary">
          {t('body.lead')}
        </Text>
        <SegmentedControl
          accessibilityLabel={t('body.title')}
          value={tab}
          onChange={setTab}
          options={BODY_TABS.map((id) => ({ value: id, label: t(`body.tabs.${id}`) }))}
        />

        {loading ? (
          <>
            {[0, 1].map((i) => (
              <SkeletonCard key={i} style={styles.block}>
                <SkeletonText variant="footnote" width="40%" />
                <SkeletonText variant="title" width="50%" />
                <SkeletonText variant="footnote" lines={2} lastWidth="70%" />
              </SkeletonCard>
            ))}
          </>
        ) : (
          <FadeIn style={styles.form}>
            {state.signedIn && state.prefill.missing.some((f) => f === 'height' || f === 'weight' || f === 'sex') ? (
              <Note text={t('body.prefillMissing')} icon="person.crop.circle.fill" />
            ) : !state.signedIn ? (
              <Note text={t('body.signedOut')} icon="lock.fill" />
            ) : null}

            {tab !== 'bodyfat' ? (
              <View style={styles.grid}>
                {numberField('heightCm', BODY_LIMITS.height, 'cm')}
                {numberField('weightKg', BODY_LIMITS.weight, 'kg')}
              </View>
            ) : null}

            {tab === 'bmi' ? (
              <>
                <Card padding={spacing.lg} style={styles.block}>
                  <View style={styles.resultHead}>
                    <View accessible accessibilityLabel={t('body.bmi.a11y', { bmi: fixed(view.bmi, 1), category: categoryName })}>
                      <Text variant="footnote" color="secondary">
                        {t('body.bmi.caption')}
                      </Text>
                      <Text variant="metricLarge">{fixed(view.bmi, 1)}</Text>
                    </View>
                    <CategoryPill label={categoryName} color={bmiColor(view.category, colors)} />
                  </View>
                  <BmiGauge bmi={view.bmi} format={(v) => fmt.num(v, 1)} />
                  <View>
                    {bmiGaugeSegments().map((s, i) => {
                      const current = s.category === view.category;
                      return (
                        <View
                          key={s.category}
                          style={[styles.legendRow, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}
                          accessible
                          accessibilityLabel={`${t(`body.bmi.categories.${s.category}`)}: ${t(`body.bmi.ranges.${s.category}`)}`}
                          accessibilityState={{ selected: current }}>
                          <Dot color={bmiColor(s.category, colors)} />
                          <Text variant="subheadline" weight={current ? '700' : undefined} style={styles.flex}>
                            {t(`body.bmi.categories.${s.category}`)}
                          </Text>
                          <Text variant="subheadline" weight={current ? '700' : undefined} color={current ? 'label' : 'secondary'}>
                            {t(`body.bmi.ranges.${s.category}`)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                  <Text variant="footnote" color="secondary">
                    {t('body.bmi.scaleNote')}
                  </Text>
                  <Text variant="footnote" color="secondary">
                    {t('body.bmi.normalRange', { h: fmt.num(inputs.heightCm), min: kg(view.range.minKg), max: kg(view.range.maxKg) })}
                  </Text>
                </Card>

                <Card padding={spacing.lg} style={styles.block}>
                  <View style={styles.headRow}>
                    <Text variant="headline" accessibilityRole="header" style={styles.flex}>
                      {t('body.bmi.limitTitle')}
                    </Text>
                  </View>
                  <Text variant="subheadline">{t('body.bmi.limitBody')}</Text>
                  <Button title={t('body.bmi.toBodyFat')} variant="plain" size="small" onPress={() => setTab('bodyfat')} style={styles.start} />
                </Card>
              </>
            ) : null}

            {tab === 'bodyfat' ? (
              <>
                <SegmentedControl
                  accessibilityLabel={t('tdee.sexLabel')}
                  value={inputs.sex}
                  onChange={(sex) =>
                    // A new sex brings its own example neck / hip unless typed.
                    setEdits(({ neckCm: _n, hipCm: _h, targetBodyFatPct: _t, ...e }) => ({ ...e, sex }))
                  }
                  options={[
                    { value: 'male', label: t('sex.male') },
                    { value: 'female', label: t('sex.female') },
                  ]}
                />
                <Card padding={spacing.lg} style={styles.guide}>
                  <TapeFigure female={inputs.sex === 'female'} label={t('body.bf.figureA11y')} />
                  <View style={[styles.flex, styles.steps]}>
                    <View>
                      <Text variant="subheadline" weight="700">
                        {t('body.bf.neck')}
                      </Text>
                      <Text variant="subheadline" color="secondary">
                        {t('body.bf.neckHow')}
                      </Text>
                    </View>
                    <View>
                      <Text variant="subheadline" weight="700">
                        {t('body.bf.waist')}
                      </Text>
                      <Text variant="subheadline" color="secondary">
                        {t(inputs.sex === 'male' ? 'body.bf.waistHowMale' : 'body.bf.waistHowFemale')}
                      </Text>
                    </View>
                    <View>
                      <Text variant="subheadline" weight="700">
                        {t('body.bf.hip')}
                      </Text>
                      <Text variant="subheadline" color="secondary">
                        {t(inputs.sex === 'male' ? 'body.bf.hipHowMale' : 'body.bf.hipHowFemale')}
                      </Text>
                    </View>
                    <Text variant="footnote" color="secondary">
                      {t('body.bf.tapeTip')}
                    </Text>
                  </View>
                </Card>

                <View style={styles.grid}>
                  {numberField('neckCm', BODY_LIMITS.neck, 'cm')}
                  {numberField('waistCm', BODY_LIMITS.waist, 'cm')}
                  {inputs.sex === 'female' ? numberField('hipCm', BODY_LIMITS.hip, 'cm') : null}
                  {numberField('heightCm', BODY_LIMITS.height, 'cm')}
                </View>
                {waistSample && edits.waistCm == null ? (
                  <Text variant="footnote" color="secondary" style={styles.caption}>
                    {t('body.bf.waistFromLog', { date: fmt.dayMonth(waistSample.local_date) })}
                  </Text>
                ) : null}

                <Card padding={spacing.lg} style={styles.block}>
                  {view.bodyFatPct != null && view.bodyFatCategory && view.composition ? (
                    <>
                      <View style={styles.resultHead}>
                        <View
                          accessible
                          accessibilityLabel={t('body.bf.a11y', {
                            pct: fixed(view.bodyFatPct, 1),
                            category: t(`body.bf.categories.${view.bodyFatCategory}`),
                          })}>
                          <Text variant="footnote" color="secondary">
                            {t('body.bf.caption')}
                          </Text>
                          <Text variant="metricLarge">{t('body.bf.pct', { pct: fixed(view.bodyFatPct, 1) })}</Text>
                        </View>
                        <CategoryPill label={t(`body.bf.categories.${view.bodyFatCategory}`)} />
                      </View>
                      <Text variant="footnote" color="secondary">
                        {t(`body.bf.scale.${inputs.sex}`)}
                      </Text>
                      <View style={styles.tiles}>
                        <MassTile label={t('body.bf.lean')} value={`${kg(view.composition.leanKg)} kg`} />
                        <MassTile label={t('body.bf.fat')} value={`${kg(view.composition.fatKg)} kg`} />
                      </View>
                    </>
                  ) : (
                    <Text variant="subheadline" accessibilityLiveRegion="polite">
                      {t('body.bf.invalid')}
                    </Text>
                  )}
                  <ValueRow
                    title={t('body.whtr.title')}
                    subtitle={t('body.whtr.sub')}
                    trailing={
                      <View style={styles.whtrEnd} accessible accessibilityLabel={`${fixed(view.whtr, 2)}, ${t(`body.whtr.bands.${view.whtrBand}`)}`}>
                        <Text variant="title">{fixed(view.whtr, 2)}</Text>
                        <Text
                          variant="footnote"
                          weight="600"
                          color={view.whtrBand === 'healthy' ? 'tint' : view.whtrBand === 'increased' ? colors.warning : 'destructive'}>
                          {t(`body.whtr.bands.${view.whtrBand}`)}
                        </Text>
                      </View>
                    }
                  />
                </Card>
                <Text variant="footnote" color="secondary">
                  {t('body.bf.footnote')}
                </Text>
              </>
            ) : null}

            {tab === 'ideal' ? (
              <>
                <Card padding={spacing.lg} style={styles.block}>
                  <Text variant="footnote" color="secondary">
                    {t('body.ideal.caption')}
                  </Text>
                  <View style={styles.bigRow}>
                    <Text variant="metricLarge">{t('body.ideal.rangeValue', { min: kg(view.range.minKg), max: kg(view.range.maxKg) })}</Text>
                    <Text variant="subheadline" color="secondary">
                      {t('tdee.weightUnit')}
                    </Text>
                  </View>
                  <Text variant="footnote" color="secondary">
                    {t('body.ideal.note', { h: fmt.num(inputs.heightCm) })}
                  </Text>
                  <RangeBand weightKg={inputs.weightKg} minKg={view.range.minKg} maxKg={view.range.maxKg} format={kg} meLabel={t('body.ideal.me', { kg: kg(inputs.weightKg) })} />
                  <Text variant="subheadline" weight="600">
                    {view.rangeStatus.side === 'above'
                      ? t('body.ideal.above', { kg: kg(view.rangeStatus.kg) })
                      : view.rangeStatus.side === 'below'
                        ? t('body.ideal.below', { kg: kg(view.rangeStatus.kg) })
                        : t('body.ideal.inside')}
                  </Text>
                </Card>

                <Card padding={spacing.lg} style={styles.block}>
                  <Text variant="headline" accessibilityRole="header">
                    {t('body.ideal.bfTitle')}
                  </Text>
                  {view.composition && view.bodyFatPct != null && view.weightAtTarget != null ? (
                    <>
                      <Text variant="footnote" color="secondary">
                        {t('body.ideal.bfIntro', { lean: kg(view.composition.leanKg), bf: fixed(view.bodyFatPct, 1) })}
                      </Text>
                      <ValueRow
                        first
                        title={t('body.ideal.target')}
                        trailing={
                          <Stepper
                            value={inputs.targetBodyFatPct}
                            onChange={(v) => set('targetBodyFatPct', v)}
                            {...BODY_LIMITS.targetBodyFat}
                            format={(v) => `${v} %`}
                            accessibilityLabel={t('body.ideal.target')}
                            decrementLabel={t('body.ideal.targetDec')}
                            incrementLabel={t('body.ideal.targetInc')}
                          />
                        }
                      />
                      <ValueRow
                        title={t('body.ideal.weightAt')}
                        trailing={<Text variant="title">{t('body.ideal.weightValue', { kg: kg(view.weightAtTarget) })}</Text>}
                      />
                      <Text variant="footnote" color="secondary">
                        {t('body.ideal.leanNote')}
                      </Text>
                    </>
                  ) : (
                    <Note text={t('body.ideal.needBf')} />
                  )}
                  <Button title={t('body.ideal.toBodyFat')} variant="plain" size="small" onPress={() => setTab('bodyfat')} style={styles.start} />
                </Card>
                <Text variant="footnote" color="secondary">
                  {t('body.ideal.footnote')}
                </Text>
              </>
            ) : null}

            <Text variant="footnote" color="secondary">
              {t('body.disclaimer')}
            </Text>
          </FadeIn>
        )}
      </Screen>
    </>
  );
}

/** BMI bar (Asian bands on a 15–32 scale) with a needle at the user's BMI; ticks at 18.5 / 23 / 25. */
function BmiGauge({ bmi, format }: { bmi: number; format: (v: number) => string }) {
  const { colors } = useTheme();
  const segments = bmiGaugeSegments();
  const span = BMI_GAUGE.max - BMI_GAUGE.min;
  return (
    <View style={styles.gauge} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={styles.gaugeBar}>
        {segments.map((s, i) => (
          <View
            key={s.category}
            style={{
              flex: s.flex,
              backgroundColor: bmiColor(s.category, colors),
              borderTopLeftRadius: i === 0 ? 6 : 0,
              borderBottomLeftRadius: i === 0 ? 6 : 0,
              borderTopRightRadius: i === segments.length - 1 ? 6 : 0,
              borderBottomRightRadius: i === segments.length - 1 ? 6 : 0,
            }}
          />
        ))}
      </View>
      <View
        style={[
          styles.needle,
          { left: `${bmiGaugePosition(bmi) * 100}%`, backgroundColor: colors.label, borderColor: colors.surface },
        ]}
      />
      <View style={styles.ticks}>
        {BMI_TICKS.map((v) => (
          <Text key={v} variant="caption" color="secondary" style={[styles.tick, { left: `${((v - BMI_GAUGE.min) / span) * 100}%` }]}>
            {format(v)}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Healthy range on a kg scale with a needle for the current weight (CalcBody "Cân nặng hợp lý"). */
function RangeBand({
  weightKg,
  minKg,
  maxKg,
  format,
  meLabel,
}: {
  weightKg: number;
  minKg: number;
  maxKg: number;
  format: (v: number) => string;
  meLabel: string;
}) {
  const { colors } = useTheme();
  const lo = Math.floor(Math.min(minKg, weightKg) - 6);
  const hi = Math.ceil(Math.max(maxKg, weightKg) + 6);
  const at = (v: number) => `${((v - lo) / (hi - lo)) * 100}%` as const;
  return (
    <View style={styles.band} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Text variant="caption" weight="600" style={[styles.bandMe, { left: at(weightKg) }]} numberOfLines={1}>
        {meLabel}
      </Text>
      <View style={[styles.bandTrack, { backgroundColor: colors.fill }]} />
      <View style={[styles.bandFill, { left: at(minKg), width: `${((maxKg - minKg) / (hi - lo)) * 100}%`, backgroundColor: colors.success }]} />
      <View style={[styles.bandNeedle, { left: at(weightKg), backgroundColor: colors.label, borderColor: colors.surface }]} />
      <Text variant="caption" color="secondary" style={[styles.bandTick, { left: at(minKg) }]}>
        {format(minKg)}
      </Text>
      <Text variant="caption" color="secondary" style={[styles.bandTick, { left: at(maxKg) }]}>
        {format(maxKg)}
      </Text>
    </View>
  );
}

function MassTile({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.fill }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="footnote" color="secondary">
        {label}
      </Text>
      <Text variant="title">{value}</Text>
    </View>
  );
}

const FIGURE_MARKS = [
  { label: '1', x: 70, y: 38 },
  { label: '2', x: 92, y: 104 },
  { label: '3', x: 92, y: 138 },
] as const;

/** Where to measure (CalcBody mockup figure): 1 neck, 2 waist, 3 hip (hip only for women). */
function TapeFigure({ female, label }: { female: boolean; label: string }) {
  const { colors } = useTheme();
  const tape = colors.tintText;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={104} height={196} viewBox="0 0 104 196">
        <Circle cx={52} cy={22} r={15} fill={colors.fill} />
        <Rect x={45} y={34} width={14} height={14} rx={4} fill={colors.fill} />
        <Path d="M24 52 Q52 42 80 52 L75 100 Q72 110 76 122 L80 150 L24 150 L28 122 Q32 110 29 100 Z" fill={colors.fill} />
        <Path d="M25 54 L15 112 M79 54 L89 112" fill="none" stroke={colors.fill} strokeWidth={9} strokeLinecap="round" />
        <Path d="M36 150 L37 192 M68 150 L67 192" fill="none" stroke={colors.fill} strokeWidth={13} strokeLinecap="round" />
        <Ellipse cx={52} cy={42} rx={11} ry={3.5} fill="none" stroke={tape} strokeWidth={2} strokeDasharray="3 2" />
        <Ellipse cx={52} cy={106} rx={25} ry={4} fill="none" stroke={tape} strokeWidth={2} strokeDasharray="3 2" />
        <Ellipse
          cx={52}
          cy={140}
          rx={29}
          ry={4.5}
          fill="none"
          stroke={female ? tape : colors.tertiaryLabel}
          strokeWidth={2}
          strokeDasharray="3 2"
        />
        {FIGURE_MARKS.map((m) => (
          <SvgText key={m.label} x={m.x} y={m.y} fill={colors.secondaryLabel} fontSize={12} fontWeight="600">
            {m.label}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { gap: 20 },
  block: { gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  caption: { paddingHorizontal: spacing.xs, marginTop: -spacing.sm },
  resultHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, flexWrap: 'wrap' },
  start: { alignSelf: 'flex-start' },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  gauge: { paddingTop: 6 },
  gaugeBar: { flexDirection: 'row', gap: 2, height: 12 },
  needle: { position: 'absolute', top: 0, width: 6, height: 24, marginLeft: -3, borderRadius: 3, borderWidth: 2 },
  ticks: { height: 20, marginTop: spacing.sm },
  tick: { position: 'absolute', width: 40, marginLeft: -20, textAlign: 'center' },
  guide: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  steps: { gap: 10 },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, borderRadius: 16, paddingVertical: 10, paddingHorizontal: spacing.md },
  whtrEnd: { alignItems: 'flex-end', gap: 2 },
  band: { height: 60, marginTop: spacing.xs },
  bandTrack: { position: 'absolute', left: 0, right: 0, top: 22, height: 10, borderRadius: 5 },
  bandFill: { position: 'absolute', top: 22, height: 10, borderRadius: 5 },
  bandNeedle: { position: 'absolute', top: 14, width: 6, height: 26, marginLeft: -3, borderRadius: 3, borderWidth: 2 },
  bandMe: { position: 'absolute', top: -4, width: 120, marginLeft: -60, textAlign: 'center' },
  bandTick: { position: 'absolute', top: 42, width: 60, marginLeft: -30, textAlign: 'center' },
});
