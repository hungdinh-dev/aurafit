import { health, nutrition } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { localToday } from '@/features/coach/lib/clock';
import {
  Card,
  Chip,
  FadeIn,
  GrowIn,
  MIN_TOUCH,
  PressScale,
  RollingNumber,
  SegmentedControl,
  SkeletonCard,
  Text,
  radii,
  spacing,
  staggerDelay,
  useTheme,
} from '@/ui';

import { usePlannedTraining } from '../api';
import { plannedWeekSessions, type EnergyBody } from '../energyRows';
import { HOW_SCENE_INPUT, HOW_SCENES, howExamples, type HowExample, type HowScene, type HowSource } from '../impact';
import { useActivityBonusSetting } from '../useActivityBonusSetting';
import { useDayEnergy } from '../useDayEnergy';
import { useEnergyBody } from '../useEnergyBody';
import { useEnergyText } from '../useEnergyText';
import { useTrainingDay } from '../useTrainingDay';

import { HowReference } from './HowReference';

/**
 * "Calo vận động được tính thế nào" (HLT-08 FR-6, BurnHowV2): the bonus rule worked through the five
 * example days of research 06 §5 with the user's own body, plan and usual day, then the methods,
 * the reasons, the setting and the sources.
 */
export function ActivityKcalHow() {
  const { t } = useTranslation('health');
  const text = useEnergyText();
  const { f } = text;
  const today = localToday();
  const { body, isLoading: bodyLoading } = useEnergyBody();
  const setting = useActivityBonusSetting();
  const day = useDayEnergy(today);
  const planned = usePlannedTraining();
  const [source, setSource] = useState<HowSource>('manual');
  const { trainingDay, isLoading: trainingLoading } = useTrainingDay(today);
  const [picked, setPicked] = useState<HowScene | null>(null);
  // Opens on the example closest to today: its result is labelled "today's target", so a rest day
  // must not open on a workout.
  const scene = picked ?? (trainingDay ? 'gym' : (day.row?.bonus.bonusKcal ?? 0) > 0 ? 'run10' : 'rest');

  const plannedWeek = plannedWeekSessions({
    program: planned.data?.program ?? null,
    survey: planned.data?.survey ?? null,
    body,
  });
  const plannedWeekKcal = plannedWeek.reduce((sum, s) => sum + health.sessionEnergy(s).netKcal, 0);
  const manualUsualKcal = plannedWeek.length > 0 ? nutrition.plannedUsualKcal(plannedWeek) : 0;
  const deviceUsualKcal =
    body.bmrKcal != null && body.bmrKcal > 0 && body.activityFactor != null
      ? nutrition.deviceUsualFallbackKcal(body.bmrKcal, body.activityFactor)
      : 0;
  const planTargetKcal = day.row?.planTargetKcal ?? null;
  const tdeeKcal = day.row?.tdeeKcal ?? null;
  const examples = howExamples({
    body,
    source,
    manualUsualKcal,
    deviceUsualKcal,
    planTargetKcal,
    tdeeKcal,
    enabled: setting.enabled,
  });
  const ex = examples.find((e) => e.scene === scene) ?? null;
  const loading = bodyLoading || day.isLoading || trainingLoading;

  return (
    <>
      <View style={styles.intro}>
        <Text variant="title" weight="700" accessibilityRole="header">
          {t('energy.page.heading')}
        </Text>
        <Text variant="body" color="secondary">
          {planTargetKcal !== null
            ? t('energy.page.intro', { target: f.num(planTargetKcal) })
            : t('energy.page.introNoTarget')}
        </Text>
      </View>

      {loading ? (
        <SkeletonCard />
      ) : !ex ? (
        <Card>
          <Text variant="footnote" color="secondary">
            {t('energy.page.needBody')}
          </Text>
        </Card>
      ) : (
        <>
          <SegmentedControl
            accessibilityLabel={t('energy.page.sourceSwitchA11y')}
            options={[
              { value: 'manual', label: t('energy.page.sourceManual') },
              { value: 'watch', label: t('energy.page.sourceWatch') },
            ]}
            value={source}
            onChange={setSource}
          />
          <View style={styles.chips} accessibilityLabel={t('energy.page.scenesA11y')}>
            {HOW_SCENES.map((s) => (
              <Chip key={s} label={t(`energy.page.scene.${s}`)} selected={scene === s} onPress={() => setPicked(s)} />
            ))}
          </View>
          <Steps
            key={`${source}-${scene}`}
            ex={ex}
            body={body}
            source={source}
            enabled={setting.enabled}
            plannedCount={plannedWeek.length}
            plannedWeekKcal={plannedWeekKcal}
          />
          <Result ex={ex} planTargetKcal={planTargetKcal} enabled={setting.enabled} />
          {ex.onPlan && tdeeKcal !== null ? (
            <Card style={styles.card}>
              <Text variant="headline" accessibilityRole="header">
                {t('energy.page.deficitTitle')}
              </Text>
              <Text variant="subheadline">
                {t('energy.page.deficitBody', {
                  eat: f.num(ex.onPlan.targetKcal),
                  burn: f.num(ex.onPlan.expenditureKcal),
                  tdee: f.num(tdeeKcal),
                  plus: ex.bonus.bonusKcal > 0 ? ` + ${f.num(ex.bonus.bonusKcal)}` : '',
                  deficit: f.num(ex.onPlan.deficitKcal),
                })}
              </Text>
              <Text variant="footnote" color="secondary">
                {t('energy.page.deficitNote')}
              </Text>
            </Card>
          ) : null}
          <Compare ex={ex} />
          <ExampleTable examples={examples} source={source} selected={scene} onSelect={setPicked} />
        </>
      )}

      <HowReference
        body={body}
        usual={day.row?.usual ?? null}
        plannedCount={plannedWeek.length}
        manualUsualKcal={manualUsualKcal}
        deviceUsualKcal={deviceUsualKcal}
      />
    </>
  );
}

type Step = { key: string; sign: string; label: string; value: number; why: string; strong?: boolean };

function Steps({
  ex,
  body,
  source,
  enabled,
  plannedCount,
  plannedWeekKcal,
}: {
  ex: HowExample;
  body: EnergyBody;
  source: HowSource;
  enabled: boolean;
  plannedCount: number;
  plannedWeekKcal: number;
}) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const text = useEnergyText();
  const { f, rules } = text;
  const s = ex.session;
  const hours = (HOW_SCENE_INPUT[ex.scene]?.durationMin ?? 0) / 60;
  const steps: Step[] = [];
  if (source === 'watch') {
    steps.push({ key: 'watch', sign: '', label: t('energy.page.step.watch'), value: ex.activeKcal, why: t('energy.page.step.watchWhy') });
  } else {
    steps.push({
      key: 'burn',
      sign: '',
      label: t('energy.page.step.burn'),
      value: s?.netKcal ?? 0,
      why: s
        ? t('energy.page.step.burnWhy', {
            method: text.methodLabel(s.method),
            met: f.num(s.met, 1),
            kg: f.num(body.weightKg, 1),
            hours: f.num(hours, 2),
            gross: f.num(s.grossKcal),
            rest: f.num(s.restKcal),
          })
        : t('energy.page.step.burnNone'),
    });
  }
  steps.push(
    {
      key: 'usual',
      sign: '−',
      label: t('energy.page.step.usual'),
      value: ex.usualKcal,
      why:
        source === 'watch'
          ? t('energy.page.step.usualDevice', {
              factor: f.num(body.activityFactor, 3),
              base: rules.base,
              bmr: f.num(body.bmrKcal),
              window: rules.window,
            })
          : plannedCount > 0
            ? t('energy.page.step.usualPlan', { count: plannedCount, week: f.num(plannedWeekKcal) })
            : t('energy.page.step.usualNone'),
    },
    {
      key: 'excess',
      sign: '=',
      label: t('energy.page.step.excess'),
      value: ex.bonusOn.excessKcal,
      why: ex.bonusOn.excessKcal > 0 ? t('energy.page.step.excessWhy') : t('energy.page.step.excessNone'),
    },
    {
      key: 'half',
      sign: '×',
      label: t('energy.page.step.half', { share: rules.share }),
      value: ex.bonusOn.rawKcal,
      why: `${t('energy.page.step.halfWhy')} [8][9]`,
    },
    {
      key: 'bonus',
      sign: '=',
      label: t('energy.page.step.bonus'),
      value: ex.bonus.bonusKcal,
      strong: true,
      why: !enabled
        ? t('energy.page.step.bonusOff')
        : ex.bonus.capped
          ? t('energy.page.step.bonusCapped', { max: rules.max })
          : ex.bonus.belowMin
            ? t('energy.page.step.bonusSmall', { min: rules.min })
            : ex.bonus.bonusKcal > 0
              ? t('energy.page.step.bonusRounded', { max: rules.max })
              : t('energy.page.step.bonusNone'),
    },
  );

  return (
    <Card style={styles.card}>
      <Text variant="caption" color="secondary" style={styles.eyebrow}>
        {source === 'watch' ? t('energy.page.eyebrowWatch') : t('energy.page.eyebrowManual')}
      </Text>
      <Text variant="headline" accessibilityRole="header">
        {t(`energy.page.sceneTitle.${ex.scene}`)}
      </Text>
      {steps.map((step, i) => (
        <FadeIn key={step.key} delay={staggerDelay(i)}>
          <View
            style={[styles.step, i > 0 ? { borderTopColor: colors.separator, borderTopWidth: StyleSheet.hairlineWidth } : null]}
            accessible
            accessibilityLabel={`${step.sign === '−' ? '− ' : ''}${step.label}: ${f.num(step.value)} kcal. ${step.why}`}>
            <Text variant="headline" color="secondary" style={styles.sign}>
              {step.sign}
            </Text>
            <View style={styles.stepText}>
              <Text variant="subheadline" weight="600">
                {step.label}
              </Text>
              <Text variant="caption" color="secondary">
                {step.why}
              </Text>
            </View>
            <Text variant="headline" weight={step.strong ? '700' : '600'} color={step.strong && step.value > 0 ? 'tint' : 'label'} style={styles.num}>
              {step.strong && step.value > 0 ? `+${f.num(step.value)}` : f.num(step.value)}
            </Text>
          </View>
        </FadeIn>
      ))}
    </Card>
  );
}

function Result({ ex, planTargetKcal, enabled }: { ex: HowExample; planTargetKcal: number | null; enabled: boolean }) {
  const { t } = useTranslation('health');
  const { f } = useEnergyText();
  const bonus = ex.bonus.bonusKcal;
  if (planTargetKcal === null || ex.targetKcal === null) {
    return (
      <Card>
        <Text variant="footnote" color="secondary">
          {t('energy.page.resultNoTarget')}
        </Text>
      </Card>
    );
  }
  return (
    <Card style={styles.card}>
      <Text variant="caption" color="secondary" style={styles.eyebrow} accessibilityRole="header">
        {t('energy.page.result')}
      </Text>
      <RollingNumber
        value={f.num(ex.targetKcal)}
        variant="metricLarge"
        color={bonus > 0 ? 'tint' : 'label'}
        accessibilityLabel={`${t('energy.page.result')}: ${f.num(ex.targetKcal)} kcal`}
      />
      {bonus > 0 ? (
        <Text variant="subheadline" color="secondary">
          {t('energy.page.resultSum', { plan: f.num(planTargetKcal), bonus: f.num(bonus), target: f.num(ex.targetKcal) })}
        </Text>
      ) : null}
      <Text variant="footnote" color="secondary">
        {bonus > 0
          ? t('energy.page.resultNoteBonus', { carbs: f.num(ex.bonus.carbsG) })
          : !enabled
            ? t('energy.page.step.bonusOff')
            : t('energy.page.resultNoteNone')}
      </Text>
    </Card>
  );
}

function Compare({ ex }: { ex: HowExample }) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const { f, rules } = useEnergyText();
  if (!ex.compare) return null;
  const gross = ex.session?.grossKcal ?? 0;
  const rows = [
    { key: 'fixed', label: t('energy.page.compare.fixed'), why: t('energy.page.compare.fixedWhy'), day: ex.compare.fixed, ours: false },
    {
      key: 'all',
      label: t('energy.page.compare.all'),
      why: gross > 0 ? t('energy.page.compare.allWhy', { gross: f.num(gross) }) : t('energy.page.compare.allWhyNone'),
      day: ex.compare.all,
      ours: false,
    },
    {
      key: 'ours',
      label: t('energy.page.compare.ours'),
      why: t('energy.page.compare.oursWhy', { share: rules.share, max: rules.max }),
      day: ex.compare.ours,
      ours: true,
    },
  ];
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.day.deficitKcal ?? 0)));
  const balance = (d: number) =>
    d <= 0 ? t('energy.page.compare.deficit', { value: f.num(-d) }) : t('energy.page.compare.surplus', { value: f.num(d) });

  return (
    <Card style={styles.card}>
      <Text variant="headline" accessibilityRole="header">
        {t('energy.page.compareTitle', { scene: t(`energy.page.scene.${ex.scene}`) })}
      </Text>
      {rows.map((r, i) => {
        const d = r.day.deficitKcal ?? 0;
        return (
          <View key={r.key} style={styles.compareRow} accessible accessibilityLabel={`${r.label}: ${balance(d)}. ${r.why}`}>
            <View style={styles.compareHead}>
              <Text variant="subheadline" weight={r.ours ? '700' : '600'} color={r.ours ? 'tint' : 'label'}>
                {r.label}
              </Text>
              <Text variant="subheadline" weight="600" style={styles.num}>
                {balance(d)}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.fill }]}>
              <GrowIn from="left" delay={staggerDelay(i)} style={{ width: `${Math.round((Math.abs(d) / maxAbs) * 100)}%` }}>
                <View style={[styles.bar, { backgroundColor: r.ours ? colors.tint : colors.separatorStrong }]} />
              </GrowIn>
            </View>
            <Text variant="caption" color="secondary">
              {r.why}
            </Text>
          </View>
        );
      })}
    </Card>
  );
}

function ExampleTable({
  examples,
  source,
  selected,
  onSelect,
}: {
  examples: readonly HowExample[];
  source: HowSource;
  selected: HowScene;
  onSelect: (s: HowScene) => void;
}) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const { f } = useEnergyText();
  const burnCol = source === 'watch' ? t('energy.page.col.watch') : t('energy.page.col.burn');
  return (
    <Card style={styles.card} padding={spacing.md}>
      <Text variant="headline" accessibilityRole="header" style={styles.tablePad}>
        {t('energy.page.tableTitle')}
      </Text>
      <View style={[styles.tableRow, styles.tablePad]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="caption" color="secondary" style={styles.colDay}>
          {t('energy.page.col.day')}
        </Text>
        <Text variant="caption" color="secondary" style={styles.col}>
          {burnCol}
        </Text>
        <Text variant="caption" color="secondary" style={styles.col}>
          {t('energy.page.col.bonus')}
        </Text>
        <Text variant="caption" color="secondary" style={styles.col}>
          {t('energy.page.col.target')}
        </Text>
      </View>
      {examples.map((e) => {
        const burn = source === 'watch' ? e.activeKcal : (e.session?.netKcal ?? 0);
        const bonus = e.bonus.bonusKcal > 0 ? `+${f.num(e.bonus.bonusKcal)}` : '0';
        const target = e.targetKcal === null ? '—' : f.num(e.targetKcal);
        const on = e.scene === selected;
        return (
          <PressScale
            key={e.scene}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t('energy.page.tableA11y', {
              day: t(`energy.page.scene.${e.scene}`),
              burn: f.num(burn),
              bonus,
              target,
            })}
            onPress={() => onSelect(e.scene)}
            style={[styles.tableRow, styles.tablePad, styles.tapRow, on ? { backgroundColor: colors.tintSoft } : null]}
            pressedStyle={styles.pressed}>
            <Text variant="subheadline" weight={on ? '600' : undefined} style={styles.colDay}>
              {t(`energy.page.scene.${e.scene}`)}
            </Text>
            <Text variant="subheadline" style={[styles.col, styles.num]}>
              {f.num(burn)}
            </Text>
            <Text variant="subheadline" weight="600" color={e.bonus.bonusKcal > 0 ? 'tint' : 'secondary'} style={[styles.col, styles.num]}>
              {bonus}
            </Text>
            <Text variant="subheadline" style={[styles.col, styles.num]}>
              {target}
            </Text>
          </PressScale>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: { gap: spacing.sm },
  eyebrow: { textTransform: 'uppercase', letterSpacing: 0.5 },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm },
  sign: { width: 16, textAlign: 'center' },
  stepText: { flex: 1, gap: spacing.xxs },
  num: { fontVariant: ['tabular-nums'], textAlign: 'right' },
  compareRow: { gap: spacing.xs, paddingTop: spacing.xs },
  compareHead: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  bar: { height: 8, borderRadius: radii.pill },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tablePad: { paddingHorizontal: spacing.sm },
  tapRow: { minHeight: MIN_TOUCH, borderRadius: radii.tile },
  pressed: { opacity: 0.7 },
  colDay: { flex: 1.4 },
  col: { flex: 1 },
});
