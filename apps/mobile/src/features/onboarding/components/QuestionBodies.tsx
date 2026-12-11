import { coach } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { pickText, type ResolvedQuestion } from '@/features/appConfig/survey';
import { useFormat } from '@/features/coach/lib/format';
import { useLanguage } from '@/i18n';
import { Card, MIN_TOUCH, Stepper, Text, haptics, spacing, useTheme } from '@/ui';

import {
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
  effectiveTargetKg,
  goalOf,
  isPace,
  isStrictness,
  paceInfo,
  surveyTargets,
  visibleFor,
  yearOf,
} from '../draft';
import { formatLocalDate, signedKg } from '../format';
import type { SurveyStore } from '../store';
import { OptionCard } from './OptionCard';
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
export function TargetBody({ s, onSkip }: BodyProps & { onSkip: () => void }) {
  const { t } = useTranslation('onboarding');
  const { colors } = useTheme();
  const f = useFormat();
  const goal = goalOf(s);
  if (!goal || goal === 'maintain' || s.weightKg == null || s.heightCm == null) return null;
  const target = s.targetWeightKg ?? s.weightKg;
  const check = checkTargetWeight({ goal, weightKg: s.weightKg, heightCm: s.heightCm, targetKg: target });
  const cannotLose = goal === 'lose_fat' && s.weightKg - 0.5 < check.minHealthyKg;
  const note = !check.issue
    ? check.bmiTarget <= HEALTHY_BMI.max
      ? t('target.okHealthy')
      : goal === 'lose_fat'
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

/** Q9: pace with kg/week and the estimated goal date per option, plus today's kcal (core rules). */
export function PaceBody({ q, s, today, all }: BodyProps & { all: readonly ResolvedQuestion[] }) {
  const { t } = useTranslation('onboarding');
  const [lang] = useLanguage();
  const f = useFormat();
  const goal = goalOf(s);
  const selected = choiceOf(s, q.key);
  const target = effectiveTargetKg(visibleFor(all, s), s, today);
  const canEstimate = goal && goal !== 'maintain' && s.weightKg != null && s.heightCm != null;
  const optionLabel = (key: string) => {
    const o = q.options.find((x) => x.key === key);
    return o ? pickText(o.label, lang) : t(`pace.paces.${key as 'slow' | 'medium' | 'fast'}`);
  };
  const est = isPace(selected) ? surveyTargets(all, s, today, selected).result : null;
  const delta = est ? est.explanation.effectiveDailyDeltaKcal : 0;

  return (
    <>
      {canEstimate && target != null ? (
        <Text variant="subheadline" color="secondary" style={styles.caption}>
          {t('pace.context', { from: f.num(s.weightKg, 1), to: f.num(target, 1) })}
        </Text>
      ) : null}
      <View accessibilityRole="radiogroup" style={styles.list}>
        {q.options.map((o) => {
          const base = pickText(o.hint, lang);
          let value: string | undefined;
          let hint = base;
          if (canEstimate && isPace(o.key)) {
            const info = paceInfo({
              goal,
              pace: o.key,
              sex: s.sex,
              weightKg: s.weightKg!,
              heightCm: s.heightCm!,
              targetKg: target,
              today,
            });
            if (o.key === 'auto') {
              if (info.resolved && info.autoReason) {
                const now = t('pace.autoNow', { pace: optionLabel(info.resolved), reason: t(`pace.reasons.${info.autoReason}`) });
                hint = base ? `${base}. ${now}` : now;
              }
            } else {
              value = t('pace.kgPerWeek', { value: signedKg(info.kgPerWeek, f, 2) });
              if (info.date && target != null) {
                const by = t('pace.byDate', { target: f.num(target, 1), date: formatLocalDate(info.date, f.locale) });
                hint = base ? `${base} · ${by}` : by;
              }
            }
          }
          return (
            <OptionCard
              key={o.key}
              label={pickText(o.label, lang)}
              hint={hint}
              value={value}
              selected={selected === o.key}
              badge={o.key === 'medium' ? t('survey.recommended') : o.key === 'fast' ? t('survey.warn') : undefined}
              badgeTone={o.key === 'fast' ? 'warning' : 'tint'}
              onPress={() => s.setChoice(q.key, o.key)}
            />
          );
        })}
      </View>
      <Card level="nested" style={styles.cardGap}>
        <Text variant="footnote" color="secondary">
          {t('pace.estimate')}
        </Text>
        {est ? (
          <>
            <Text variant="metric" color="tint">
              {t('pace.kcal', { kcal: f.num(est.targets.kcal) })}
            </Text>
            <Text variant="footnote" color="secondary">
              {est.explanation.floorApplied
                ? t('pace.floor', { kcal: f.num(est.explanation.floorKcal) })
                : t(delta < 0 ? 'pace.deficit' : 'pace.surplus', { kcal: f.num(Math.abs(delta)), tdee: f.num(est.explanation.tdeeKcal) })}
            </Text>
          </>
        ) : (
          <Text variant="footnote" color="secondary">
            {t('pace.pickToSee')}
          </Text>
        )}
      </Card>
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
  scale: { gap: spacing.xs, paddingTop: spacing.sm },
  scaleTrack: { height: 8, borderRadius: 4 },
  scaleBand: { position: 'absolute', top: 0, bottom: 0, borderRadius: 4 },
  marker: { position: 'absolute', top: -4, width: 4, height: 16, borderRadius: 2, marginLeft: -2 },
  scaleLabels: { height: 16 },
  scaleLabel: { position: 'absolute', marginLeft: -12 },
});
