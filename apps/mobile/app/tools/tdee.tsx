import { nutrition, time } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { StatusPill } from '@/features/coach/components/ScoreParts';
import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import { useApplyCalculatorTargets } from '@/features/tools/api';
import {
  ACTION_BAR_HEIGHT,
  ActionBar,
  ChoiceGroup,
  ChoiceRow,
  MacroSplit,
  Note,
  NumberField,
  RoadmapChart,
  SectionTitle,
  StepList,
} from '@/features/tools/components';
import {
  ACTIVITY_LEVELS,
  GOALS,
  LIMITS,
  computeTdeeResult,
  needsActivityConfirmation,
  profileChanges,
  resolveInputs,
  targetLimits,
  type TdeeInputs,
} from '@/features/tools/tdee';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useTdeePrefill } from '@/features/tools/useTdeePrefill';
import {
  Button,
  Card,
  FadeIn,
  MIN_TOUCH,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Text,
  Screen,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

type Step = 'input' | 'result';

/**
 * TDEE & BMR – CalcTdee mockup (screen 43 · CAL-02). Step 1: body measurements prefilled from the
 * profile (edits stay local); step 2: TDEE with its ±10 % band, goal + pace options with kcal,
 * floor and ETA, macro split, weekly roadmap and the reasoning. "Dùng làm mục tiêu" writes a new
 * goal + manual nutrition target. Public: works signed out with example values (nothing is sent).
 */
export default function TdeeScreen() {
  const { t } = useTranslation(['tools', 'common']);
  const { colors } = useTheme();
  const fmt = useFormat();
  const state = useTdeePrefill();
  const apply = useApplyCalculatorTargets();
  const [step, setStep] = useState<Step>('input');
  const [edits, setEdits] = useState<Partial<TdeeInputs>>({});
  // The form is prefilled from the profile: placeholders until the first fetch is done, then fade in.
  const [waited, setWaited] = useState(false);
  if (state.loading && !waited) setWaited(true);
  useDocumentTitle(`${t('tdee.docTitle')} · ${t('common:appName')}`);

  const inputs = resolveInputs(edits, state.prefill.values);
  const result = computeTdeeResult(inputs);
  const { energy, selected } = result;
  const set = <K extends keyof TdeeInputs>(key: K, value: TdeeInputs[K]) => setEdits((e) => ({ ...e, [key]: value }));

  const kg = (n: number) => fmt.num(n, 1);
  const kcal = (n: number) => fmt.num(n);
  /** kg/week without sign, 2 decimals (0,25 / 0,75 kg). */
  const rate = (n: number) => fmt.num(Math.abs(n), 2);
  const activityName = (level: nutrition.ActivityLevel) => t(`tdee.activities.${level}.name`);
  const factorText = (level: nutrition.ActivityLevel) => `×${fmt.num(nutrition.ACTIVITY_FACTORS[level], 3)}`;
  const monthYear = (weeks: number) =>
    new Intl.DateTimeFormat(fmt.locale, { month: 'long', year: 'numeric' }).format(
      dateFromLocal(time.addDays(state.today, weeks * 7)),
    );

  const chooseActivity = async (level: nutrition.ActivityLevel) => {
    if (level === inputs.activity) return;
    if (needsActivityConfirmation(level) && !needsActivityConfirmation(inputs.activity)) {
      const ok = await dialog.confirm({
        title: t('tdee.highActivity.title'),
        message: t('tdee.highActivity.body'),
        confirmLabel: t('tdee.highActivity.confirm'),
        cancelLabel: t('common:actions.cancel'),
      });
      if (!ok) return;
    }
    set('activity', level);
  };

  const goTo = (next: Step) => {
    haptics.light();
    setStep(next);
  };

  const summary = t(inputs.knowsBodyFat ? 'summaryBf' : 'summary', {
    sex: t(`sex.${inputs.sex}`),
    age: inputs.ageYears,
    height: kcal(inputs.heightCm),
    weight: kg(inputs.weightKg),
    activity: activityName(inputs.activity),
    bf: kcal(inputs.bodyFatPct),
  });

  const goalPaceText =
    result.goal === 'maintain' || !result.pace
      ? t('tdee.goals.maintain')
      : t('tdee.goalPace', {
          goal: t(`tdee.goals.${result.goal}`),
          pace: t(`tdee.paces.${result.pace}`),
          kg: rate(selected.explanation.plannedKgPerWeek),
        });

  const onApply = async () => {
    const changes = profileChanges(inputs, state.prefill);
    const { targets } = selected;
    const message = [
      t('tdee.applyBody', {
        kcal: kcal(targets.kcal),
        p: kcal(targets.protein_g),
        c: kcal(targets.carb_g),
        f: kcal(targets.fat_g),
        goal: goalPaceText,
      }),
      state.currentKcal != null ? t('tdee.applyCurrent', { kcal: kcal(state.currentKcal) }) : null,
      changes.length > 0
        ? t('tdee.applyProfile', { fields: changes.map((f) => t(`tdee.fields.${f}`)).join(', ') })
        : null,
    ]
      .filter(Boolean)
      .join('\n\n');
    const ok = await dialog.confirm({
      title: t('tdee.applyTitle', { kcal: kcal(targets.kcal) }),
      message,
      confirmLabel: t('tdee.applyConfirm'),
      cancelLabel: t('common:actions.cancel'),
    });
    if (!ok) return;
    try {
      await apply.mutateAsync({
        inputs,
        goal: result.goal,
        pace: result.pace,
        result: selected,
        changes,
        today: state.today,
      });
      haptics.success();
      setEdits({});
      await dialog.notify({ title: t('tdee.applied', { kcal: kcal(targets.kcal) }) });
    } catch {
      haptics.error();
      await dialog.notify({ title: t('tdee.applyError') });
    }
  };

  if (step === 'input') {
    const missing = state.prefill.missing.map((f) => t(`tdee.fields.${f}`)).join(', ');
    const intro = !state.signedIn
      ? t('tdee.signedOut')
      : state.loading
        ? null
        : state.prefill.missing.length > 0
          ? t('tdee.prefilledMissing', { fields: missing })
          : t('tdee.prefilled');
    const bmr = energy.bmr;
    const formulaNote = t(`tdee.formulaNotes.${bmr.reason}`, {
      lbm: kg(bmr.leanMassKg ?? 0),
      cutoff: nutrition.OBESE_BODY_FAT_PCT[inputs.sex],
    });

    return (
      <>
        <BackHeader />
        <Screen key="input" title={t('tdee.title')} eyebrow={t('tdee.step1')} bottomInset={ACTION_BAR_HEIGHT}>
          <Text variant="subheadline" color="secondary">
            {t('tdee.lead')}
          </Text>
          {state.loading ? (
            <TdeeFormSkeleton />
          ) : (
            <Reveal fade={waited} style={styles.form}>
              {intro ? <Note text={intro} icon={state.signedIn ? 'person.crop.circle.fill' : 'lock.fill'} /> : null}

              <View style={styles.block}>
                <SectionTitle>{t('tdee.sexLabel')}</SectionTitle>
                <SegmentedControl
                  accessibilityLabel={t('tdee.sexLabel')}
                  value={inputs.sex}
                  onChange={(v) => set('sex', v)}
                  options={[
                    { value: 'male', label: t('sex.male') },
                    { value: 'female', label: t('sex.female') },
                  ]}
                />
              </View>

              <View style={styles.grid}>
                <NumberField
                  label={t('tdee.age')}
                  unit={t('tdee.ageUnit')}
                  value={inputs.ageYears}
                  onChange={(v) => set('ageYears', v)}
                  {...LIMITS.age}
                  format={(v) => fmt.num(v)}
                  rangeMessage={t('tdee.issues.age_out_of_range')}
                  decrementLabel={t('tdee.decrease', { name: t('tdee.fields.age') })}
                  incrementLabel={t('tdee.increase', { name: t('tdee.fields.age') })}
                />
                <NumberField
                  label={t('tdee.height')}
                  unit={t('tdee.heightUnit')}
                  value={inputs.heightCm}
                  onChange={(v) => set('heightCm', v)}
                  {...LIMITS.height}
                  format={(v) => fmt.num(v)}
                  rangeMessage={t('tdee.issues.height_out_of_range')}
                  decrementLabel={t('tdee.decrease', { name: t('tdee.fields.height') })}
                  incrementLabel={t('tdee.increase', { name: t('tdee.fields.height') })}
                />
                <NumberField
                  label={t('tdee.weight')}
                  unit={t('tdee.weightUnit')}
                  value={inputs.weightKg}
                  onChange={(v) => set('weightKg', v)}
                  {...LIMITS.weight}
                  decimals
                  format={kg}
                  rangeMessage={t('tdee.issues.weight_out_of_range')}
                  decrementLabel={t('tdee.decrease', { name: t('tdee.fields.weight') })}
                  incrementLabel={t('tdee.increase', { name: t('tdee.fields.weight') })}
                />
              </View>

              <Card padding={spacing.md} style={styles.block}>
                <View style={styles.switchRow}>
                  <View style={styles.flex}>
                    <Text variant="body">{t('tdee.knowBf')}</Text>
                    <Text variant="footnote" color="secondary">
                      {t('tdee.knowBfSub')}
                    </Text>
                  </View>
                  <ThemedSwitch
                    value={inputs.knowsBodyFat}
                    accessibilityLabel={t('tdee.knowBf')}
                    onValueChange={(v) => set('knowsBodyFat', v)}
                  />
                </View>
              </Card>
              {inputs.knowsBodyFat ? (
                <NumberField
                  label={t('tdee.bf')}
                  unit="%"
                  value={inputs.bodyFatPct}
                  onChange={(v) => set('bodyFatPct', v)}
                  {...LIMITS.bodyFat}
                  format={(v) => fmt.num(v)}
                  rangeMessage={t('tdee.formulaNotes.body_fat_out_of_range')}
                  decrementLabel={t('tdee.decrease', { name: t('tdee.bfName') })}
                  incrementLabel={t('tdee.increase', { name: t('tdee.bfName') })}
                />
              ) : null}

              <View style={styles.block}>
                <SectionTitle>{t('tdee.activityLabel')}</SectionTitle>
                <ChoiceGroup label={t('tdee.activityLabel')}>
                  {ACTIVITY_LEVELS.map((level, i) => (
                    <ChoiceRow
                      key={level}
                      first={i === 0}
                      title={activityName(level)}
                      subtitle={t(`tdee.activities.${level}.desc`)}
                      detail={t(`tdee.activities.${level}.steps`)}
                      selected={inputs.activity === level}
                      onPress={() => void chooseActivity(level)}
                      trailing={
                        <Text variant="subheadline" color="secondary">
                          {factorText(level)}
                        </Text>
                      }
                    />
                  ))}
                </ChoiceGroup>
                <Text variant="footnote" color="secondary" style={styles.caption}>
                  {t('tdee.activityHint')}
                </Text>
              </View>

              <Card padding={spacing.md} style={styles.block}>
                <Text variant="footnote" color="secondary">
                  {t('tdee.formulaCaption')}
                </Text>
                <Text variant="headline">{t(`tdee.formulas.${bmr.formula}`)}</Text>
                <Text variant="footnote" color="secondary">
                  {formulaNote}
                </Text>
              </Card>
            </Reveal>
          )}

          <Text variant="footnote" color="secondary">
            {t('tdee.disclaimer')}
          </Text>
        </Screen>
        <ActionBar
          caption={t('tdee.estimate')}
          value={state.loading ? null : t('tdee.kcalValue', { kcal: kcal(energy.tdeeKcal) })}>
          <Button
            title={t('tdee.seeResult')}
            onPress={() => goTo('result')}
            symbol="chevron.right"
            disabled={state.loading}
          />
        </ActionBar>
      </>
    );
  }

  // ------------------------------------------------------------------------------------------
  // Result step

  const { explanation, targets } = selected;
  const distance = result.targetKg == null ? 0 : result.targetKg - inputs.weightKg;
  const anyFloor = result.options.some((o) => o.result.explanation.floorApplied);
  const blocker = result.blockers[0];
  const tLimits = targetLimits(inputs.goal, inputs.weightKg);

  const etaText = (reachWeek: number | null): string => {
    if (result.targetKg == null) return t('tdee.eta.keep', { kg: kg(inputs.weightKg) });
    if (reachWeek === 0) return t('tdee.eta.reached');
    if (reachWeek == null) return t('tdee.eta.stalled', { target: kg(result.targetKg) });
    return t('tdee.eta.onTrack', { count: reachWeek, target: kg(result.targetKg), date: monthYear(reachWeek) });
  };

  const { path } = result;
  const last = path.points[path.points.length - 1];
  const roadmapCaption =
    result.targetKg == null
      ? t('tdee.roadmap.captionKeep', { kg: kg(inputs.weightKg) })
      : path.reachWeek != null && path.reachWeek > 0 && path.reachWeek <= path.weeks
        ? t('tdee.roadmap.captionReach', { target: kg(result.targetKg), week: path.reachWeek })
        : t('tdee.roadmap.captionEnd', {
            weeks: path.weeks,
            kg: kg(last?.weightKg ?? inputs.weightKg),
            diff: `${(last?.weightKg ?? inputs.weightKg) >= inputs.weightKg ? '+' : '−'}${kg(
              Math.abs((last?.weightKg ?? inputs.weightKg) - inputs.weightKg),
            )}`,
          });
  const chartLabel =
    result.targetKg == null
      ? t('tdee.roadmap.chartA11yKeep', { weeks: path.weeks, from: kg(inputs.weightKg) })
      : t('tdee.roadmap.chartA11y', {
          weeks: path.weeks,
          from: kg(inputs.weightKg),
          to: kg(last?.weightKg ?? inputs.weightKg),
          target: kg(result.targetKg),
        });

  const bmrStep =
    energy.bmr.formula === 'katch_mcardle'
      ? t('tdee.why.bmrKatch', {
          w: kg(inputs.weightKg),
          bf: fmt.num(inputs.bodyFatPct),
          lbm: kg(energy.bmr.leanMassKg ?? 0),
          bmr: kcal(Math.round(energy.bmr.kcal)),
        })
      : t('tdee.why.bmrMifflin', {
          w: kg(inputs.weightKg),
          h: fmt.num(inputs.heightCm),
          age: inputs.ageYears,
          s: inputs.sex === 'male' ? '+ 5' : '− 161',
          bmr: kcal(Math.round(energy.bmr.kcal)),
        });
  const deltaStep =
    result.goal === 'maintain'
      ? t('tdee.why.deltaKeep', { tdee: kcal(energy.tdeeKcal) })
      : t(result.goal === 'lose_fat' ? 'tdee.why.deltaLose' : 'tdee.why.deltaGain', {
          kg: rate(explanation.plannedKgPerWeek),
          kcal: kcal(Math.abs(explanation.plannedDailyDeltaKcal)),
        });
  const whySteps = [
    bmrStep,
    t('tdee.why.tdee', {
      factor: fmt.num(energy.activityFactor, 3),
      activity: activityName(inputs.activity).toLowerCase(),
      tdee: kcal(energy.tdeeKcal),
    }),
    deltaStep,
    t('tdee.why.floor', { min: kcal(nutrition.MIN_KCAL_BY_SEX[inputs.sex]), floor: kcal(energy.floorKcal) }),
  ];

  const action = !state.signedIn ? (
    <Button title={t('tdee.signUp')} onPress={() => router.push('/welcome' as Href)} />
  ) : (
    <Button
      title={t('tdee.apply')}
      accessibilityLabel={t('tdee.applyA11y', { kcal: kcal(targets.kcal) })}
      onPress={() => void onApply()}
      loading={apply.isPending}
      disabled={!state.canSave || state.loading || apply.isPending}
    />
  );

  return (
    <>
      <BackHeader />
      <Screen key="result" title={t('tdee.resultTitle')} eyebrow={t('tdee.step2')} bottomInset={ACTION_BAR_HEIGHT}>
        <Card padding={spacing.md} style={styles.summary}>
          <Text variant="subheadline" style={styles.flex}>
            {summary}
          </Text>
          <Button
            title={t('tdee.edit')}
            accessibilityLabel={t('tdee.editA11y')}
            variant="tinted"
            size="small"
            onPress={() => goTo('input')}
          />
        </Card>

        <Card style={styles.block}>
          <Text variant="footnote" color="secondary">
            {t('tdee.tdeeCaption')}
          </Text>
          <View
            style={styles.bigRow}
            accessible
            accessibilityLabel={t('tdee.tdeeA11y', {
              kcal: kcal(energy.tdeeKcal),
              low: kcal(energy.band.low),
              high: kcal(energy.band.high),
            })}>
            <Text variant="metricLarge">{kcal(Math.round(energy.tdeeKcal / 10) * 10)}</Text>
            <Text variant="subheadline" color="secondary">
              {t('tdee.kcalPerDay')}
            </Text>
          </View>
          <Text variant="footnote" color="secondary">
            {t('tdee.band', { low: kcal(energy.band.low), high: kcal(energy.band.high) })}
          </Text>
          <View style={[styles.split, { borderTopColor: colors.separator }]}>
            <View style={styles.flex}>
              <Text variant="caption" color="secondary">
                {t('tdee.bmrCaption')}
              </Text>
              <Text variant="headline">{t('tdee.kcalValue', { kcal: kcal(Math.round(energy.bmr.kcal)) })}</Text>
            </View>
            <View style={styles.flex}>
              <Text variant="caption" color="secondary">
                {t('tdee.factorCaption')}
              </Text>
              <Text variant="headline">{factorText(inputs.activity)}</Text>
            </View>
          </View>
          <Text variant="footnote" color="secondary">
            {t('tdee.formulaLine', {
              formula: t(`tdee.formulas.${energy.bmr.formula}`),
              activity: activityName(inputs.activity),
              floor: kcal(energy.floorKcal),
            })}
          </Text>
        </Card>

        <View style={styles.block}>
          <SectionTitle>{t('tdee.goalLabel')}</SectionTitle>
          <SegmentedControl
            accessibilityLabel={t('tdee.goalLabel')}
            value={inputs.goal}
            onChange={(goal) => setEdits((e) => ({ ...e, goal, targetWeightKg: undefined }))}
            options={GOALS.map((g) => ({ value: g, label: t(`tdee.goals.${g}`) }))}
          />
        </View>

        {blocker ? <Note tone="warning" text={t(`tdee.lossBlocked.${blocker}`)} /> : null}

        {result.goal !== 'maintain' && result.targetKg != null ? (
          <View style={styles.block}>
            <NumberField
              label={t('tdee.targetWeight')}
              unit={t('tdee.weightUnit')}
              value={result.targetKg}
              onChange={(v) => set('targetWeightKg', v)}
              min={tLimits.min}
              max={tLimits.max}
              step={LIMITS.target.step}
              decimals
              format={kg}
              rangeMessage={t('tdee.issues.weight_out_of_range')}
              decrementLabel={t('tdee.decrease', { name: t('tdee.targetName') })}
              incrementLabel={t('tdee.increase', { name: t('tdee.targetName') })}
            />
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {distance < 0
                ? t('tdee.toLose', { kg: kg(-distance) })
                : distance > 0
                  ? t('tdee.toGain', { kg: kg(distance) })
                  : t('tdee.atTarget')}
            </Text>
          </View>
        ) : null}

        <View style={styles.block}>
          <SectionTitle>{t('tdee.ratesLabel')}</SectionTitle>
          {result.options.length === 0 ? (
            <Card padding={spacing.md} style={styles.summary}>
              <View style={styles.flex}>
                <Text variant="body" weight="600">
                  {t('tdee.maintainRow')}
                </Text>
                <Text variant="footnote" color="secondary">
                  {t('tdee.maintainSub')}
                </Text>
              </View>
              <Text variant="headline">{t('tdee.kcalValue', { kcal: kcal(targets.kcal) })}</Text>
            </Card>
          ) : (
            <ChoiceGroup label={t('tdee.ratesLabel')}>
              {result.options.map((o, i) => {
                const ex = o.result.explanation;
                const sub = ex.floorApplied
                  ? t('tdee.rateSubFloor', {
                      kg: rate(ex.effectiveKgPerWeek),
                      planned: rate(ex.plannedKgPerWeek),
                    })
                  : t('tdee.rateSub', {
                      kg: rate(ex.plannedKgPerWeek),
                      pct: fmt.num(o.result.weeklyShare * 100, 1),
                    });
                const eta = etaText(o.reachWeek);
                const name = t(`tdee.paces.${o.pace}`);
                return (
                  <ChoiceRow
                    key={o.pace}
                    first={i === 0}
                    title={name}
                    subtitle={sub}
                    detail={eta}
                    selected={result.pace === o.pace}
                    onPress={() => set('pace', o.pace)}
                    accessibilityLabel={t('tdee.rateA11y', {
                      name,
                      kcal: kcal(o.result.targets.kcal),
                      sub,
                      eta,
                    })}
                    trailing={
                      <View style={styles.rateEnd}>
                        <Text variant="headline">{kcal(o.result.targets.kcal)}</Text>
                        {ex.floorApplied ? (
                          <StatusPill tone="warning" label={t('tdee.pills.floor')} />
                        ) : o.result.fasterThanAdvised ? (
                          <StatusPill tone="warning" label={t('tdee.pills.fast')} />
                        ) : null}
                      </View>
                    }
                  />
                );
              })}
            </ChoiceGroup>
          )}
          {anyFloor ? <Note tone="warning" text={t('tdee.floorNotice', { floor: kcal(energy.floorKcal) })} /> : null}
          {selected.fasterThanAdvised && !explanation.floorApplied ? (
            <Note tone="warning" text={t(result.goal === 'lose_fat' ? 'tdee.fastNotice.lose' : 'tdee.fastNotice.gain')} />
          ) : null}
          <Text variant="footnote" color="secondary" style={styles.caption}>
            {t('tdee.rateNote', { date: fmt.dayMonth(state.today) })}
          </Text>
        </View>

        <Card style={styles.block}>
          <Text variant="headline" accessibilityRole="header">
            {t('tdee.macros.title')}
          </Text>
          <MacroSplit targets={targets} format={(n) => fmt.num(n)} />
          <Text variant="footnote" color="secondary">
            {t('tdee.macros.limits', {
              sugar: kcal(targets.sugar_g),
              fiber: kcal(targets.fiber_g),
              sodium: kcal(targets.sodium_mg),
            })}
          </Text>
          <Text variant="footnote" color="secondary">
            {t('tdee.macros.note', { gkg: fmt.num(explanation.proteinGPerKg, 1) })}
          </Text>
        </Card>

        <Card style={styles.block}>
          <Text variant="headline" accessibilityRole="header">
            {t('tdee.roadmap.title', { count: path.weeks })}
          </Text>
          <RoadmapChart
            points={path.points}
            targetKg={result.targetKg}
            accessibilityLabel={chartLabel}
            startLabel={t('tdee.roadmap.now')}
            endLabel={t('tdee.roadmap.week', { count: path.weeks })}
            targetLabel={result.targetKg != null ? t('tdee.roadmap.targetLine', { kg: kg(result.targetKg) }) : null}
          />
          <Text variant="subheadline">{roadmapCaption}</Text>
          <Text variant="footnote" color="secondary">
            {t('tdee.roadmap.fluctuation')}
          </Text>
        </Card>

        <Card style={styles.block}>
          <Text variant="headline" accessibilityRole="header">
            {t('tdee.why.title')}
          </Text>
          <StepList items={whySteps} />
          <Text variant="footnote" color="secondary">
            {t('tdee.why.footer')}
          </Text>
        </Card>

        <Note text={t('tdee.disclaimer')} icon="exclamationmark.triangle.fill" />
        {!state.signedIn ? (
          <Text variant="footnote" color="secondary">
            {t('tdee.signUpNote')}
          </Text>
        ) : !state.canSave ? (
          <Text variant="footnote" color="secondary">
            {t('tdee.previewNote')}
          </Text>
        ) : null}
      </Screen>
      <ActionBar caption={goalPaceText} value={t('tdee.kcalValue', { kcal: kcal(targets.kcal) })}>
        {action}
      </ActionBar>
    </>
  );
}

/**
 * Step 1 while the profile / weight / goal load: the same blocks as the form (note, sex, the three
 * number cards, body-fat switch, activity list, formula card) with placeholders for the values.
 */
function TdeeFormSkeleton() {
  const { t } = useTranslation('tools');
  const { colors } = useTheme();
  return (
    <SkeletonGroup style={styles.form}>
      <Skeleton height={60} radius={radii.inner} />
      <View style={styles.block}>
        <SectionTitle>{t('tdee.sexLabel')}</SectionTitle>
        <Skeleton height={36} radius={10} />
      </View>
      <View style={styles.grid}>
        {[0, 1, 2].map((i) => (
          <Card key={i} padding={spacing.md} style={styles.numberSkeleton}>
            <SkeletonText variant="footnote" width="40%" />
            <Skeleton height={MIN_TOUCH} radius={radii.pill} />
          </Card>
        ))}
      </View>
      <Card padding={spacing.md} style={styles.block}>
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text variant="body">{t('tdee.knowBf')}</Text>
            <Text variant="footnote" color="secondary">
              {t('tdee.knowBfSub')}
            </Text>
          </View>
          <Skeleton width={51} height={31} radius={radii.pill} />
        </View>
      </Card>
      <View style={styles.block}>
        <SectionTitle>{t('tdee.activityLabel')}</SectionTitle>
        <View style={[styles.choices, { backgroundColor: colors.surface }]}>
          {ACTIVITY_LEVELS.map((level, i) => (
            <View
              key={level}
              style={[
                styles.choiceSkeleton,
                i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null,
              ]}>
              <Skeleton width={22} height={22} radius={radii.pill} />
              <View style={styles.flex}>
                <SkeletonText width="45%" />
                <SkeletonText variant="footnote" width="80%" />
                <SkeletonText variant="footnote" width="40%" />
              </View>
            </View>
          ))}
        </View>
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('tdee.activityHint')}
        </Text>
      </View>
      <Card padding={spacing.md} style={styles.block}>
        <Text variant="footnote" color="secondary">
          {t('tdee.formulaCaption')}
        </Text>
        <SkeletonText variant="headline" width="50%" />
        <SkeletonText variant="footnote" lines={2} />
      </Card>
    </SkeletonGroup>
  );
}

/** Fades in what replaced the placeholders; renders it as is when it was there at once. */
function Reveal({ fade, style, children }: { fade: boolean; style: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return fade ? <FadeIn style={style}>{children}</FadeIn> : <>{children}</>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  /** Same gap as the Screen's children. */
  form: { gap: 20 },
  /** NumberField card: label + 44-pt row (same min width, so the cards wrap the same way). */
  numberSkeleton: { gap: spacing.sm, flex: 1, minWidth: 240 },
  choices: { borderRadius: radii.group, overflow: 'hidden' },
  /** ChoiceRow: radio + title / description / steps. */
  choiceSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  block: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  caption: { paddingHorizontal: spacing.xs },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  split: {
    flexDirection: 'row',
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
  rateEnd: { alignItems: 'flex-end', gap: 4, maxWidth: 140 },
});
