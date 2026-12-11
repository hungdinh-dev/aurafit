import type { nutrition } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Card, ProgressBar, Skeleton, SkeletonCard, SkeletonText, Text, spacing, useTheme } from '@/ui';

import { Reveal, useWasLoading } from './loading';

type Targets = Pick<nutrition.Nutrients, 'kcal' | 'protein_g' | 'carb_g' | 'fat_g' | 'sugar_g'>;

const MACROS = [
  { key: 'protein_g', label: 'protein', color: 'protein' },
  { key: 'carb_g', label: 'carb', color: 'carb' },
  { key: 'fat_g', label: 'fat', color: 'fat' },
  { key: 'sugar_g', label: 'sugar', color: 'sugar' },
] as const;

const pct = (value: number, target: number | undefined) =>
  target && target > 0 ? Math.round((value / target) * 100) : null;

/**
 * kcal + P/C/F/sugar of one meal, each with a bar showing its share of the day's target
 * (mockup 61). Without targets the bars are hidden; while they load (`targetsLoading`) the
 * target parts pulse in place so the card keeps its size.
 */
export function MealTotalsCard({
  totals,
  targets,
  targetsLoading = false,
}: {
  totals: nutrition.Nutrients;
  targets: Targets | null;
  targetsLoading?: boolean;
}) {
  const { t } = useTranslation(['nutrition', 'today']);
  const { colors } = useTheme();
  const f = useFormat();
  const fade = useWasLoading(targetsLoading);
  const kcalPct = pct(totals.kcal, targets?.kcal);

  return (
    <Card style={styles.card} accessibilityLabel={t('nutrition:detail.totalsA11y')}>
      <View style={styles.head}>
        <View style={styles.kcal}>
          <Text variant="metric">{f.num(totals.kcal)}</Text>
          <Text variant="subheadline" color="secondary">
            {t('nutrition:kcal')}
          </Text>
        </View>
        {targetsLoading ? (
          <TargetSkeleton />
        ) : kcalPct != null && targets ? (
          <Reveal fade={fade}>
            <View style={styles.target}>
              <Text variant="footnote" color="secondary" align="right">
                {t('nutrition:detail.ofTarget', { pct: kcalPct })}
              </Text>
              <Text variant="footnote" color="secondary" align="right">
                {t('nutrition:detail.targetKcal', { kcal: f.num(targets.kcal) })}
              </Text>
            </View>
          </Reveal>
        ) : null}
      </View>
      <View style={styles.macros}>
        {MACROS.map((m) => {
          const value = totals[m.key];
          const share = pct(value, targets?.[m.key]);
          const name = t(`today:macros.${m.label}`);
          return (
            <View
              key={m.key}
              style={styles.macro}
              accessible
              accessibilityLabel={
                share != null
                  ? t('nutrition:detail.macroA11y', { name, g: f.num(value, 1), pct: share })
                  : `${name} ${t('nutrition:grams', { g: f.num(value, 1) })}`
              }>
              <View style={styles.macroName}>
                <View style={[styles.dot, { backgroundColor: colors.data[m.color] }]} />
                <Text variant="caption" color="secondary" numberOfLines={1}>
                  {name}
                </Text>
              </View>
              <Text variant="headline">{t('nutrition:grams', { g: f.num(value, 1) })}</Text>
              {share != null ? (
                <ProgressBar progress={Math.min(1, share / 100)} color={colors.data[m.color]} height={4} />
              ) : targetsLoading ? (
                <Skeleton height={4} radius={2} />
              ) : null}
            </View>
          );
        })}
      </View>
      {targetsLoading ? (
        <SkeletonText variant="footnote" width="80%" />
      ) : targets ? (
        <Reveal fade={fade}>
          <Text variant="footnote" color="secondary">
            {t('nutrition:detail.barsHint')}
          </Text>
        </Reveal>
      ) : null}
    </Card>
  );
}

function TargetSkeleton() {
  return (
    <View style={styles.target}>
      <SkeletonText variant="footnote" width={64} />
      <SkeletonText variant="footnote" width={92} />
    </View>
  );
}

/** Loading stand-in for `MealTotalsCard` (static labels stay real). */
export function MealTotalsCardSkeleton() {
  const { t } = useTranslation(['nutrition', 'today']);
  const { colors } = useTheme();
  return (
    <SkeletonCard style={styles.card}>
      <View style={styles.head}>
        <View style={styles.kcalSkeleton}>
          <SkeletonText variant="metric" width={72} />
          <Text variant="subheadline" color="secondary">
            {t('nutrition:kcal')}
          </Text>
        </View>
        <TargetSkeleton />
      </View>
      <View style={styles.macros}>
        {MACROS.map((m) => (
          <View key={m.key} style={styles.macro}>
            <View style={styles.macroName}>
              <View style={[styles.dot, { backgroundColor: colors.data[m.color] }]} />
              <Text variant="caption" color="secondary" numberOfLines={1}>
                {t(`today:macros.${m.label}`)}
              </Text>
            </View>
            <SkeletonText variant="headline" width="70%" />
            <Skeleton height={4} radius={2} />
          </View>
        ))}
      </View>
      <SkeletonText variant="footnote" width="80%" />
    </SkeletonCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md },
  kcal: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  kcalSkeleton: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  target: { alignItems: 'flex-end' },
  macros: { flexDirection: 'row', gap: spacing.md },
  macro: { flex: 1, gap: spacing.xs },
  macroName: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
