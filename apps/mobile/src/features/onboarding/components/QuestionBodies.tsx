import { coach, nutrition, time } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { pickText, type ResolvedQuestion } from '@/features/appConfig/survey';
import { useFormat } from '@/features/coach/lib/format';
import { useLanguage } from '@/i18n';
import { Button, Card, Chip, FadeIn, MIN_TOUCH, RollingNumber, Stepper, Text, haptics, spacing, staggerDelay, useTheme } from '@/ui';

import {
  DEADLINE_BAR_MAX_PCT,
  DEADLINE_CHOICES,
  DEADLINE_WEEKS,
  EXPERIENCES,
  FREE_DAYS_MAX,
  HEALTHY_BMI,
  HEIGHT_RANGE,
  NO_TRAINING,
  RECOMMENDED,
  WEIGHT_RANGE,
  birthYearRange,
  bodyIssues,
  checkTargetWeight,
  choiceOf,
  choicesOf,
  deadlineChoiceOf,
  deadlineForChoice,
  deadlineIssue,
  deadlineNeed,
  effectiveTargetDate,
  effectiveTargetKg,
  goalOf,
  hardAvailable,
  isPace,
  isStrictness,
  surveyPlan,
  visibleFor,
  yearOf,
  type DeadlineChoice,
} from '../draft';
import { formatLocalDate, signedKg } from '../format';
import type { SurveyStore } from '../store';
import { OptionCard } from './OptionCard';
import { PaceOption, StatusNote, ZoneBar, toneOfStatus, type Badge, type Zone } from './PaceParts';
import { ACTIVITY_BARS, optionSymbol } from './symbols';
import { ValueStepper } from './ValueStepper';

type BodyProps = { q: ResolvedQuestion; s: SurveyStore; today: string };

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Plain single choice (goal, obstacle, activity, custom questions…). */
export function SingleBody({ q, s }: BodyProps) {
  const { t } = useTranslation('onboarding');
  const [lang] = useLanguage();
  const value = choiceOf(s, q.key);
  return (
    <View accessibilityRole="radiogroup" style={styles.list}>
      {q.options.map((o) => (
        <OptionCard
          key={o.key}
          label={pickText(o.label, lang)}
          hint={pickText(o.hint, lang)}
          selected={value === o.key}
          symbol={optionSymbol(q.key, o.key)}
          bars={q.key === 'activity' ? ACTIVITY_BARS[o.key] : undefined}
          badge={RECOMMENDED[q.key] === o.key ? t('survey.recommended') : undefined}
          onPress={() => s.setChoice(q.key, o.key)}
        />
      ))}
    </View>
  );
}

/** Q2 goal (NUT-18): the four goals, and the weight-training experience when "Giảm mỡ, tăng cơ" is picked. */
export function GoalBody({ q, s }: BodyProps) {
  const { t } = useTranslation('onboarding');
  const [lang] = useLanguage();
  const value = choiceOf(s, q.key);
  return (
    <>
      <View accessibilityRole="radiogroup" style={styles.list}>
        {q.options.map((o) => (
          <OptionCard
            key={o.key}
            label={pickText(o.label, lang)}
            hint={pickText(o.hint, lang)}
            selected={value === o.key}
            symbol={optionSymbol(q.key, o.key)}
            badge={o.key === 'recomp' ? t('goal.new') : undefined}
            onPress={() => s.setChoice(q.key, o.key)}
          />
        ))}
      </View>
      {value === 'recomp' ? (
        <FadeIn>
          <Card style={styles.cardGap}>
            <View style={styles.tight}>
              <Text variant="footnote" color="secondary">
                {t('goal.expKicker')}
              </Text>
              <Text variant="headline" accessibilityRole="header">
                {t('goal.expTitle')}
              </Text>
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel={t('goal.expTitle')} style={styles.chips}>
              {EXPERIENCES.map((e) => (
                <Chip key={e} label={t(`goal.exp.${e}`)} selected={s.experience === e} onPress={() => s.update({ experience: e })} />
              ))}
            </View>
            {s.experience ? (
              <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite">
                {t(s.experience === 'advanced' ? 'goal.expNoteTrained' : 'goal.expNoteFresh')}
              </Text>
            ) : null}
          </Card>
        </FadeIn>
      ) : null}
    </>
  );
}

/** Multi choice in pick order, at most `maxPick` (focus: 3, the first is the top priority). */
export function MultiBody({ q, s }: BodyProps) {
  const { t } = useTranslation('onboarding');
  const [lang] = useLanguage();
  const picks = choicesOf(s, q.key);
  const max = q.maxPick ?? q.options.length;
  const full = picks.length >= max;
  const toggle = (key: string) => {
    if (picks.includes(key)) s.setChoice(q.key, picks.filter((k) => k !== key));
    else if (!full) s.setChoice(q.key, [...picks, key]);
  };
  const status = picks.length === 0 ? t('survey.multi.none') : full ? t('survey.multi.full', { max }) : t('survey.multi.count', { count: picks.length, max });
  return (
    <View style={styles.list}>
      {q.options.map((o) => {
        const order = picks.indexOf(o.key) + 1;
        const label = pickText(o.label, lang);
        const hint = pickText(o.hint, lang);
        return (
          <OptionCard
            key={o.key}
            multiple
            label={label}
            hint={hint}
            selected={order > 0}
            order={order > 0 && max > 1 ? order : undefined}
            disabled={full && order === 0}
            symbol={optionSymbol(q.key, o.key)}
            accessibilityLabel={[label, order > 0 && max > 1 ? t('survey.multi.order', { n: order }) : null, hint].filter(Boolean).join(', ')}
            onPress={() => toggle(o.key)}
          />
        );
      })}
      <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite" style={styles.caption}>
        {status}
      </Text>
    </View>
  );
}

/** Q4: biological sex + birth year (BMR). */
export function AboutBody({ q, s, today }: BodyProps) {
  const { t } = useTranslation('onboarding');
  const [lang] = useLanguage();
  const range = birthYearRange(today);
  const year = s.birthYear ?? range.max;
  const ageIssue = bodyIssues(s, today).includes('age_out_of_range');
  return (
    <>
      <Text variant="footnote" color="secondary" style={styles.caption}>
        {t('about.privacy')}
      </Text>
      <View style={styles.list}>
        <Text variant="subheadline" weight="600" style={styles.caption}>
          {t('about.sexLabel')}
        </Text>
        <View accessibilityRole="radiogroup" style={styles.row}>
          {q.options.map((o) => (
            <View key={o.key} style={styles.flex}>
              <OptionCard label={pickText(o.label, lang)} selected={s.sex === o.key} onPress={() => s.update({ sex: o.key === 'female' ? 'female' : 'male' })} />
            </View>
          ))}
        </View>
      </View>
      <Card style={styles.cardGap}>
        <Text variant="subheadline" weight="600">
          {t('about.birthYear')}
        </Text>
        <ValueStepper
          label={t('about.birthYear')}
          value={year}
          min={range.min}
          max={range.max}
          step={1}
          invalid={ageIssue}
          onChange={(birthYear) => s.update({ birthYear })}
        />
        <Text variant="footnote" color={ageIssue ? 'warning' : 'secondary'} align="center">
          {ageIssue ? t('about.ageIssue') : t('about.age', { age: yearOf(today) - year })}
        </Text>
      </Card>
      <Text variant="footnote" color="secondary" style={styles.caption}>
        {t('about.sexNote')}
      </Text>
    </>
  );
}

/** Q5: height (100–250 cm) and weight (25–350 kg). */
export function SizeBody({ s, today }: BodyProps) {
  const { t } = useTranslation('onboarding');
  const issues = bodyIssues(s, today).filter((i) => i !== 'age_out_of_range');
  return (
    <>
      <Card style={styles.cardGap}>
        <Text variant="subheadline" weight="600">
          {t('size.height')}
        </Text>
        <ValueStepper
          label={t('size.height')}
          unit={t('units.cm')}
          value={s.heightCm ?? 170}
          min={HEIGHT_RANGE.min}
          max={HEIGHT_RANGE.max}
          step={1}
          invalid={issues.includes('height_out_of_range')}
          onChange={(heightCm) => s.update({ heightCm })}
        />
      </Card>
      <Card style={styles.cardGap}>
        <Text variant="subheadline" weight="600">
          {t('size.weight')}
        </Text>
        <ValueStepper
          label={t('size.weight')}
          unit={t('units.kg')}
          value={s.weightKg ?? 65}
          min={WEIGHT_RANGE.min}
          max={WEIGHT_RANGE.max}
          step={0.5}
          decimals={1}
          invalid={issues.includes('weight_out_of_range')}
          onChange={(weightKg) => s.update({ weightKg })}
        />
      </Card>
      {issues.map((issue) => (
        <Text key={issue} variant="footnote" color="warning" accessibilityRole="alert" style={styles.caption}>
          {t(`size.issues.${issue}`)}
        </Text>
      ))}
      <Text variant="footnote" color="secondary" style={styles.caption}>
        {t('size.editLater')}
      </Text>
    </>
  );
}

/** Q6: target weight with the BMI check (never below 18.5) and "skip". */
export function TargetBody({ s, today, onSkip }: BodyProps & { onSkip: () => void }) {
  const { t } = useTranslation('onboarding');
  const { colors } = useTheme();
  const f = useFormat();
  const goal = goalOf(s);
  if (!goal || goal === 'maintain' || s.weightKg == null || s.heightCm == null) return null;
  const target = s.targetWeightKg ?? s.weightKg;
  const check = checkTargetWeight({ goal, weightKg: s.weightKg, heightCm: s.heightCm, targetKg: target });
  const cannotLose = nutrition.isLossGoal(goal) && s.weightKg - 0.5 < check.minHealthyKg;
  const note = !check.issue
    ? check.bmiTarget <= HEALTHY_BMI.max
      ? t('target.okHealthy')
      : nutrition.isLossGoal(goal)
        ? t('target.okAboveLose')
        : t('target.okAboveGain')
    : t(`target.issues.${check.issue}`, {
        min: f.num(check.minHealthyKg, 1),
        max: f.num(check.maxKg, 1),
        weight: f.num(s.weightKg, 1),
      });
  // BMI scale 15 → 35 (OnbTarget): healthy band, now and target markers.
  const pct = (bmi: number) => Math.min(100, Math.max(0, ((bmi - 15) / 20) * 100));
  const pos = (bmi: number) => `${pct(bmi)}%` as const;
  return (
    <>
      <Text variant="subheadline" color="secondary" style={styles.caption}>
        {t('target.context', { weight: f.num(s.weightKg, 1), height: f.num(s.heightCm) })}
      </Text>
      <Card style={styles.cardGap}>
        <Text variant="subheadline" weight="600">
          {t('target.label')}
        </Text>
        <ValueStepper
          label={t('target.label')}
          unit={t('units.kg')}
          value={target}
          min={check.minKg}
          max={check.maxKg}
          step={0.5}
          decimals={1}
          invalid={!check.ok}
          onChange={(targetWeightKg) => s.update({ targetWeightKg, targetSkipped: false })}
        />
        <Text variant="subheadline" weight="600" color={check.ok ? 'tint' : 'warning'} align="center">
          {t('target.diffLine', { diff: signedKg(check.diffKg, f), pct: f.num(check.diffPct, 1) })}
        </Text>
        <View
          accessible
          accessibilityLabel={t('target.bmiScale', { now: f.num(check.bmiNow, 1), target: f.num(check.bmiTarget, 1) })}
          style={styles.scale}>
          <View style={[styles.scaleTrack, { backgroundColor: colors.fill }]}>
            <View
              style={[
                styles.scaleBand,
                { backgroundColor: colors.tintSoft, left: pos(HEALTHY_BMI.min), right: `${100 - pct(HEALTHY_BMI.max)}%` },
              ]}
            />
            <View style={[styles.marker, { backgroundColor: colors.secondaryLabel, left: pos(check.bmiNow) }]} />
            <View style={[styles.marker, { backgroundColor: check.ok ? colors.tint : colors.warning, left: pos(check.bmiTarget) }]} />
          </View>
          <View style={styles.scaleLabels}>
            <Text variant="caption" color="secondary" style={[styles.scaleLabel, { left: pos(HEALTHY_BMI.min) }]}>
              {f.num(HEALTHY_BMI.min, 1)}
            </Text>
            <Text variant="caption" color="secondary" style={[styles.scaleLabel, { left: pos(HEALTHY_BMI.max) }]}>
              {f.num(HEALTHY_BMI.max, 1)}
            </Text>
          </View>
        </View>
        <Text variant="footnote" color={check.ok ? 'secondary' : 'warning'} accessibilityLiveRegion="polite">
          {t('target.bmiLine', { now: f.num(check.bmiNow, 1), target: f.num(check.bmiTarget, 1), note })}
        </Text>
      </Card>
      {cannotLose ? (
        <Text variant="footnote" color="warning" style={styles.caption}>
          {t('target.cannotLose')}
        </Text>
      ) : null}
      {check.ok ? <DeadlineCard s={s} today={today} goal={goal} /> : null}
      <Pressable accessibilityRole="button" onPress={onSkip} style={styles.linkButton} hitSlop={4}>
        <Text variant="subheadline" weight="600" color="tint" align="center">
          {t('target.skip')}
        </Text>
      </Pressable>
    </>
  );
}

/** Q8: what you train (multi, "none" excludes the rest) and on which weekdays. */
export function TrainingBody({ q, s }: BodyProps) {
  const { t } = useTranslation('onboarding');
  const { colors } = useTheme();
  const [lang] = useLanguage();
  const kinds = choicesOf(s, q.key);
  const none = kinds.includes(NO_TRAINING);
  const days = s.trainingDays;
  const pickKind = (key: string) => {
    if (key === NO_TRAINING) {
      s.setChoice(q.key, none ? null : [NO_TRAINING]);
      s.update({ trainingDays: [] });
      return;
    }
    const base = kinds.filter((k) => k !== NO_TRAINING);
    if (base.includes(key)) s.setChoice(q.key, base.filter((k) => k !== key));
    else if (!q.maxPick || base.length < q.maxPick) s.setChoice(q.key, [...base, key]);
  };
  const toggleDay = (day: number) => {
    if (none) return;
    haptics.selection();
    s.update({ trainingDays: days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b) });
  };
  const hint = none
    ? t('training.hints.none')
    : kinds.length === 0
      ? t('training.hints.noKind')
      : days.length === 0
        ? t('training.hints.noDay')
        : kinds.includes('sports')
          ? t('training.hints.sports')
          : days.length >= 6
            ? t('training.hints.many', { count: days.length })
            : t('training.hints.default', { count: days.length });
  return (
    <>
      <View style={styles.list}>
        <Text variant="subheadline" weight="600" style={styles.caption}>
          {t('training.kindsLabel')}
        </Text>
        {q.options.map((o) => (
          <OptionCard
            key={o.key}
            multiple
            label={pickText(o.label, lang)}
            hint={pickText(o.hint, lang)}
            selected={kinds.includes(o.key)}
            onPress={() => pickKind(o.key)}
          />
        ))}
      </View>
      <View style={styles.list}>
        <View style={styles.rowBetween}>
          <Text variant="subheadline" weight="600" style={styles.caption}>
            {t('training.daysLabel')}
          </Text>
          <Text variant="subheadline" color="secondary" style={styles.caption}>
            {none ? t('training.none') : t('training.daysCount', { count: days.length })}
          </Text>
        </View>
        <View style={[styles.days, { opacity: none ? 0.4 : 1 }]}>
          {WEEKDAYS.map((day) => {
            const on = days.includes(day);
            return (
              <Pressable
                key={day}
                accessibilityRole="checkbox"
                accessibilityLabel={t(`training.dayLong.${day}`)}
                accessibilityState={{ checked: on, disabled: none }}
                disabled={none}
                onPress={() => toggleDay(day)}
                style={({ pressed }) => [
                  styles.day,
                  { backgroundColor: on ? colors.tint : colors.surface, opacity: pressed ? 0.75 : 1 },
                ]}>
                <Text variant="subheadline" weight="600" color={on ? 'onTint' : 'label'}>
                  {t(`training.dayShort.${day}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite" style={styles.caption}>
          {hint}
        </Text>
      </View>
    </>
  );
}

const LOSS_ZONES: readonly { key: nutrition.DeadlineStatus; upTo: number }[] = [
  { key: 'easy', upTo: nutrition.DEADLINE_ZONES_PCT.loss.easy },
  { key: 'ok', upTo: nutrition.DEADLINE_ZONES_PCT.loss.ok },
  { key: 'hard', upTo: nutrition.DEADLINE_ZONES_PCT.loss.hard },
  { key: 'over', upTo: DEADLINE_BAR_MAX_PCT },
];
const GAIN_ZONES: readonly { key: nutrition.DeadlineStatus; upTo: number }[] = [
  { key: 'easy', upTo: nutrition.DEADLINE_ZONES_PCT.gain.easy },
  { key: 'ok', upTo: nutrition.DEADLINE_ZONES_PCT.gain.ok },
  { key: 'over', upTo: nutrition.DEADLINE_ZONES_PCT.gain.ok * 1.5 },
];

/**
 * Q6 deadline (NUT-17 FR-3): "Muốn đạt trước khi nào?" chips (none, 1/2/3/6 months, own date as a
 * week stepper), the rate it needs (kg and % per week) on the 4-zone bar and what that means.
 * Dates here use the pace's nominal rate: activity is asked later, the pace question adds kcal.
 */
function DeadlineCard({ s, today, goal }: { s: SurveyStore; today: string; goal: nutrition.GoalType }) {
  const { t } = useTranslation('onboarding');
  const f = useFormat();
  const weightKg = s.weightKg;
  const targetKg = s.targetWeightKg;
  if (weightKg == null || targetKg == null) return null;
  const choice = deadlineChoiceOf(s, today);
  const issue = deadlineIssue(s.targetDate, today);
  const need = deadlineNeed(s, today);
  const loss = nutrition.isLossGoal(goal);
  const hardOk = hardAvailable(s);
  const date = (d: string | null) => (d ? formatLocalDate(d, f.locale) : '');
  const etaAt = (pace: nutrition.ResolvedPace) => {
    const r = nutrition.projectGoalDate({
      fromDate: today,
      currentWeightKg: weightKg,
      targetWeightKg: targetKg,
      plannedKgPerWeek: nutrition.plannedKgPerWeek(goal, pace, weightKg),
    });
    return r.status === 'on_track' ? r.date : null;
  };
  const pick = (c: DeadlineChoice) => s.update({ targetDate: deadlineForChoice(c, today) });
  const weeks = s.targetDate ? Math.round(time.diffDays(today, s.targetDate) / 7) : DEADLINE_WEEKS.initial;
  const pctOf = (pace: 'medium' | 'fast') => f.num(nutrition.pacePctPerWeek(goal, pace), 2);

  let status: { tone: ReturnType<typeof toneOfStatus>; title: string; text: string } | null = null;
  if (choice === 'none') {
    const eta = etaAt('medium');
    if (eta) status = { tone: 'tint', title: t('target.deadline.status.none.title'), text: t('target.deadline.status.none.text', { date: date(eta) }) };
  } else if (need) {
    const late = (pace: nutrition.ResolvedPace) => {
      const eta = etaAt(pace);
      return { date: date(eta), count: eta && s.targetDate ? Math.max(1, time.diffDays(s.targetDate, eta)) : 1 };
    };
    const tone = toneOfStatus(need.status);
    if (!loss) {
      if (need.status === 'easy') {
        status = { tone, title: t('target.deadline.gain.easy.title'), text: t('target.deadline.gain.easy.text', { pct: pctOf('medium'), date: date(etaAt('medium')) }) };
      } else if (need.status === 'ok') {
        status = { tone, title: t('target.deadline.gain.ok.title'), text: t('target.deadline.gain.ok.text', { pct: pctOf('fast') }) };
      } else {
        status = { tone, title: t('target.deadline.gain.over.title'), text: t('target.deadline.gain.over.text', late('fast')) };
      }
    } else if (need.status === 'easy') {
      const text = t('target.deadline.status.easy.text', { pct: pctOf('medium'), date: date(etaAt('medium')) });
      status = { tone, title: t('target.deadline.status.easy.title'), text: goal === 'recomp' ? `${text} ${t('target.deadline.recompFit')}` : text };
    } else if (need.status === 'ok') {
      status = { tone, title: t('target.deadline.status.ok.title'), text: t('target.deadline.status.ok.text', { pct: pctOf('fast') }) };
    } else if (need.status === 'hard') {
      status = hardOk
        ? { tone, title: t('target.deadline.status.hard.title'), text: t('target.deadline.status.hard.text') }
        : { tone, title: t('target.deadline.status.hardLocked.title'), text: t('target.deadline.status.hardLocked.text', { date: date(etaAt('fast')) }) };
    } else {
      const pace = hardOk ? 'hard' : 'fast';
      status = {
        tone,
        title: t('target.deadline.status.over.title'),
        text: t('target.deadline.status.over.text', { pace: t(`pace.paces.${pace}`), ...late(pace) }),
      };
    }
  }

  const zones: Zone[] = (loss ? LOSS_ZONES : GAIN_ZONES).map((z) => ({ ...z, label: t(`target.deadline.zones.${z.key}`) }));
  const barMax = zones[zones.length - 1]!.upTo;
  const kgText = need ? signedKg((loss ? -1 : 1) * need.kgPerWeek, f, 2) : '';
  const pctText = need ? f.num(need.pctPerWeek, 2) : '';

  return (
    <Card style={styles.cardGap}>
      <Text variant="headline" accessibilityRole="header">
        {t('target.deadline.title')}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('target.deadline.title')} style={styles.chips}>
        {DEADLINE_CHOICES.map((c) => (
          <Chip
            key={c}
            label={c === 'custom' && choice === 'custom' && s.targetDate ? date(s.targetDate) : t(`target.deadline.chips.${c}`)}
            selected={choice === c}
            onPress={() => (choice === c && c === 'custom' ? undefined : pick(c))}
          />
        ))}
      </View>
      {choice === 'custom' ? (
        <View style={styles.tight}>
          <ValueStepper
            label={t('target.deadline.weeks')}
            unit={t('target.deadline.weeksUnit')}
            value={weeks}
            min={DEADLINE_WEEKS.min}
            max={DEADLINE_WEEKS.max}
            step={1}
            invalid={issue != null}
            onChange={(w) => s.update({ targetDate: time.addDays(today, Math.round(w) * 7) })}
          />
          {s.targetDate ? (
            <Text variant="footnote" color="secondary" align="center">
              {t('target.deadline.date', { date: date(s.targetDate) })}
            </Text>
          ) : null}
        </View>
      ) : null}
      {issue ? (
        <Text variant="footnote" color="warning" accessibilityRole="alert">
          {t(`target.deadline.issues.${issue}`)}
        </Text>
      ) : null}
      {need ? (
        <>
          <View style={styles.needRow}>
            <Text variant="subheadline" color="secondary" style={styles.flex}>
              {t('target.deadline.need')}
            </Text>
            <View style={styles.needValue}>
              <RollingNumber value={t('target.deadline.needKg', { kg: kgText })} variant="metric" color={status?.tone === 'tint' ? 'tint' : status?.tone ?? 'label'} />
              <Text variant="footnote" color="secondary">
                {t('target.deadline.needPct', { pct: pctText })}
              </Text>
            </View>
          </View>
          <ZoneBar
            zones={zones}
            max={barMax}
            value={need.pctPerWeek}
            accessibilityLabel={t('target.deadline.needA11y', { kg: kgText, pct: pctText, zone: t(`target.deadline.zones.${need.status}`) })}
          />
        </>
      ) : null}
      {status ? <StatusNote tone={status.tone} title={status.title} text={status.text} /> : null}
    </Card>
  );
}

const PACE_SIGN = (goal: nutrition.GoalType) => (goal === 'gain_muscle' ? 1 : -1);

/**
 * Q9 pace (NUT-17 FR-4…FR-6): every pace with its real kg/week (% of body weight), kcal/day and
 * goal date, "Kịp hạn" / "Trễ N ngày" against the deadline, a banner when the deadline needs more
 * than the safe limit, "Cấp tốc" locked under BMI 23 (and hidden when gaining), the chosen pace in
 * detail and what "Cấp tốc" asks for. Every number comes from core `planSummary`.
 */
export function PaceBody({ q, s, today, all, onOpenPlan }: BodyProps & { all: readonly ResolvedQuestion[]; onOpenPlan: () => void }) {
  const { t } = useTranslation(['onboarding', 'plan']);
  const { colors } = useTheme();
  const [lang] = useLanguage();
  const f = useFormat();
  const goal = goalOf(s);
  const selected = choiceOf(s, q.key);
  const visible = visibleFor(all, s);
  const target = effectiveTargetKg(visible, s, today);
  const deadline = effectiveTargetDate(visible, s, today);
  const loss = goal != null && nutrition.isLossGoal(goal);
  const hardOk = hardAvailable(s);
  const options = q.options.filter((o) => o.key !== 'hard' || loss);
  const plans = new Map(options.filter((o) => isPace(o.key)).map((o) => [o.key, surveyPlan(all, s, today, o.key as nutrition.Pace)]));
  const date = (d: string | null | undefined) => (d ? formatLocalDate(d, f.locale) : '');
  const paceLabel = (key: string) => {
    const o = q.options.find((x) => x.key === key);
    return o ? pickText(o.label, lang) : t(`onboarding:pace.paces.${key as nutrition.Pace}`);
  };
  const rate = (p: nutrition.PlanSummary) =>
    t('onboarding:pace.rate', {
      kg: signedKg((goal ? PACE_SIGN(goal) : -1) * p.effectiveKgPerWeek, f, 2),
      pct: f.num(p.effectivePctPerWeek, 2),
    });

  // Deadline banner (FR-5): the same deadline for every pace, so any plan carries it.
  const anyPlan = plans.get('medium') ?? plans.get('slow') ?? null;
  const dl = anyPlan?.deadline ?? null;
  let banner: { tone: ReturnType<typeof toneOfStatus>; text: string } | null = null;
  if (dl && goal) {
    const vars = { date: date(dl.date), kg: signedKg(PACE_SIGN(goal) * dl.kgPerWeek, f, 2), pct: f.num(dl.pctPerWeek, 2) };
    const tone = toneOfStatus(dl.status);
    if (!loss && dl.status === 'over') banner = { tone, text: t('onboarding:pace.banner.overGain', { ...vars, eta: date(plans.get('fast')?.eta) }) };
    else if (dl.status === 'over') {
      const closest = hardOk ? 'hard' : 'fast';
      banner = { tone, text: t('onboarding:pace.banner.over', { ...vars, pace: paceLabel(closest), eta: date(plans.get(closest)?.eta) }) };
    } else if (dl.status === 'hard') banner = { tone, text: t(hardOk ? 'onboarding:pace.banner.hard' : 'onboarding:pace.banner.hardLocked', vars) };
    else banner = { tone, text: t('onboarding:pace.banner.fine', vars) };
  }

  const sel = isPace(selected) && (selected !== 'hard' || hardOk) ? (plans.get(selected) ?? null) : null;
  const e = sel?.result.explanation;

  return (
    <>
      {goal && goal !== 'maintain' && s.weightKg != null && target != null ? (
        <Text variant="subheadline" color="secondary" style={styles.caption}>
          {deadline
            ? t('onboarding:pace.contextDeadline', { from: f.num(s.weightKg, 1), to: f.num(target, 1), date: date(deadline), goal: t(`plan:goals.${goal}`) })
            : t('onboarding:pace.contextNoDeadline', { from: f.num(s.weightKg, 1), to: f.num(target, 1), goal: t(`plan:goals.${goal}`) })}
        </Text>
      ) : null}
      {banner ? <StatusNote tone={banner.tone} text={banner.text} /> : null}
      <View accessibilityRole="radiogroup" style={styles.list}>
        {options.map((o, i) => {
          const plan = plans.get(o.key) ?? null;
          const label = pickText(o.label, lang);
          const hint = pickText(o.hint, lang);
          const locked = o.key === 'hard' && !hardOk;
          const badges: Badge[] = [];
          if (o.key === 'medium') badges.push({ text: t('onboarding:survey.recommended'), tone: 'tint' });
          if (plan && o.key !== 'auto' && plan.deadline) {
            if (plan.deadline.meets) badges.push({ text: t('onboarding:pace.badges.onTime'), tone: 'tint' });
            else if (plan.deadline.lateDays != null && plan.deadline.lateDays > 0 && plan.deadline.lateDays <= 7) {
              badges.push({ text: t('onboarding:pace.badges.late', { count: plan.deadline.lateDays }), tone: 'warning' });
            }
          }
          if (o.key === 'hard') badges.push({ text: t('onboarding:pace.badges.max12'), tone: 'warning' });
          let desc = hint;
          if (locked) desc = t('onboarding:pace.locked');
          else if (plan && o.key === 'auto') {
            const reason = plan.paceReasons[0];
            if (plan.pace && reason) {
              const why =
                goal === 'recomp' && reason.startsWith('experience_')
                  ? t(`onboarding:pace.recompReasons.${reason as 'experience_beginner'}`)
                  : t(`onboarding:pace.reasons.${reason}`);
              desc = t('onboarding:pace.autoNow', { pace: paceLabel(plan.pace), reason: why });
            }
          } else if (plan?.eta) {
            const eta = t('onboarding:pace.eta', { date: date(plan.eta) });
            desc = goal === 'recomp' && o.key !== 'auto' ? t('onboarding:pace.descMuscle', { muscle: t(`onboarding:pace.muscleShort.${o.key as nutrition.ResolvedPace}`), eta }) : eta;
          }
          return (
            <FadeIn key={o.key} delay={staggerDelay(i)}>
              <PaceOption
                label={label}
                kcal={plan && !locked ? t('onboarding:pace.kcalDay', { kcal: f.num(plan.kcal) }) : undefined}
                rate={plan && !locked && o.key !== 'auto' ? rate(plan) : undefined}
                desc={desc}
                badges={badges}
                selected={selected === o.key && !locked}
                disabled={locked}
                onPress={() => s.setChoice(q.key, o.key)}
              />
            </FadeIn>
          );
        })}
      </View>
      {sel && e ? (
        <Card level="nested" style={styles.cardGap}>
          <View style={styles.tight}>
            <Text variant="headline">{paceLabel(sel.pace ?? selected!)}</Text>
            <View style={styles.kcalRow}>
              <RollingNumber value={f.num(sel.kcal)} variant="metric" color="tint" />
              <Text variant="subheadline" color="secondary">
                {t('onboarding:pace.kcalUnit')}
              </Text>
            </View>
            {sel.eta ? (
              <Text variant="subheadline" weight="600">
                {t('onboarding:pace.eta', { date: date(sel.eta) })}
              </Text>
            ) : null}
          </View>
          <Text variant="footnote" color="secondary">
            {[
              t(loss ? 'onboarding:pace.deficitShare' : 'onboarding:pace.surplusShare', {
                kcal: f.num(sel.deltaKcal),
                tdee: f.num(sel.tdeeKcal),
                pct: sel.deltaSharePct,
              }),
              e.floorApplied ? t('onboarding:pace.floorSlower', { kcal: f.num(e.floorKcal) }) : null,
              e.deltaCap ? t(`onboarding:pace.caps.${e.deltaCap}`) : null,
              t(`plan:muscle.notes.${sel.muscle}`),
            ]
              .filter(Boolean)
              .join(' ')}
          </Text>
        </Card>
      ) : null}
      {sel?.pace === 'hard' && e ? (
        <Card style={styles.cardGap}>
          <Text variant="headline" accessibilityRole="header">
            {t('onboarding:pace.hardTitle')}
          </Text>
          {[
            t('onboarding:pace.hardConds.train'),
            t('onboarding:pace.hardConds.protein', { g: f.num(sel.result.targets.protein_g), gkg: f.num(e.proteinGPerKg, 1) }),
            t('onboarding:pace.hardConds.weigh'),
            t('onboarding:pace.hardConds.break'),
          ].map((line) => (
            <View key={line} style={styles.condRow}>
              <View style={[styles.dot, { backgroundColor: colors.warning }]} />
              <Text variant="subheadline" style={styles.flex}>
                {line}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
      {sel ? <Button title={t('onboarding:pace.details')} variant="plain" onPress={onOpenPlan} /> : null}
    </>
  );
}

/** Q10: strictness (single) + free days per week (default follows the level). */
export function CoachBody({ q, s }: BodyProps) {
  const { t } = useTranslation(['onboarding', 'common']);
  const [lang] = useLanguage();
  const value = choiceOf(s, q.key);
  const free = s.freeDaysPerWeek ?? coach.rulesFor(isStrictness(value) ? value : 'standard').defaultFreeDaysPerWeek;
  return (
    <>
      <View accessibilityRole="radiogroup" style={styles.list}>
        {q.options.map((o) => (
          <OptionCard
            key={o.key}
            label={pickText(o.label, lang)}
            hint={pickText(o.hint, lang)}
            selected={value === o.key}
            badge={RECOMMENDED[q.key] === o.key ? t('onboarding:survey.recommended') : undefined}
            onPress={() => {
              s.setChoice(q.key, o.key);
              if (isStrictness(o.key)) s.update({ freeDaysPerWeek: coach.rulesFor(o.key).defaultFreeDaysPerWeek });
            }}
          />
        ))}
      </View>
      <Card style={styles.freeDays}>
        <View style={styles.flex}>
          <Text variant="body">{t('onboarding:coach.freeDays')}</Text>
          <Text variant="footnote" color="secondary">
            {t('onboarding:coach.freeDaysSub')}
          </Text>
        </View>
        <Stepper
          value={free}
          onChange={(freeDaysPerWeek) => s.update({ freeDaysPerWeek })}
          min={0}
          max={FREE_DAYS_MAX}
          format={(v) => String(v)}
          accessibilityLabel={t('onboarding:coach.freeDays')}
          decrementLabel={t('common:actions.decrease')}
          incrementLabel={t('common:actions.increase')}
        />
      </Card>
      <Text variant="footnote" color="secondary" style={styles.caption}>
        {t('onboarding:coach.weeklyNote')}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flex: { flex: 1 },
  caption: { paddingHorizontal: spacing.xs },
  cardGap: { gap: spacing.md },
  freeDays: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  days: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xs },
  day: { flex: 1, minHeight: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  linkButton: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  tight: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  needRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  needValue: { alignItems: 'flex-end' },
  kcalRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  condRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  scale: { gap: spacing.xs, paddingTop: spacing.sm },
  scaleTrack: { height: 8, borderRadius: 4 },
  scaleBand: { position: 'absolute', top: 0, bottom: 0, borderRadius: 4 },
  marker: { position: 'absolute', top: -4, width: 4, height: 16, borderRadius: 2, marginLeft: -2 },
  scaleLabels: { height: 16 },
  scaleLabel: { position: 'absolute', marginLeft: -12 },
});
