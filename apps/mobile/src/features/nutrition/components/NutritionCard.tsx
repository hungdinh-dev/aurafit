import type { nutrition } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { usePrefs } from '@/features/settings/prefs';
import type { WeekBudgetView } from '@/features/today/summary';
import {
  Button,
  Card,
  FadeIn,
  LineIcon,
  ProgressBar,
  ProgressRing,
  RollingNumber,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Text,
  radii,
  spacing,
  useTheme,
} from '@/ui';

import type { NutritionTargetRow } from '../api';

type MacroKey = 'protein' | 'carb' | 'fat' | 'sugar' | 'fiber' | 'sodium';
export type NutritionScope = 'day' | 'week';

/** The day's activity bonus (HLT-08 BR-6/BR-7), from the energy row. */
export type DayBonus = {
  bonusKcal: number;
  carbsG: number;
  activeKcal: number;
  usualKcal: number;
};

const ratio = (v: number, t: number | null | undefined) => (t && t > 0 ? v / t : 0);

const RING_SIZE = 132;
const RING_STROKE = 12;
const BAR_HEIGHT = 6;
const SEGMENT_HEIGHT = 10;

/**
 * "Calo & dinh dưỡng" (NUT-01 / NUT-12, PRG-05 FR-6, FR-7, HLT-08 FR-5) – Today, for the selected day.
 * Ngày: ring of kcal eaten, target (plan + activity bonus), the "Ngày tập nhiều" line, left / over,
 * macro bars (carbs + bonus ÷ 4). A past day without meals shows "chưa ghi" + "Ghi bù bữa ăn".
 * Tuần: the weekly budget (used / total, 7 day segments, average, days on target, left for the week).
 * Numbers roll to the new day's values instead of remounting.
 */
export function NutritionCard({
  scope,
  onScopeChange,
  consumed,
  targets,
  kcalTarget,
  bonus,
  showBonus,
  trainingLeft = false,
  unlogged = false,
  onBackfill,
  week,
  weekLabel,
  footer,
  loading = false,
  weekLoading = false,
}: {
  scope: NutritionScope;
  onScopeChange: (scope: NutritionScope) => void;
  consumed: nutrition.Nutrients;
  /** Macro targets in force that day. */
  targets: NutritionTargetRow | null;
  /** The day's kcal target with the bonus (plan + bonus); falls back to `targets.kcal`. */
  kcalTarget: number | null;
  bonus: DayBonus | null;
  /** The bonus setting is on (HLT-08 FR-7) – off: no "Ngày tập nhiều" line (AC-7). */
  showBonus: boolean;
  /** Training is planned for the day and not logged yet. */
  trainingLeft?: boolean;
  /** A past day with no meals (FR-6): the ring is replaced by the "Ghi bù" state. */
  unlogged?: boolean;
  onBackfill?: () => void;
  week: WeekBudgetView | null;
  /** "7–13/12". */
  weekLabel: string;
  footer?: React.ReactNode;
  /** First load: pulsing ring and macro values (the labels stay). */
  loading?: boolean;
  weekLoading?: boolean;
}) {
  const { t } = useTranslation('today');
  const { colors } = useTheme();
  const f = useFormat();
  const showFiber = usePrefs((s) => s.showFiber);
  const showSodium = usePrefs((s) => s.showSodium);

  const target = kcalTarget ?? targets?.kcal ?? null;
  const left = target != null ? target - consumed.kcal : null;
  const over = left != null && left < 0;
  const extraCarbs = showBonus ? (bonus?.carbsG ?? 0) : 0;
  const carbTarget = targets?.carb_g != null ? targets.carb_g + extraCarbs : null;

  const rows: { key: MacroKey; value: number; target: number | null; color: string; unit: 'g' | 'mg' }[] = [
    { key: 'carb', value: consumed.carb_g, target: carbTarget, color: colors.data.carb, unit: 'g' },
    { key: 'protein', value: consumed.protein_g, target: targets?.protein_g ?? null, color: colors.data.protein, unit: 'g' },
    { key: 'fat', value: consumed.fat_g, target: targets?.fat_g ?? null, color: colors.data.fat, unit: 'g' },
    { key: 'sugar', value: consumed.sugar_g, target: targets?.sugar_g ?? null, color: colors.data.sugar, unit: 'g' },
  ];
  if (showFiber) rows.push({ key: 'fiber', value: consumed.fiber_g, target: targets?.fiber_g ?? null, color: colors.data.fiber, unit: 'g' });
  if (showSodium) rows.push({ key: 'sodium', value: consumed.sodium_mg, target: targets?.sodium_mg ?? null, color: colors.icon.teal, unit: 'mg' });

  const bonusKcal = bonus?.bonusKcal ?? 0;
  // Nothing burned yet: "rest day" only when nothing is planned (a scheduled day is "not trained yet").
  const bonusSub = !bonus || bonus.activeKcal <= 0
    ? t(trainingLeft ? 'card.bonusNotYet' : 'card.bonusRest')
    : bonusKcal > 0
      ? t('card.bonusBurn', { active: f.num(bonus.activeKcal), usual: f.num(bonus.usualKcal) })
      : t('card.bonusUsual');

  const header = (
    <View style={styles.header}>
      <Text variant="title" accessibilityRole="header" style={styles.flex}>
        {t('card.title')}
      </Text>
      <SegmentedControl
        accessibilityLabel={t('card.scopeA11y')}
        segmentWidth={64}
        options={[
          { value: 'day', label: t('card.scopeDay') },
          { value: 'week', label: t('card.scopeWeek') },
        ]}
        value={scope}
        onChange={onScopeChange}
      />
    </View>
  );

  const macros = (
    <View style={[styles.macros, { borderTopColor: colors.separator }]}>
      {rows.map((m) => {
        const value =
          m.target != null
            ? t(m.unit === 'g' ? 'gramsOf' : 'mgOf', { value: f.num(m.value), target: f.num(m.target) })
            : f.num(m.value);
        return (
          <View key={m.key} style={styles.macro}>
            <View style={styles.macroHead}>
              <Text variant="footnote" color="secondary" numberOfLines={1} style={styles.flex}>
                {t(`macros.${m.key}`)}
              </Text>
              {loading ? (
                <SkeletonText variant="footnote" width={52} />
              ) : (
                <Text variant="footnote" weight="600">
                  {value}
                </Text>
              )}
            </View>
            {loading ? (
              <Skeleton height={BAR_HEIGHT} radius={BAR_HEIGHT / 2} />
            ) : (
              <ProgressBar
                progress={ratio(m.value, m.target)}
                height={BAR_HEIGHT}
                color={m.color}
                accessibilityLabel={`${t(`macros.${m.key}`)} ${value}`}
              />
            )}
          </View>
        );
      })}
    </View>
  );

  let body: React.ReactNode;
  if (scope === 'week') {
    body = weekLoading ? (
      <SkeletonGroup style={styles.weekBody}>
        <SkeletonText variant="footnote" width={140} />
        <SkeletonText variant="metric" width={180} />
        <Skeleton height={SEGMENT_HEIGHT} radius={3} />
        <SkeletonText variant="footnote" lines={2} />
      </SkeletonGroup>
    ) : !week ? (
      <Text variant="footnote" color="secondary">
        {t('card.weekNone')}
      </Text>
    ) : (
      <FadeIn style={styles.weekBody}>
        <Text variant="footnote" color="secondary">
          {t('card.weekBudget', { range: weekLabel })}
        </Text>
        <View
          accessible
          accessibilityLabel={t('card.weekA11y', { used: f.num(week.usedKcal), budget: f.num(week.budgetKcal) })}
          style={styles.weekTotal}>
          <RollingNumber value={f.num(week.usedKcal)} variant="metric" />
          <Text variant="subheadline" color="secondary">
            {t('card.weekOf', { budget: f.num(week.budgetKcal) })}
          </Text>
        </View>
        <View style={styles.segments}>
          {week.segments.map((s) => (
            <View
              key={s.day}
              style={[
                styles.segment,
                {
                  backgroundColor:
                    s.state === 'future' ? colors.surfaceNested : s.state === 'unlogged' ? colors.separator : colors.tint,
                  opacity: s.state === 'today' ? 0.45 : 1,
                },
              ]}
            />
          ))}
        </View>
        <View style={styles.weekStats}>
          <Stat label={t('card.weekAvg')} value={week.avgLoggedKcal === null ? '—' : f.num(week.avgLoggedKcal)} />
          <Stat label={t('card.weekHit')} value={`${week.inTarget}/${week.closedLogged}`} />
          <Stat
            label={week.leftKcal >= 0 ? t('card.weekLeft') : t('card.weekOver')}
            value={f.num(Math.abs(week.leftKcal))}
            color={week.leftKcal >= 0 ? 'tint' : 'warning'}
          />
        </View>
      </FadeIn>
    );
  } else if (unlogged && !loading) {
    body = (
      <FadeIn style={styles.empty}>
        <LineIcon name="fork.knife" size={32} color="secondary" />
        <Text variant="headline" align="center">
          {t('card.unloggedTitle')}
        </Text>
        <Text variant="subheadline" color="secondary" align="center" style={styles.emptyBody}>
          {t('card.unloggedBody')}
        </Text>
        {onBackfill ? (
          <Button title={t('card.backfill')} size="medium" block={false} onPress={onBackfill} style={styles.backfill} />
        ) : null}
      </FadeIn>
    );
  } else {
    body = (
      <>
        <View style={styles.dayRow}>
          {loading ? (
            <SkeletonGroup>
              <Skeleton width={RING_SIZE} height={RING_SIZE} radius={radii.pill} />
            </SkeletonGroup>
          ) : (
            <ProgressRing
              size={RING_SIZE}
              strokeWidth={RING_STROKE}
              progress={ratio(consumed.kcal, target)}
              color={over ? colors.warning : undefined}
              accessibilityLabel={
                target != null
                  ? t('card.ringA11y', { eaten: f.num(consumed.kcal), target: f.num(target) })
                  : t('card.ringA11yNoTarget', { eaten: f.num(consumed.kcal) })
              }>
              <Text variant="footnote" color="secondary">
                {t('card.eaten')}
              </Text>
              <RollingNumber value={f.num(consumed.kcal)} variant="metric" />
              <Text variant="footnote" color="secondary">
                {t('card.kcal')}
              </Text>
            </ProgressRing>
          )}
          <View style={styles.facts}>
            <Fact leading={<LineIcon name="target" size={22} color={colors.tint} />} label={t('card.target')} loading={loading}>
              <RollingNumber value={target == null ? '—' : f.num(target)} variant="headline" weight="700" />
            </Fact>
            {showBonus ? (
              <Fact leading={<LineIcon name="flame.fill" size={22} color={colors.data.fat} />} label={t('card.bonus')} sub={bonusSub} loading={loading}>
                <RollingNumber value={bonusKcal > 0 ? t('card.bonusValue', { kcal: f.num(bonusKcal) }) : '0'} variant="headline" weight="700" />
              </Fact>
            ) : null}
            <Fact
              leading={<LineIcon name="fork.knife" size={22} color={colors.data.carb} />}
              label={over ? t('card.over') : t('card.left')}
              loading={loading}>
              <RollingNumber
                value={left == null ? '—' : f.num(Math.abs(left))}
                variant="headline"
                weight="700"
                color={over ? 'warning' : 'label'}
              />
            </Fact>
          </View>
        </View>
        {macros}
      </>
    );
  }

  return (
    <Card padding={0}>
      <View style={styles.body}>
        {header}
        {body}
      </View>
      {scope === 'day' && !unlogged ? footer : null}
    </Card>
  );
}

function Fact({
  leading,
  label,
  sub,
  loading,
  children,
}: {
  leading: React.ReactNode;
  label: string;
  sub?: string;
  loading: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.fact}>
      {leading}
      <View style={styles.flex}>
        <Text variant="footnote" color="secondary">
          {label}
        </Text>
        {loading ? <SkeletonText variant="headline" width={64} /> : children}
        {sub && !loading ? (
          <Text variant="caption" color="tertiary">
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: 'tint' | 'warning' }) {
  return (
    <View style={styles.stat}>
      <Text variant="caption" color="secondary">
        {label}
      </Text>
      <RollingNumber value={value} variant="headline" weight="700" color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 18, gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  facts: { flex: 1, gap: 14 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  macros: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 14,
    columnGap: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  // Two columns: (100 % − one 18-pt gap) ÷ 2.
  macro: { flexBasis: '45%', flexGrow: 1, gap: 6 },
  macroHead: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xs },
  empty: { alignItems: 'center', gap: 10, paddingTop: spacing.md, paddingBottom: spacing.xs },
  emptyBody: { maxWidth: 280 },
  backfill: { marginTop: spacing.xs },
  weekBody: { gap: spacing.md },
  weekTotal: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  segments: { flexDirection: 'row', gap: 3, height: SEGMENT_HEIGHT },
  segment: { flex: 1, borderRadius: 3 },
  weekStats: { flexDirection: 'row', gap: spacing.sm, paddingTop: 6 },
  stat: { flex: 1, gap: 2 },
});
