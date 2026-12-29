import type { nutrition } from '@aurafit/core';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { dateFromLocal, useFormat, type Formatter } from '@/features/coach/lib/format';
import { PaceOption, StatusNote, type Badge } from '@/features/onboarding/components';
import { signedKg } from '@/features/onboarding/format';
import { Card, FadeIn, GrowIn, SymbolIcon, Text, radii, spacing, staggerDelay, useTheme } from '@/ui';

import { SOURCES, activityDays, type PlanTraining, type SourceKey } from '../model';
import { PlanRow, SafetyRow, SourceRefs, Stat, WhyLine, openSource } from './PlanBits';
import { WeightChart } from './WeightChart';

/**
 * Sections of the detailed plan (PlanV2 board, top to bottom). Each takes the plan summary and
 * its input; every number has a "why" line with its sources (FR-8).
 */

type SectionProps = { plan: nutrition.PlanSummary; input: nutrition.PlanInput };

/** "16/2" this year and the next 10 months, "16/2/2028" further away. */
export function useDateLabel(today: string) {
  const f = useFormat();
  return (d: string) => {
    const far = dateFromLocal(d).getTime() - dateFromLocal(today).getTime() > 300 * 86_400_000;
    return far
      ? new Intl.DateTimeFormat(f.locale, { day: 'numeric', month: 'numeric', year: 'numeric' }).format(dateFromLocal(d))
      : f.dayMonth(d);
  };
}

function SectionTitle({ title, badge }: { title: string; badge?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionTitle}>
      <Text variant="headline" accessibilityRole="header" style={styles.flex}>
        {title}
      </Text>
      {badge ? (
        <View style={[styles.pill, { backgroundColor: colors.tintSoft }]}>
          <Text variant="caption" weight="600" color={colors.tintText}>
            {badge}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const paceLabel = (t: TFunction<'plan'>, pace: nutrition.ResolvedPace) => t(`paces.${pace}`);

// ---------------------------------------------------------------------------------------------

/** Answers the plan is built from (static chips). */
export function InputsSection({ input, dateLabel }: { input: nutrition.PlanInput; dateLabel: (d: string) => string }) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  const f = useFormat();
  const chips: string[] = [
    t(`inputs.sexAge.${input.sex ?? 'male'}`, { age: input.ageYears }),
    t('inputs.size', { height: f.num(input.heightCm), weight: f.num(input.weightKg, 1) }),
    t(`inputs.activity.${input.activityLevel}`),
  ];
  if (input.experience) chips.push(t(`inputs.experience.${input.experience}`));
  if (input.goal === 'maintain') chips.push(t('inputs.keep', { kg: f.num(input.weightKg, 1) }));
  else {
    chips.push(input.targetWeightKg != null ? t('inputs.target', { kg: f.num(input.targetWeightKg, 1) }) : t('inputs.noTarget'));
    chips.push(input.targetDate ? t('inputs.deadline', { date: dateLabel(input.targetDate) }) : t('inputs.noDeadline'));
  }
  return (
    <View accessible accessibilityLabel={t('inputs.a11y', { list: chips.join(', ') })} style={styles.chips}>
      {chips.map((c) => (
        <View key={c} style={[styles.chip, { backgroundColor: colors.fill }]}>
          <Text variant="footnote" color="secondary">
            {c}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Mode, from → to, ETA, deadline verdict and the three headline numbers. */
export function SummarySection({ plan, input, dateLabel }: SectionProps & { dateLabel: (d: string) => string }) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  const f = useFormat();
  const pct = f.num(plan.pctPerWeek, 2);
  const mode =
    plan.pace == null
      ? t('summary.noDeficit')
      : t(plan.requestedPace === 'auto' ? 'summary.modeAuto' : 'summary.mode', { pace: paceLabel(t, plan.pace), pct });
  const target = input.targetWeightKg;
  const fromTo =
    plan.goal === 'maintain'
      ? t('summary.keep', { kg: f.num(input.weightKg, 1) })
      : target != null
        ? t('summary.fromTo', { from: f.num(input.weightKg, 1), to: f.num(target, 1) })
        : t('summary.now', { kg: f.num(input.weightKg, 1) });
  const etaLine =
    plan.goal === 'maintain'
      ? t('summary.maintainLine', { kcal: f.num(plan.kcal) })
      : plan.eta && plan.weeks != null
        ? t('summary.eta', { date: dateLabel(plan.eta), count: Math.max(1, Math.ceil(plan.weeks)) })
        : t('summary.noEta');

  const dl = plan.deadline;
  let verdict: { tone: 'tint' | 'warning' | 'destructive'; text: string } | null = null;
  if (dl) {
    if (dl.meets) {
      verdict = { tone: 'tint', text: t('summary.deadlineMet', { date: dateLabel(dl.date), count: Math.max(0, -(dl.lateDays ?? 0)) }) };
    } else {
      const late = dl.lateDays != null && dl.lateDays > 0 ? t('summary.deadlineLate', { count: dl.lateDays, date: dateLabel(dl.date) }) : '';
      const needPct = f.num(dl.pctPerWeek, 2);
      const why =
        dl.status === 'over'
          ? t('summary.deadlineOver', { pct: needPct })
          : plan.result.explanation.floorApplied
            ? t('summary.deadlineFloor', { pct: needPct, kcal: f.num(plan.result.explanation.floorKcal) })
            : t('summary.deadlineFaster', { pct: needPct });
      verdict = { tone: dl.status === 'over' ? 'destructive' : 'warning', text: [late, why].filter(Boolean).join(' ') };
    }
  }

  const kg = plan.losing ? -plan.effectiveKgPerWeek : plan.gaining ? plan.effectiveKgPerWeek : 0;
  return (
    <Card>
      <View style={styles.gapMd}>
        <View style={[styles.pill, styles.selfStart, { backgroundColor: colors.tintSoft }]}>
          <Text variant="caption" weight="600" color={colors.tintText}>
            {mode}
          </Text>
        </View>
        <View style={styles.gapXs}>
          <Text variant="title" weight="700">
            {fromTo}
          </Text>
          <Text variant="subheadline" color="secondary">
            {etaLine}
          </Text>
        </View>
        {verdict ? <StatusNote tone={verdict.tone} text={verdict.text} /> : null}
        <View style={styles.stats}>
          <Stat value={f.num(plan.kcal)} label={t('summary.stats.kcal')} />
          <Stat value={signedKg(Math.round(kg * 100) / 100, f, 2)} label={t('summary.stats.kg')} delay={staggerDelay(1)} />
          <Stat value={t('summary.grams', { g: f.num(plan.result.targets.protein_g) })} label={t('summary.stats.protein')} delay={staggerDelay(2)} />
        </View>
      </View>
    </Card>
  );
}

/** Pace compare: kcal, rate, ETA and deadline badge per pace; tapping one re-plans. */
export function CompareSection({
  plan,
  compare,
  onPick,
  dateLabel,
}: {
  plan: nutrition.PlanSummary;
  compare: { pace: nutrition.ResolvedPace; plan: nutrition.PlanSummary }[];
  onPick: (pace: nutrition.ResolvedPace) => void;
  dateLabel: (d: string) => string;
}) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  if (!compare.length) return null;
  return (
    <View style={styles.gapSm} accessibilityRole="radiogroup" accessibilityLabel={t('compare.a11y')}>
      <SectionTitle title={t('compare.title')} />
      {compare.map(({ pace, plan: p }, i) => {
        const locked = pace === 'hard' && !p.hardAllowed;
        const badges: Badge[] = [];
        if (p.deadline && !locked) {
          if (p.deadline.meets) badges.push({ text: t('compare.onTime'), tone: 'tint' });
          else if (p.deadline.lateDays != null && p.deadline.lateDays > 0)
            badges.push({ text: t('compare.late', { count: p.deadline.lateDays }), tone: 'warning' });
        }
        return (
          <FadeIn key={pace} delay={staggerDelay(i)}>
            <PaceOption
              label={paceLabel(t, pace)}
              kcal={locked ? undefined : t('compare.line', { kcal: f.num(p.kcal), rate: signedKg(p.losing ? -round2(p.effectiveKgPerWeek) : round2(p.effectiveKgPerWeek), f, 2) })}
              desc={locked ? t('compare.hardLocked') : p.eta ? t('compare.eta', { date: dateLabel(p.eta) }) : t('summary.noEta')}
              badges={badges}
              selected={plan.pace === pace}
              disabled={locked}
              onPress={() => onPick(pace)}
            />
          </FadeIn>
        );
      })}
    </View>
  );
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Expected weight with the ETA range and the deadline. */
export function ChartSection({ plan, input, dateLabel }: SectionProps & { dateLabel: (d: string) => string }) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  const target = plan.goal === 'maintain' ? null : input.targetWeightKg;
  const from = f.num(input.weightKg, 1);
  const a11y =
    target != null && plan.eta
      ? plan.deadline
        ? t('chart.a11yDeadline', { from, to: f.num(target, 1), date: dateLabel(plan.eta), deadline: dateLabel(plan.deadline.date) })
        : t('chart.a11y', { from, to: f.num(target, 1), date: dateLabel(plan.eta) })
      : plan.goal === 'maintain'
        ? t('chart.keep', { kg: from })
        : t('chart.noTarget');
  const caption =
    plan.goal === 'maintain'
      ? t('chart.keep', { kg: from })
      : plan.etaRange
        ? t('chart.range', { early: dateLabel(plan.etaRange.early), late: dateLabel(plan.etaRange.late) })
        : t('chart.noTarget');
  return (
    <Card>
      <View style={styles.gapSm}>
        <SectionTitle title={t('chart.title')} />
        <Text variant="subheadline" color="secondary">
          {caption}
        </Text>
        <WeightChart plan={plan} weightKg={input.weightKg} targetWeightKg={target} accessibilityLabel={a11y} />
        <WhyLine text={t('chart.note')} refs={['hall', 'hacker']} />
      </View>
    </Card>
  );
}

function StepRow({ op, label, value, why, refs, strong }: { op?: string; label: string; value: string; why?: string; refs?: SourceKey[]; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.step, strong ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
      <View style={styles.stepHead}>
        <Text variant={strong ? 'headline' : 'subheadline'} weight={strong ? '700' : '600'} style={styles.flex}>
          {label}
        </Text>
        <Text variant={strong ? 'headline' : 'subheadline'} weight={strong ? '700' : '600'} color={strong ? 'tint' : 'label'}>
          {op ? `${op} ${value}` : value}
        </Text>
      </View>
      {why ? <WhyLine text={why} refs={refs} /> : null}
    </View>
  );
}

/** BMR → TDEE → deficit / surplus → daily target, each step explained. */
export function EatSection({ plan, input }: SectionProps) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  const e = plan.result.explanation;
  const tdeeProvided = e.tdeeSource === 'provided';
  // The deficit really applied (TDEE − daily target), so the steps add up to the target exactly; the
  // pace's nominal deficit and the 10-kcal rounding are explained under it.
  const applied = Math.abs(e.effectiveDailyDeltaKcal);
  let delta: { label: string; op: string; why: string } | null = null;
  if (plan.losing || plan.gaining) {
    const parts = [
      t('eat.deltaWhy', {
        pct: f.num(e.pctPerWeek, 2),
        w: f.num(input.weightKg, 1),
        kg: f.num(Math.abs(e.plannedKgPerWeek), 2),
        kcal: f.num(Math.abs(e.plannedDailyDeltaKcal)),
      }),
    ];
    if (e.deltaCap) parts.push(t(`eat.caps.${e.deltaCap}`));
    if (e.floorApplied) parts.push(t('eat.floorReal', { kcal: f.num(applied) }));
    else if (Math.abs(e.rawKcal - e.tdeeKcal) !== applied) parts.push(t('eat.rounded', { kcal: f.num(applied) }));
    delta = { label: t(plan.losing ? 'eat.deficit' : 'eat.surplus'), op: t(plan.losing ? 'eat.ops.minus' : 'eat.ops.plus'), why: parts.join(' ') };
  }
  const minKcal = input.sex === 'female' ? 1200 : 1500;
  const targetWhy = plan.losing
    ? [t('eat.targetWhyLoss', { floor: f.num(e.floorKcal), min: f.num(minKcal) }), e.floorApplied ? t('eat.atFloor') : ''].filter(Boolean).join(' ')
    : t('eat.targetWhyOther');
  return (
    <Card>
      <View style={styles.gapXs}>
        <SectionTitle title={t('eat.title')} />
        <StepRow
          label={t('eat.bmr')}
          value={f.num(e.bmrKcal)}
          why={t(input.sex === 'female' ? 'eat.bmrWhyFemale' : 'eat.bmrWhyMale', {
            w: f.num(input.weightKg, 1),
            h: f.num(input.heightCm),
            age: input.ageYears,
          })}
          refs={['mifflin', 'frankenfield']}
        />
        <StepRow
          label={tdeeProvided ? t('eat.tdeeProvided') : t('eat.tdee', { factor: f.num(e.activityFactor, 3) })}
          value={f.num(e.tdeeKcal)}
          why={tdeeProvided ? t('eat.tdeeProvidedWhy') : t('eat.tdeeWhy')}
          refs={['fao', 'hall']}
        />
        {delta ? (
          <StepRow op={delta.op} label={delta.label} value={f.num(applied)} why={delta.why} refs={['hall', 'helms']} />
        ) : (
          <StepRow op={t('eat.ops.same')} label={t('eat.none')} value={f.num(0)} why={t('eat.noneWhy')} />
        )}
        <StepRow
          strong
          op={t('eat.ops.equals')}
          label={t('eat.target')}
          value={f.num(plan.kcal)}
          why={targetWhy}
          refs={plan.losing ? ['nhlbi'] : []}
        />
      </View>
    </Card>
  );
}

function MacroRow({ label, grams, kcal, share, color, why, refs, index }: {
  label: string;
  grams: number;
  kcal: number;
  share: number;
  color: string;
  why: string;
  refs: SourceKey[];
  index: number;
}) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  const f = useFormat();
  return (
    <View style={styles.gapXs}>
      <View style={styles.stepHead}>
        <Text variant="subheadline" weight="600" style={styles.flex}>
          {label}
        </Text>
        <Text variant="subheadline" weight="600">
          {t('macros.amount', { g: f.num(grams), kcal: f.num(kcal) })}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: colors.fill }]}>
        <GrowIn from="left" delay={staggerDelay(index)} style={[styles.bar, { width: `${Math.max(2, Math.round(share * 100))}%`, backgroundColor: color }]} />
      </View>
      <WhyLine text={why} refs={refs} />
    </View>
  );
}

/** Protein, fat, carbs with share bars; fiber and added sugar. */
export function MacrosSection({ plan, input }: SectionProps) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  const f = useFormat();
  const tg = plan.result.targets;
  const e = plan.result.explanation;
  const total = Math.max(1, tg.protein_g * 4 + tg.carb_g * 4 + tg.fat_g * 9);
  const refDiffers = Math.abs(e.referenceWeightKg - input.weightKg) >= 0.1;
  const proteinWhy = t(refDiffers ? 'macros.proteinWhyRef' : 'macros.proteinWhy', {
    gkg: f.num(e.proteinGPerKg, 1),
    ref: f.num(e.referenceWeightKg, 1),
    meal: f.num(plan.proteinPerMealG),
  });
  return (
    <Card>
      <View style={styles.gapMd}>
        <SectionTitle title={t('macros.title')} />
        <MacroRow
          index={0}
          label={t('macros.protein')}
          grams={tg.protein_g}
          kcal={tg.protein_g * 4}
          share={(tg.protein_g * 4) / total}
          color={colors.data.protein}
          why={proteinWhy}
          refs={['morton', 'jager', 'helms']}
        />
        <MacroRow
          index={1}
          label={t('macros.carb')}
          grams={tg.carb_g}
          kcal={tg.carb_g * 4}
          share={(tg.carb_g * 4) / total}
          color={colors.data.carb}
          why={t('macros.carbWhy')}
          refs={[]}
        />
        <MacroRow
          index={2}
          label={t('macros.fat')}
          grams={tg.fat_g}
          kcal={tg.fat_g * 9}
          share={(tg.fat_g * 9) / total}
          color={colors.data.fat}
          why={t('macros.fatWhy')}
          refs={['iom']}
        />
        <View style={styles.inline}>
          <View style={styles.inlineItem}>
            <Text variant="footnote">{t('macros.fiber', { g: f.num(tg.fiber_g) })}</Text>
            <SourceRefs refs={['iom']} />
          </View>
          <View style={styles.inlineItem}>
            <Text variant="footnote">{t('macros.sugar', { g: f.num(tg.sugar_g) })}</Text>
            <SourceRefs refs={['who']} />
          </View>
        </View>
      </View>
    </Card>
  );
}

/** What to expect for muscle at this pace (Garthe 2011 when losing). */
export function MuscleSection({ plan }: { plan: nutrition.PlanSummary }) {
  const { t } = useTranslation('plan');
  return (
    <Card>
      <View style={styles.gapSm}>
        <SectionTitle title={t('muscle.title')} />
        <View style={styles.rowCenter}>
          <SymbolIcon name="figure.strengthtraining.traditional" size={22} />
          <Text variant="subheadline" weight="600" style={styles.flex}>
            {t(`muscle.labels.${plan.muscle}`)}
          </Text>
        </View>
        <Text variant="subheadline" color="secondary">
          {t(`muscle.notes.${plan.muscle}`)}
        </Text>
        {plan.losing ? <WhyLine text={t('muscle.study')} refs={['garthe']} /> : null}
      </View>
    </Card>
  );
}

/** The few things that decide what the change is made of. */
export function MustsSection({ plan }: { plan: nutrition.PlanSummary }) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  const title = plan.losing ? t('musts.titleLoss') : plan.gaining ? t('musts.titleGain') : t('musts.titleMaintain');
  const rows = [
    { symbol: 'dumbbell.fill', title: t('musts.train', { count: plan.trainingSessionsPerWeek }), desc: t('musts.trainWhy'), refs: ['helms', 'morton'] },
    { symbol: 'fork.knife', title: t('musts.protein', { g: f.num(plan.result.targets.protein_g) }), desc: t('musts.proteinWhy'), refs: ['jager', 'morton'] },
    { symbol: 'moon.zzz.fill', title: t('musts.sleep'), desc: plan.losing ? t('musts.sleepWhyLoss') : t('musts.sleepWhyOther'), refs: [] },
    { symbol: 'figure.arms.open', title: t('musts.move'), desc: plan.losing ? t('musts.moveWhyLoss') : t('musts.moveWhyOther'), refs: [] },
  ] as const;
  return (
    <Card>
      <SectionTitle title={title} />
      {rows.map((r, i) => (
        <FadeIn key={r.symbol} delay={staggerDelay(i)}>
          <PlanRow symbol={r.symbol} title={r.title} desc={r.desc} refs={r.refs} border={i > 0} />
        </FadeIn>
      ))}
    </Card>
  );
}

/** HLT-08 proposal: extra food on bigger training days, against the user's planned training week. */
export function ActiveDaysSection({ plan, input, training }: SectionProps & { training: PlanTraining }) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  const f = useFormat();
  const r = activityDays({ weightKg: input.weightKg, bmrKcal: plan.result.explanation.bmrKcal, age: input.ageYears }, training);
  const vars = { kcal: f.num(plan.kcal), count: r.sessions, usual: f.num(r.usualKcal) };
  const intro = r.kind === 'gym' ? t('active.introGym', vars) : r.kind === 'other' ? t('active.introOther', vars) : t('active.introNone', vars);
  return (
    <Card>
      <View style={styles.gapSm}>
        <SectionTitle title={t('active.title')} badge={t('active.badge')} />
        <Text variant="subheadline" color="secondary">
          {intro}
        </Text>
        {r.days.map((d, i) => (
          <FadeIn key={d.key} delay={staggerDelay(i)}>
            <View style={[styles.dayRow, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
              <View style={styles.flex}>
                <Text variant="subheadline" weight="600">
                  {t(`active.days.${d.key}`)}
                </Text>
                <Text variant="footnote" color="secondary">
                  {t('active.burn', { kcal: f.num(d.burnKcal) })}
                </Text>
              </View>
              <Text variant="headline" color={d.bonusKcal > 0 ? 'tint' : 'secondary'}>
                {d.bonusKcal > 0 ? t('active.bonus', { kcal: f.num(d.bonusKcal) }) : t('active.noBonus')}
              </Text>
            </View>
          </FadeIn>
        ))}
        <WhyLine text={t('active.note')} refs={['devices']} />
      </View>
    </Card>
  );
}

/** Weigh-in / logging rhythm, and when the user should rethink the plan. */
export function TrackSection({ plan }: { plan: nutrition.PlanSummary }) {
  const { t } = useTranslation('plan');
  const rows = [
    { key: 'morning', symbol: 'scalemass.fill', title: t('track.morning'), desc: t('track.morningWhat'), refs: ['hacker'] },
    { key: 'daily', symbol: 'fork.knife', title: t('track.daily'), desc: t('track.dailyWhat'), refs: [] },
    { key: 'weekly', symbol: 'chart.line.uptrend.xyaxis', title: t('track.weekly'), desc: t('track.weeklyWhat'), refs: ['hall'] },
    {
      key: 'biweekly',
      symbol: 'clock.arrow.circlepath',
      title: t('track.biweekly'),
      desc: plan.goal === 'recomp' ? t('track.biweeklyWhatRecomp') : t('track.biweeklyWhat'),
      refs: [],
    },
  ] as const;
  const triggers: { key: string; text: string; refs: SourceKey[] }[] = [];
  if (plan.losing) triggers.push({ key: 'fastLoss', text: t('track.fastLoss'), refs: ['helms'] });
  triggers.push({ key: 'strength', text: t('track.strength'), refs: [] });
  triggers.push({ key: 'logging', text: t('track.logging'), refs: [] });
  if (plan.pace === 'hard') triggers.push({ key: 'hardBreak', text: t('track.hardBreak'), refs: ['byrne'] });
  return (
    <Card>
      <SectionTitle title={t('track.title')} />
      {rows.map((r, i) => (
        <PlanRow key={r.key} symbol={r.symbol} title={r.title} desc={r.desc} refs={r.refs} border={i > 0} />
      ))}
      <View style={[styles.gapXs, styles.topGap]}>
        <Text variant="subheadline" weight="600">
          {t('track.triggersTitle')}
        </Text>
        {triggers.map((x) => (
          <View key={x.key} style={styles.bullet}>
            <Text variant="footnote" color="secondary">
              {'•'}
            </Text>
            <View style={styles.flex}>
              <WhyLine text={x.text} refs={x.refs} />
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

function phaseWhen(t: TFunction<'plan'>, p: nutrition.PlanPhase): string {
  if (p.kind === 'maintain') return t('phases.weekly');
  if (p.toWeek == null) return t('phases.fromWeek', { from: p.fromWeek });
  return p.toWeek === p.fromWeek ? t('phases.week', { from: p.fromWeek }) : t('phases.weeks', { from: p.fromWeek, to: p.toWeek });
}

function phaseText(t: TFunction<'plan'>, f: Formatter, plan: nutrition.PlanSummary, p: nutrition.PlanPhase): { title: string; desc: string } {
  const kcal = f.num(p.kcal);
  const rate = signedKg(round2(p.kgPerWeek), f, 2);
  const pct = f.num(p.pctPerWeek, 2);
  switch (p.kind) {
    case 'maintain':
      return { title: t('phases.maintainTitle'), desc: t('phases.maintainDesc', { kcal }) };
    case 'diet_break':
      return { title: t('phases.breakTitle'), desc: t('phases.breakDesc', { kcal }) };
    case 'reverse':
      return { title: t('phases.reverseTitle'), desc: t('phases.reverseDesc', { kcal }) };
    case 'continue':
      return { title: t('phases.continueTitle'), desc: t('phases.continueDesc', { kcal }) };
    default: {
      const pace = p.pace ? paceLabel(t, p.pace) : '';
      const title = t(p.kind === 'deficit' ? 'phases.deficitTitle' : 'phases.surplusTitle', { pace, kcal: f.num(Math.abs(p.deltaKcal)) });
      const desc =
        p.toWeek == null && plan.goal !== 'maintain'
          ? t('phases.openDesc', { kcal, rate, pct })
          : t('phases.paceDesc', { kcal, rate, pct });
      return { title, desc };
    }
  }
}

/** Roadmap: deficit / surplus, diet break, continue, back to maintenance. */
export function PhasesSection({ plan }: { plan: nutrition.PlanSummary }) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  const f = useFormat();
  return (
    <Card>
      <SectionTitle title={t('phases.title')} />
      {plan.phases.map((p, i) => {
        const { title, desc } = phaseText(t, f, plan, p);
        const last = i === plan.phases.length - 1;
        return (
          <FadeIn key={`${p.kind}-${p.fromWeek}`} delay={staggerDelay(i)}>
            <View style={styles.phase} accessible accessibilityLabel={`${phaseWhen(t, p)}, ${title}, ${desc}`}>
              <View style={styles.rail}>
                <View style={[styles.dot, { backgroundColor: i === 0 ? colors.tint : colors.tertiaryLabel }]} />
                {!last ? <View style={[styles.line, { backgroundColor: colors.separator }]} /> : null}
              </View>
              <View style={[styles.flex, styles.phaseText]}>
                <Text variant="caption" color="secondary">
                  {phaseWhen(t, p)}
                </Text>
                <Text variant="subheadline" weight="600">
                  {title}
                </Text>
                <Text variant="footnote" color="secondary">
                  {desc}
                </Text>
              </View>
            </View>
          </FadeIn>
        );
      })}
    </Card>
  );
}

/** Safety limits with the plan's value next to each. */
export function SafetySection({ plan }: { plan: nutrition.PlanSummary }) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  const hasBreak = plan.phases.some((p) => p.kind === 'diet_break');
  return (
    <Card>
      <SectionTitle title={t('safety.title')} />
      {plan.safety.map((c, i) => {
        let title: string;
        let value: string;
        let note: string | undefined;
        let ok = c.ok;
        switch (c.id) {
          case 'rate':
          case 'gain_rate':
            title = t(`safety.${c.id}`);
            value = t('safety.pct', { v: f.num(c.value, 2) });
            break;
          case 'deficit_kcal':
            title = t('safety.deficit_kcal');
            value = f.num(c.value);
            break;
          case 'deficit_share':
          case 'surplus_share':
            title = t(`safety.${c.id}`);
            value = t('safety.pct', { v: f.num(c.value) });
            if (c.id === 'deficit_share') note = t('safety.deficit_shareNote');
            break;
          case 'floor':
            title = t('safety.floor', { kcal: f.num(c.limit) });
            value = f.num(c.value);
            if (!c.ok) note = t('safety.floorNote');
            // Sitting on the floor is the guard working, not a breach.
            ok = true;
            break;
          case 'target_bmi':
            title = t('safety.target_bmi');
            value = t('safety.plain', { v: f.num(c.value, 1) });
            break;
          case 'hard_weeks':
            title = t('safety.hard_weeks');
            value = t('safety.weeks', { count: hasBreak ? Math.min(c.value, c.limit) : c.value });
            if (hasBreak) {
              note = t('safety.hard_weeksNote');
              ok = true;
            }
            break;
          default:
            title = t('safety.maintain');
            value = f.num(c.value);
        }
        return (
          <SafetyRow
            key={c.id}
            ok={ok}
            title={title}
            value={value}
            note={note}
            border={i > 0}
            okLabel={t('safety.ok')}
            warnLabel={t('safety.warn')}
          />
        );
      })}
    </Card>
  );
}

/** The 14 sources: number, citation, what it backs; each opens in the in-app browser. */
export function SourcesSection() {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  return (
    <Card>
      <SectionTitle title={t('sources.title')} />
      {SOURCES.map((s, i) => (
        <Pressable
          key={s.key}
          accessibilityRole="link"
          accessibilityLabel={t('sources.open', { n: i + 1, title: s.title })}
          onPress={() => openSource(s.key)}
          style={({ pressed }) => [
            styles.source,
            i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null,
            { opacity: pressed ? 0.6 : 1 },
          ]}>
          <Text variant="footnote" weight="600" color={colors.tintText} style={styles.srcNum}>
            {t('sources.ref', { n: i + 1 })}
          </Text>
          <View style={styles.flex}>
            <Text variant="footnote" color={colors.tintText}>
              {s.title}
            </Text>
            <Text variant="caption" color="secondary">
              {t(`sources.uses.${s.key}`)}
            </Text>
          </View>
          <SymbolIcon name="chevron.right" size={11} color={colors.tintText} weight="semibold" />
        </Pressable>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  selfStart: { alignSelf: 'flex-start' },
  gapXs: { gap: spacing.xs },
  gapSm: { gap: spacing.sm },
  gapMd: { gap: spacing.md },
  topGap: { marginTop: spacing.md },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.pill },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.xs, borderRadius: radii.pill },
  stats: { flexDirection: 'row', gap: spacing.md },
  step: { gap: spacing.xxs, paddingVertical: spacing.sm },
  stepHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  bar: { height: 8, borderRadius: radii.pill },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  inlineItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  bullet: { flexDirection: 'row', gap: spacing.sm },
  phase: { flexDirection: 'row', gap: spacing.md },
  rail: { width: 12, alignItems: 'center', paddingTop: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  line: { width: 2, flex: 1, marginTop: 2 },
  phaseText: { gap: 2, paddingBottom: spacing.md },
  source: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingVertical: spacing.sm },
  srcNum: { minWidth: 30 },
});
