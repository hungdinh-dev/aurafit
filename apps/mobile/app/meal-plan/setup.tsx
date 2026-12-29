import { nutrition, time } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { useFormat } from '@/features/coach/lib/format';
import { useMealPlan, usePlanTargets, useSavePlan, weekStartOf } from '@/features/mealplan/api';
import { refName, moneyText } from '@/features/mealplan/format';
import { ACTION_BAR_HEIGHT, ActionBar, ChoiceGroup, ChoiceRow, Note, SectionTitle } from '@/features/tools/components';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useLanguage } from '@/i18n';
import {
  Button,
  Card,
  Chip,
  SegmentedControl,
  Screen,
  SkeletonCard,
  SkeletonText,
  Stepper,
  SymbolIcon,
  Text,
  TextField,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const STEPS = ['goal', 'meals', 'avoid', 'life', 'review'] as const;
type Step = (typeof STEPS)[number];
const BUDGET_STEP = 10_000;

function resolveWeek(raw: unknown): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return typeof v === 'string' && time.isValidLocalDate(v) ? time.startOfWeek(v) : weekStartOf();
}

/** Tạo thực đơn – MealPlanSetup design (screen 47 · PLN-01): 5 short steps, then the week is built on device. */
export default function MealPlanSetupScreen() {
  const params = useLocalSearchParams<{ week?: string }>();
  const weekStart = resolveWeek(params.week);
  const plan = useMealPlan(weekStart);
  const { targets, isLoading } = usePlanTargets();
  const { t } = useTranslation(['mealplan', 'common']);
  useDocumentTitle(`${t('setup.title')} · ${t('common:appName')}`);

  if (plan.isLoading || isLoading) {
    return (
      <>
        <BackHeader />
        <Screen title={t('setup.title')}>
          <SkeletonCard style={styles.skeleton}>
            <SkeletonText variant="title" width="50%" />
            <SkeletonText variant="subheadline" lines={3} />
          </SkeletonCard>
        </Screen>
      </>
    );
  }
  // Keyed by plan so a loaded plan's settings seed the form once.
  return <SetupForm key={plan.data?.plan.id ?? 'new'} weekStart={weekStart} initial={plan.data?.settings ?? null} targets={targets} />;
}

function SetupForm({
  weekStart,
  initial,
  targets,
}: {
  weekStart: string;
  initial: nutrition.MealPlanSettings | null;
  targets: nutrition.PlanTargets | null;
}) {
  const { t } = useTranslation(['mealplan', 'common']);
  const [lang] = useLanguage();
  const { colors } = useTheme();
  const fmt = useFormat();
  const save = useSavePlan();
  const [step, setStep] = useState<Step>('goal');
  const [s, setS] = useState<nutrition.MealPlanSettings>(initial ?? nutrition.DEFAULT_MEAL_PLAN_SETTINGS);
  const set = <K extends keyof nutrition.MealPlanSettings>(k: K, v: nutrition.MealPlanSettings[K]) => setS((p) => ({ ...p, [k]: v }));
  const stepIndex = STEPS.indexOf(step);
  const isEdit = initial != null;

  const split = nutrition.mealSplit(s);
  const splitRows = nutrition.PLAN_SLOTS.filter((slot) => split[slot] != null).map((slot) => ({
    slot,
    pct: Math.round((split[slot] ?? 0) * 100),
    kcal: targets ? Math.round((targets.kcal * (split[slot] ?? 0)) / 5) * 5 : null,
  }));

  // "Ví dụ thứ Năm": a real day from the generator with the current answers.
  const sampleDate = time.addDays(weekStart, 3);
  const sample = useMemo(
    () =>
      step === 'review' && targets
        ? nutrition.generatePlanDay({ date: sampleDate, weekStart, targets, settings: s, seed: nutrition.seedFromString(weekStart) })
        : [],
    [step, targets, sampleDate, weekStart, s],
  );

  const create = async () => {
    if (!targets) return;
    if (isEdit) {
      const ok = await dialog.confirm({
        title: t('setup.rebuildTitle'),
        message: t('setup.rebuildBody'),
        confirmLabel: t('setup.rebuild'),
        cancelLabel: t('common:actions.cancel'),
      });
      if (!ok) return;
    }
    try {
      await save.mutateAsync({ weekStart, settings: s, targets });
      haptics.success();
      if (router.canGoBack()) router.back();
      else router.replace(`/meal-plan?week=${weekStart}` as Href);
    } catch {
      haptics.error();
      void dialog.notify({ title: t('errors.generic') });
    }
  };

  const avoidLabels = [...s.avoid.map((a) => t(`avoid.${a}`)), ...(s.avoidText.trim() ? [s.avoidText.trim()] : [])];
  const summary: { label: string; value: string; step: Step }[] = [
    {
      label: t('setup.summary.goal'),
      value: targets
        ? t('setup.summary.goalValue', { kcal: fmt.num(targets.kcal), p: Math.round(targets.protein_g), c: Math.round(targets.carb_g), f: Math.round(targets.fat_g) })
        : '—',
      step: 'goal',
    },
    {
      label: t('setup.summary.meals'),
      value: `${t('setup.summary.mealsValue', { mains: s.mains, count: s.snacks })} · ${t(`styles.${s.style}.name`)}`,
      step: 'meals',
    },
    { label: t('setup.summary.avoid'), value: avoidLabels.length ? avoidLabels.join(', ') : t('setup.summary.none'), step: 'avoid' },
    {
      label: t('setup.summary.life'),
      value: [
        t(s.eatOutLunch ? 'setup.summary.lunchOut' : 'setup.summary.lunchHome'),
        s.maxCookMin >= 60 ? t('setup.cookAny') : t('setup.cookMax', { count: s.maxCookMin }),
        s.budgetVnd > 0 ? t('setup.summary.budget', { money: moneyText(s.budgetVnd, lang) }) : t('setup.summary.noBudget'),
        t('setup.summary.people', { count: s.people }),
        s.batch ? t('setup.summary.batch', { count: s.reuse }) : t('setup.summary.noBatch'),
      ].join(' · '),
      step: 'life',
    },
  ];

  return (
    <>
      <BackHeader />
      <Screen key={step} title={t(`setup.steps.${step}.title`)} eyebrow={t('setup.progress', { n: stepIndex + 1, total: STEPS.length, name: t(`setup.steps.${step}.short`) })} bottomInset={ACTION_BAR_HEIGHT}>
        <View
          style={styles.progress}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 1, max: STEPS.length, now: stepIndex + 1 }}
          accessibilityLabel={t('setup.progressA11y')}>
          {STEPS.map((x, i) => (
            <View key={x} style={[styles.seg, { backgroundColor: i <= stepIndex ? colors.tint : colors.fill }]} />
          ))}
        </View>
        <Text variant="subheadline" color="secondary">
          {t(`setup.steps.${step}.lead`, { kcal: targets ? fmt.num(targets.kcal) : '—' })}
        </Text>

        {step === 'goal' ? (
          targets ? (
            <>
              <Card style={styles.goal}>
                <Text variant="footnote" color="secondary">
                  {t('setup.energy')}
                </Text>
                <View style={styles.kcalRow}>
                  <Text variant="metricLarge">{fmt.num(targets.kcal)}</Text>
                  <Text variant="subheadline" color="secondary">
                    {t('setup.kcalPerDay')}
                  </Text>
                </View>
                <View style={styles.macroRow}>
                  {(
                    [
                      ['protein', targets.protein_g, 4, colors.data.protein],
                      ['carb', targets.carb_g, 4, colors.data.carb],
                      ['fat', targets.fat_g, 9, colors.data.fat],
                    ] as const
                  ).map(([k, g, f, color]) => (
                    <View key={k} style={styles.flex}>
                      <View style={styles.legend}>
                        <View style={[styles.dot, { backgroundColor: color }]} />
                        <Text variant="caption" color="secondary">
                          {t(`macros.${k}`)}
                        </Text>
                      </View>
                      <Text variant="headline">{t('units.grams', { value: Math.round(g) })}</Text>
                      <Text variant="caption" color="secondary">
                        {t('setup.energyShare', { pct: Math.round(((g * f) / targets.kcal) * 100) })}
                      </Text>
                    </View>
                  ))}
                </View>
              </Card>
              <Button title={t('setup.editTargets')} variant="plain" symbol="slider.horizontal.3" onPress={() => router.push('/plan/details')} />
              <Note text={t('setup.goalNote')} />
            </>
          ) : (
            <Note text={t('week.noTargets')} tone="warning" />
          )
        ) : null}

        {step === 'meals' ? (
          <>
            <SectionTitle>{t('setup.mains')}</SectionTitle>
            <SegmentedControl
              accessibilityLabel={t('setup.mains')}
              options={[
                { value: '2', label: t('setup.mainsOption', { count: 2 }) },
                { value: '3', label: t('setup.mainsOption', { count: 3 }) },
              ]}
              value={String(s.mains) as '2' | '3'}
              onChange={(v) => set('mains', v === '2' ? 2 : 3)}
            />
            <SectionTitle>{t('setup.snacks')}</SectionTitle>
            <SegmentedControl
              accessibilityLabel={t('setup.snacks')}
              options={[
                { value: '0', label: t('setup.snacksNone') },
                { value: '1', label: t('setup.mainsOption', { count: 1 }) },
                { value: '2', label: t('setup.mainsOption', { count: 2 }) },
              ]}
              value={String(s.snacks) as '0' | '1' | '2'}
              onChange={(v) => set('snacks', v === '0' ? 0 : v === '1' ? 1 : 2)}
            />
            <Card style={styles.split} accessibilityLabel={t('setup.splitA11y')}>
              {splitRows.map((r) => (
                <View key={r.slot} style={styles.splitRow}>
                  <Text variant="subheadline" style={styles.flex}>
                    {t('setup.splitRow', { slot: t(`slots.${r.slot}`), pct: r.pct })}
                  </Text>
                  {r.kcal != null ? <Text variant="subheadline" weight="600">{t('units.kcal', { value: fmt.num(r.kcal) })}</Text> : null}
                </View>
              ))}
            </Card>
            <SectionTitle>{t('setup.style')}</SectionTitle>
            <ChoiceGroup label={t('setup.style')}>
              {nutrition.PLAN_STYLES.map((st, i) => (
                <ChoiceRow
                  key={st}
                  first={i === 0}
                  title={t(`styles.${st}.name`)}
                  subtitle={t(`styles.${st}.desc`)}
                  selected={s.style === st}
                  onPress={() => set('style', st)}
                />
              ))}
            </ChoiceGroup>
          </>
        ) : null}

        {step === 'avoid' ? (
          <>
            <View style={styles.chips} accessibilityLabel={t('setup.avoidA11y')}>
              {nutrition.AVOID_OPTIONS.map((a) => {
                const on = s.avoid.includes(a);
                return (
                  <Chip
                    key={a}
                    label={t(`avoid.${a}`)}
                    selected={on}
                    symbol={on ? 'checkmark' : undefined}
                    onPress={() => set('avoid', on ? s.avoid.filter((x) => x !== a) : [...s.avoid, a])}
                  />
                );
              })}
            </View>
            <TextField
              label={t('setup.dislikes')}
              placeholder={t('setup.dislikesPlaceholder')}
              value={s.avoidText}
              onChangeText={(v) => set('avoidText', v.slice(0, 200))}
              autoCorrect={false}
            />
            <Note text={t('setup.allergyNote')} tone="warning" />
          </>
        ) : null}

        {step === 'life' ? (
          <>
            <Card style={styles.block}>
              <SwitchRow
                title={t('setup.eatOut')}
                subtitle={t('setup.eatOutHint')}
                value={s.eatOutLunch}
                onChange={(v) => set('eatOutLunch', v)}
              />
              <SectionTitle>{t('setup.cookTime')}</SectionTitle>
              <SegmentedControl
                accessibilityLabel={t('setup.cookTime')}
                options={nutrition.COOK_TIME_OPTIONS.map((m) => ({
                  value: String(m) as '15' | '30' | '45' | '60',
                  label: m >= 60 ? t('setup.cookAnyShort') : t('setup.cookMaxShort', { count: m }),
                }))}
                value={String(s.maxCookMin) as '15' | '30' | '45' | '60'}
                onChange={(v) => set('maxCookMin', Number(v) as nutrition.CookTimeOption)}
              />
            </Card>
            <Card style={styles.block}>
              <View style={styles.stepRow}>
                <View style={styles.flex}>
                  <Text variant="subheadline" weight="600">
                    {t('setup.budget')}
                  </Text>
                  <Text variant="caption" color="secondary">
                    {t('setup.budgetNote', { week: moneyText(s.budgetVnd * 7, lang) })}
                    {s.eatOutLunch ? ` · ${t('setup.budgetOut')}` : ''}
                  </Text>
                </View>
                <Stepper
                  value={s.budgetVnd}
                  onChange={(v) => set('budgetVnd', v)}
                  min={nutrition.BUDGET_MIN_VND}
                  max={nutrition.BUDGET_MAX_VND}
                  step={BUDGET_STEP}
                  format={(v) => moneyText(v, lang)}
                  accessibilityLabel={t('setup.budget')}
                  decrementLabel={t('setup.budgetDec')}
                  incrementLabel={t('setup.budgetInc')}
                />
              </View>
            </Card>
            <Card style={styles.block}>
              <View style={styles.stepRow}>
                <View style={styles.flex}>
                  <Text variant="subheadline" weight="600">
                    {t('setup.people')}
                  </Text>
                  <Text variant="caption" color="secondary">
                    {s.people === 1 ? t('setup.peopleOne') : t('setup.peopleMany', { count: s.people })}
                  </Text>
                </View>
                <Stepper
                  value={s.people}
                  onChange={(v) => set('people', v)}
                  min={1}
                  max={nutrition.PEOPLE_MAX}
                  format={(v) => t('setup.peopleValue', { count: v })}
                  accessibilityLabel={t('setup.people')}
                  decrementLabel={t('setup.peopleDec')}
                  incrementLabel={t('setup.peopleInc')}
                />
              </View>
            </Card>
            <Card style={styles.block}>
              <SwitchRow title={t('setup.batch')} subtitle={t('setup.batchHint')} value={s.batch} onChange={(v) => set('batch', v)} />
              {s.batch ? (
                <>
                  <SectionTitle>{t('setup.reuse')}</SectionTitle>
                  <SegmentedControl
                    accessibilityLabel={t('setup.reuse')}
                    options={(['1', '2', '3'] as const).map((v) => ({ value: v, label: t('setup.reuseOption', { count: Number(v) }) }))}
                    value={String(s.reuse) as '1' | '2' | '3'}
                    onChange={(v) => set('reuse', Number(v) as 1 | 2 | 3)}
                  />
                </>
              ) : null}
            </Card>
          </>
        ) : null}

        {step === 'review' ? (
          <>
            <Card padding={0}>
              {summary.map((r, i) => (
                <Pressable
                  key={r.label}
                  accessibilityRole="button"
                  accessibilityLabel={t('setup.editA11y', { label: r.label, value: r.value })}
                  onPress={() => setStep(r.step)}
                  style={({ pressed }) => [
                    styles.summaryRow,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
                    pressed && { opacity: 0.6 },
                  ]}>
                  <View style={styles.flex}>
                    <Text variant="caption" color="secondary">
                      {r.label}
                    </Text>
                    <Text variant="subheadline">{r.value}</Text>
                  </View>
                  <SymbolIcon name="chevron.right" size={14} color={colors.tertiaryLabel} />
                </Pressable>
              ))}
            </Card>
            {targets && sample.length > 0 ? (
              <Card style={styles.block} accessibilityLabel={t('setup.sampleA11y')}>
                <Text variant="footnote" color="secondary">
                  {t('setup.sample', { day: fmt.longDate(sampleDate) })}
                </Text>
                {nutrition.PLAN_SLOTS.map((slot) => {
                  const meal = sample.filter((it) => it.slot === slot);
                  if (meal.length === 0) return null;
                  return (
                    <View key={slot} style={styles.sampleRow}>
                      <Text variant="subheadline" weight="600" style={styles.sampleSlot}>
                        {t(`slots.${slot}`)}
                      </Text>
                      <Text variant="subheadline" color="secondary" style={styles.flex}>
                        {meal.map((it) => refName(it.ref, lang)).join(', ')}
                      </Text>
                      <Text variant="subheadline">{fmt.num(nutrition.planTotals(meal).kcal)}</Text>
                    </View>
                  );
                })}
                {(() => {
                  const tot = nutrition.planTotals(sample);
                  const st = nutrition.planDayStatus(tot, targets);
                  return (
                    <Text variant="caption" color={st.ok ? 'secondary' : 'warning'}>
                      {t('setup.sampleTotal', {
                        kcal: fmt.num(tot.kcal),
                        target: fmt.num(targets.kcal),
                        p: Math.round(tot.protein_g),
                        c: Math.round(tot.carb_g),
                        f: Math.round(tot.fat_g),
                      })}
                    </Text>
                  );
                })()}
              </Card>
            ) : null}
            <Text variant="footnote" color="secondary">
              {t('setup.reviewNote')}
            </Text>
          </>
        ) : null}
      </Screen>

      <ActionBar caption={t('setup.barCaption')} value={targets ? t('units.kcal', { value: fmt.num(targets.kcal) }) : '—'}>
        <View style={styles.barButtons}>
          {stepIndex > 0 ? <Button title={t('setup.back')} variant="gray" size="medium" onPress={() => setStep(STEPS[stepIndex - 1]!)} /> : null}
          {step !== 'review' ? (
            <Button title={t('setup.next')} size="medium" disabled={!targets} onPress={() => setStep(STEPS[stepIndex + 1]!)} />
          ) : (
            <Button
              title={isEdit ? t('setup.rebuild') : t('setup.create')}
              size="medium"
              loading={save.isPending}
              disabled={!targets || save.isPending}
              onPress={() => void create()}
            />
          )}
        </View>
      </ActionBar>
    </>
  );
}

function SwitchRow({ title, subtitle, value, onChange }: { title: string; subtitle: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.switchRow}>
      <View style={styles.flex}>
        <Text variant="subheadline" weight="600">
          {title}
        </Text>
        <Text variant="caption" color="secondary">
          {subtitle}
        </Text>
      </View>
      <ThemedSwitch value={value} onValueChange={onChange} accessibilityLabel={title} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  skeleton: { gap: spacing.sm, padding: spacing.lg },
  progress: { flexDirection: 'row', gap: spacing.xs },
  seg: { flex: 1, height: 4, borderRadius: radii.pill },
  goal: { gap: spacing.sm },
  kcalRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  macroRow: { flexDirection: 'row', gap: spacing.md },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  split: { gap: spacing.sm },
  splitRow: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  block: { gap: spacing.md },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, minHeight: 56 },
  sampleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  sampleSlot: { width: 56 },
  barButtons: { flexDirection: 'row', gap: spacing.sm },
});
