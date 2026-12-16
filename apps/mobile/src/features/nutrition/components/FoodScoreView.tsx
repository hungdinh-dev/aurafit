import { nutrition } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Card, SymbolIcon, Text, spacing, useTheme } from '@/ui';

import type { MealSlot } from '../analysis';
import { scoreItem } from '../foodLabel';
import { itemNutrients, portionTextOf, type TrayItem } from '../tray';
import type { FitContext } from './FoodDetail';
import { usePortionLabels } from './itemLabels';
import { ScoreBar, bandColor, useScoreText } from './scoreText';

const PROTEIN_GOALS: readonly nutrition.GoalType[] = ['lose_fat', 'recomp', 'gain_muscle'];

/**
 * Vì sao điểm món (canvas screen 91, NUT-20): the score, the goal fit for this meal, the four
 * groups with every criterion that added or removed points, and how the score is made (AuraFit's
 * own formula with public thresholds, not a validated research score).
 */
export function FoodScoreView({ item, slot, fit }: { item: TrayItem; slot: MealSlot; fit: FitContext | null }) {
  const { t } = useTranslation(['nutrition', 'common']);
  const { colors } = useTheme();
  const f = useFormat();
  const labels = usePortionLabels();
  const text = useScoreText();
  const score = scoreItem(item);
  if (!score) {
    return (
      <Card>
        <Text variant="body">{t('nutrition:foodDetail.score.noScore', { list: text.nutrientList(text.missingFor(item)) })}</Text>
      </Card>
    );
  }
  const n = itemNutrients(item);
  const portion = portionTextOf(item, labels) ?? `${f.num(item.amount)} g`;
  const meal = t(`nutrition:meals.${slot}`);
  const estimate = score.missing.length > 0 || !!item.food.builtinId?.startsWith('vdd:dish:');
  const goalFit = fit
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
  const lowKcal = n.kcal < nutrition.SCORE_MIN_KCAL;

  const groups = [
    {
      key: 'nutrition',
      got: score.nutrition,
      max: 60,
      lines: [
        { label: t('nutrition:score.base'), rule: t('nutrition:score.baseRule'), pts: 30 },
        ...score.reasons.map((r) => ({
          label:
            lowKcal && (r.key === 'sodiumHigh' || r.key === 'sodiumMid')
              ? t(`nutrition:score.reasonsLowKcal.${r.key}`, { v: f.num(r.value) })
              : t(`nutrition:score.reasons.${r.key}`, { v: f.num(r.value) }),
          rule: null,
          pts: r.points,
        })),
      ],
      note: score.reasons.length ? null : t('nutrition:score.noReasons'),
      missing: score.missing.length ? t('nutrition:foodDetail.score.missingNote', { list: text.nutrientList(score.missing) }) : null,
    },
    { key: 'processing', got: score.processing, max: 20, lines: [], note: t(`nutrition:score.processing.${score.profile.processing}`), missing: null },
    {
      key: 'cooking',
      got: score.cooking,
      max: 10,
      lines: [],
      note: t(`nutrition:score.cooking.${score.profile.cooking ?? 'unknown'}`),
      missing: null,
    },
    {
      key: 'satiety',
      got: score.satiety,
      max: 10,
      lines: [],
      note:
        score.density == null
          ? t('nutrition:score.satiety.unknown')
          : t(`nutrition:score.satiety.${score.density < 1.5 ? 'low' : score.density <= 4 ? 'mid' : 'high'}`, { d: f.num(score.density, 1) }),
      missing: null,
    },
  ] as const;
  const sign = (p: number) => (p > 0 ? `+${p}` : `${p}`);

  return (
    <View style={styles.gap}>
      <View style={styles.head}>
        <Text variant="footnote" color="secondary">
          {t('nutrition:score.eyebrow')}
        </Text>
        <Text variant="title" accessibilityRole="header">
          {t('nutrition:score.heading', { score: score.total })}
        </Text>
        <Text variant="subheadline" color="secondary">
          {t('nutrition:score.subject', { name: item.food.name, portion })}
        </Text>
      </View>

      <Card style={styles.gapSm}>
        <View style={styles.line}>
          <Text variant="metric">{score.total}</Text>
          <Text variant="subheadline" color="secondary">
            {t('nutrition:foodDetail.score.outOf')}
          </Text>
          <Text variant="headline" color={bandColor(score.band, colors)} style={styles.band}>
            {t(`nutrition:score.bands.${score.band}`)}
          </Text>
          {estimate ? (
            <View style={[styles.pill, { backgroundColor: colors.fill }]}>
              <Text variant="caption">{t('nutrition:score.estimate')}</Text>
            </View>
          ) : null}
        </View>
        <ScoreBar total={score.total} band={score.band} />
        <Text variant="subheadline">{text.summary(score)}</Text>
        <Text variant="footnote" color="secondary">
          {t('nutrition:score.sameForAll')}
        </Text>
      </Card>

      {goalFit && fit ? (
        <Card style={styles.gapSm}>
          <View style={styles.rowBetween}>
            <Text variant="headline" style={styles.flex}>
              {t('nutrition:score.fitTitle', { goal: goalName })}
            </Text>
            <Text variant="headline" color={goalFit.level === 'fits' ? colors.success : colors.warning}>
              {t(`nutrition:score.fitLevels.${goalFit.level}`)}
            </Text>
          </View>
          <FitLine
            ok={goalFit.level === 'fits'}
            text={
              goalFit.level === 'fits'
                ? t('nutrition:foodDetail.fit.fits', { goal: goalName, meal, left: f.num(goalFit.leftKcal) })
                : t(`nutrition:foodDetail.fit.${goalFit.level}`, { meal: meal.toLowerCase(), over: f.num(-goalFit.leftKcal) })
            }
          />
          {goalFit.proteinShort_g ? <FitLine ok={false} text={t('nutrition:foodDetail.fit.protein', { g: f.num(goalFit.proteinShort_g) })} /> : null}
          <Text variant="footnote" color="secondary">
            {t('nutrition:score.fitBasis', { meal: meal.toLowerCase(), share: f.num(nutrition.SLOT_SHARE[slot] * 100), target: f.num(fit.targetKcal) })}
          </Text>
        </Card>
      ) : null}

      <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.section}>
        {t('nutrition:score.groupsTitle')}
      </Text>
      <Card padding={0}>
        {groups.map((g, gi) => (
          <View key={g.key} style={[styles.group, gi > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
            <View style={styles.rowBetween} accessible accessibilityLabel={`${t(`nutrition:score.groups.${g.key}`)}: ${g.got} / ${g.max}`}>
              <Text variant="headline">{t(`nutrition:score.groups.${g.key}`)}</Text>
              <Text variant="headline" style={styles.num}>
                {g.got}
                <Text variant="subheadline" color="secondary">
                  /{g.max}
                </Text>
              </Text>
            </View>
            {g.lines.map((l, i) => (
              <View key={i} style={styles.crit} accessible accessibilityLabel={`${l.label}: ${sign(l.pts)}`}>
                <View style={styles.flex}>
                  <Text variant="subheadline">{l.label}</Text>
                  {l.rule ? (
                    <Text variant="footnote" color="secondary">
                      {l.rule}
                    </Text>
                  ) : null}
                </View>
                <Text variant="subheadline" weight="600" color={l.pts < 0 ? colors.destructive : l.pts > 0 && i > 0 ? colors.success : 'label'} style={styles.num}>
                  {sign(l.pts)}
                </Text>
              </View>
            ))}
            {g.note ? (
              <Text variant="subheadline" color="secondary">
                {g.note}
              </Text>
            ) : null}
            {g.missing ? (
              <Text variant="footnote" color="warning">
                {g.missing}
              </Text>
            ) : null}
          </View>
        ))}
        <View style={[styles.group, styles.rowBetween, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }]}>
          <Text variant="headline">{t('nutrition:score.total')}</Text>
          <Text variant="headline" style={styles.num}>
            {t('nutrition:score.totalExpr', { a: score.nutrition, b: score.processing, c: score.cooking, d: score.satiety, total: score.total })}
          </Text>
        </View>
      </Card>

      <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.section}>
        {t('nutrition:score.methodTitle')}
      </Text>
      <Card style={styles.gapSm}>
        <Text variant="subheadline">{t('nutrition:score.method')}</Text>
        <Text variant="subheadline" color="secondary">
          {t('nutrition:score.notScored')}
        </Text>
        <Text variant="subheadline" color="secondary">
          {t('nutrition:score.eatingOut')}
        </Text>
        <Text variant="subheadline" color="secondary">
          {t('nutrition:score.wholeDay')}
        </Text>
      </Card>
    </View>
  );
}

function FitLine({ ok, text }: { ok: boolean; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.fit}>
      <SymbolIcon name={ok ? 'checkmark.circle.fill' : 'exclamationmark.triangle.fill'} size={18} color={ok ? colors.success : colors.warning} />
      <Text variant="subheadline" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.lg },
  gapSm: { gap: spacing.sm },
  head: { gap: spacing.xs },
  flex: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs, flexWrap: 'wrap' },
  band: { marginLeft: spacing.sm },
  pill: { borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2, marginLeft: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  section: { paddingHorizontal: spacing.lg },
  group: { padding: spacing.lg, gap: spacing.sm },
  crit: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  fit: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  num: { fontVariant: ['tabular-nums'] },
});
