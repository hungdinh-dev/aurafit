import { time } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import type { DayEnergyRow } from '@/features/energy/useDayEnergy';
import { Card, MIN_TOUCH, RollingNumber, Skeleton, SkeletonGroup, SkeletonText, SymbolIcon, Text, haptics, spacing, useTheme } from '@/ui';

import { signedNumber } from '../format';
import { deficitCaption } from '../summary';
import { DeficitBars, LIVE_OPACITY, type DeficitBar } from './DeficitBars';

type LocalDate = time.LocalDate;

const PLOT_HEIGHT = 110;

/**
 * "Thâm hụt calo" card on Today (PRG-05 FR-8, BR-1 → BR-6, HLT-08 FR-5): the selected day's deficit
 * (intake − (TDEE + bonus)), its caption (provisional today, vs plan, surplus, free day), the formula,
 * 7 bars of the week around the zero axis with the plan line, the selected bar outlined. Unlogged
 * days have no number ("Chưa có số liệu", BR-3). Tapping a bar selects that day.
 */
export function DeficitCard({
  rows,
  selected,
  today,
  freeDays,
  loading,
  onSelect,
  onDetails,
}: {
  /** The 7 energy rows of the selected day's week (one range query). */
  rows: readonly DayEnergyRow[];
  selected: LocalDate;
  today: LocalDate;
  freeDays: ReadonlySet<LocalDate>;
  loading: boolean;
  onSelect: (day: LocalDate) => void;
  onDetails: () => void;
}) {
  const { t } = useTranslation('today');
  const { colors } = useTheme();
  const f = useFormat();
  const row = rows.find((r) => r.day === selected) ?? null;
  const energy = row?.energy ?? null;
  const deficit = row?.logged ? (energy?.deficitKcal ?? null) : null;
  const provisional = selected === today;
  const caption = deficitCaption({ deficitKcal: deficit, vsPlanKcal: energy?.vsPlanKcal ?? null, provisional });
  const plan = energy?.planDeficitKcal ?? null;
  const num = (v: number) => f.num(v);

  const captionParts = [
    caption.kind !== 'none' && caption.provisional ? t('deficit.provisional') : null,
    caption.kind === 'surplus'
      ? t('deficit.surplus')
      : caption.kind === 'onPlan'
        ? t('deficit.onPlan')
        : caption.kind === 'deeper'
          ? t('deficit.deeper', { kcal: num(caption.kcal) })
          : caption.kind === 'short'
            ? t('deficit.short', { kcal: num(caption.kcal) })
            : null,
    freeDays.has(selected) ? t('deficit.freeDay') : null,
  ].filter((p): p is string => !!p);

  const formula = !row?.logged
    ? t('deficit.formulaEmpty')
    : !energy || row.tdeeKcal === null
      ? t('deficit.formulaNoTdee')
      : row.bonus.bonusKcal > 0
        ? t('deficit.formulaBonus', {
            plan: signedNumber(energy.planDeficitKcal, num),
            intake: num(row.intakeKcal),
            expenditure: num(energy.expenditureKcal),
            tdee: num(row.tdeeKcal),
            bonus: num(row.bonus.bonusKcal),
          })
        : t('deficit.formula', {
            plan: signedNumber(energy.planDeficitKcal, num),
            intake: num(row.intakeKcal),
            expenditure: num(energy.expenditureKcal),
          });

  const bars: DeficitBar[] = rows.map((r) => {
    const future = time.compareDates(r.day, today) > 0;
    const value = r.logged ? (r.energy?.deficitKcal ?? null) : null;
    const live = r.day === today;
    const label = t(`weekdayShort.${time.isoWeekday(r.day)}`);
    const spoken =
      value === null
        ? t('strip.unlogged')
        : live
          ? t('deficit.barLive', { value: signedNumber(value, num) })
          : t('deficit.barValue', { value: signedNumber(value, num) });
    return {
      key: r.day,
      label,
      value,
      state: future ? 'future' : value === null ? 'unlogged' : live ? 'live' : 'closed',
      selected: r.day === selected,
      note: !future && !r.logged && !live ? t('deficit.unlogged') : undefined,
      a11y: t('deficit.barA11y', { day: `${label} ${f.dayMonth(r.day)}`, value: spoken }),
      onPress: () => {
        if (r.day === selected) return;
        haptics.selection();
        onSelect(r.day);
      },
    };
  });

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          {t('deficit.title')}
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('deficit.detailsA11y')}
          onPress={() => {
            haptics.selection();
            onDetails();
          }}
          style={({ pressed }) => [styles.details, { opacity: pressed ? 0.5 : 1 }]}>
          <Text variant="subheadline" color="tint" weight="600">
            {t('deficit.details')}
          </Text>
          <SymbolIcon name="chevron.right" size={13} color="tint" weight="semibold" />
        </Pressable>
      </View>

      {loading ? (
        <SkeletonGroup style={styles.gap}>
          <SkeletonText variant="metric" width={150} />
          <SkeletonText variant="footnote" lines={2} />
          <Skeleton height={PLOT_HEIGHT} radius={8} />
        </SkeletonGroup>
      ) : (
        <>
          <View style={styles.numberRow}>
            {deficit !== null ? (
              <>
                <RollingNumber
                  value={signedNumber(deficit, num)}
                  variant="metric"
                  color={deficit <= 0 ? 'tint' : 'warning'}
                  accessibilityLabel={t('deficit.value', { value: signedNumber(deficit, num) })}
                />
                <Text variant="subheadline" color="secondary">
                  {t('card.kcal')}
                </Text>
              </>
            ) : (
              <Text variant="metric" color="secondary" style={styles.noData}>
                {t('deficit.noData')}
              </Text>
            )}
            {captionParts.length ? (
              <Text variant="subheadline" color="secondary" style={styles.flex}>
                {captionParts.join(' · ')}
              </Text>
            ) : null}
          </View>
          <Text variant="footnote" color="tertiary">
            {formula}
          </Text>
          <View
            accessibilityLabel={t('deficit.chartA11y', { plan: plan === null ? '—' : signedNumber(plan, num) })}
            style={styles.chart}>
            <DeficitBars
              bars={bars}
              planKcal={plan}
              planLabel={plan === null ? null : t('deficit.planLine', { kcal: signedNumber(plan, num) })}
              height={PLOT_HEIGHT}
            />
          </View>
          <View style={styles.legend}>
            <Legend color={colors.tint} label={t('deficit.legendDeficit')} />
            <Legend color={colors.data.fat} label={t('deficit.legendSurplus')} />
            <Legend color={colors.tint} opacity={LIVE_OPACITY} label={t('deficit.legendLive')} />
          </View>
          <Text variant="caption" color="tertiary">
            {t('deficit.disclaimer')}
          </Text>
        </>
      )}
    </Card>
  );
}

export function Legend({ color, label, opacity = 1, line = false }: { color: string; label: string; opacity?: number; line?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[line ? styles.swatchLine : styles.swatch, { backgroundColor: color, opacity }]} />
      <Text variant="caption" color="secondary">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center' },
  flex: { flexShrink: 1 },
  details: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: spacing.sm },
  gap: { gap: spacing.sm },
  numberRow: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: 2, marginTop: -spacing.sm },
  noData: { fontSize: 22, lineHeight: 28 },
  chart: { marginTop: spacing.xs },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  swatchLine: { width: 10, height: 3, borderRadius: 1 },
});
