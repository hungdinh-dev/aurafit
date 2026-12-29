import { time } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { useActivityBonusSetting } from '@/features/energy/useActivityBonusSetting';
import { useDayEnergy, useEnergyRange } from '@/features/energy/useDayEnergy';
import { useWeighIns } from '@/features/health/api';
import { MEAL_SLOTS } from '@/features/nutrition/analysis';
import { useCurrentTargets, useMealsForDay, type NutritionTargetRow } from '@/features/nutrition/api';
import { DeficitBars, LIVE_OPACITY, type DeficitBar } from '@/features/today/components/DeficitBars';
import { Legend } from '@/features/today/components/DeficitCard';
import { signedNumber } from '@/features/today/format';
import { figuresOf, targetsOn } from '@/features/today/summary';
import { ErrorCard } from '@/features/workout/components/common';
import { Card, FadeIn, GrowIn, RollingNumber, Skeleton, SkeletonGroup, SkeletonText, Text, spacing, staggerDelay, useTheme } from '@/ui';

import { useIntakeSeries } from '../api';
import { macroTotals, withIntake } from '../intake';
import { dataRange, type StatsPeriod } from '../period';
import { macroSplit, percentages, summarizeRange, summarizeYear, weightTrendDeficit, yearBuckets } from '../stats';
import { IntakeBars, type IntakeBar } from './IntakeBars';

type LocalDate = time.LocalDate;
type MonthNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

const PLOT = 120;
const DEFICIT_PLOT = 120;
/** Weigh-ins read before the range, so the trend has a starting point. */
const TREND_LEAD_DAYS = 60;

const mean = (xs: readonly number[]): number | null => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/** Bar width by bar count (FR-12: 7 / 14 / 30 bars in the same width). */
export function barWidthFor(count: number): number {
  if (count <= 7) return 22;
  if (count <= 12) return 16;
  if (count <= 14) return 14;
  if (count <= 31) return 6;
  return 3;
}

// ---------------------------------------------------------------------------------------------
// Tiles
// ---------------------------------------------------------------------------------------------

type Tone = 'label' | 'tint' | 'warning';

function Tile({ label, value, sub, tone = 'label', a11y }: { label: string; value: string; sub: string; tone?: Tone; a11y?: string }) {
  return (
    <Card padding={14} style={styles.tile}>
      <Text variant="footnote" color="secondary" numberOfLines={2}>
        {label}
      </Text>
      <RollingNumber value={value} variant="title" weight="700" color={tone} accessibilityLabel={a11y ? `${label}: ${a11y}` : undefined} />
      <Text variant="caption" color="tertiary" numberOfLines={2}>
        {sub}
      </Text>
    </Card>
  );
}

function TilesSkeleton() {
  return (
    <View style={styles.tiles}>
      {[0, 1, 2, 3].map((i) => (
        <Card key={i} padding={14} style={styles.tile}>
          <SkeletonGroup style={styles.gapXs}>
            <SkeletonText variant="footnote" width={90} />
            <SkeletonText variant="title" width={70} />
            <SkeletonText variant="caption" width={110} />
          </SkeletonGroup>
        </Card>
      ))}
    </View>
  );
}

function ChartSkeleton({ height }: { height: number }) {
  return (
    <SkeletonGroup style={styles.gapSm}>
      <SkeletonText variant="headline" width={180} />
      <Skeleton height={height} radius={8} />
    </SkeletonGroup>
  );
}

// ---------------------------------------------------------------------------------------------
// Shared cards
// ---------------------------------------------------------------------------------------------

/** Explanation + BR-9 disclaimer (always shown). */
export function ExplainCard() {
  const { t } = useTranslation('progress');
  return (
    <Card level="nested">
      <Text variant="footnote" color="secondary">
        {t('stats.explain')}
      </Text>
    </Card>
  );
}

function MacroCard({
  eaten,
  target,
  loading,
}: {
  eaten: { carb_g: number; protein_g: number; fat_g: number } | null;
  target: NutritionTargetRow | null;
  loading: boolean;
}) {
  const { t } = useTranslation(['progress', 'today']);
  const { colors } = useTheme();
  const split = eaten ? macroSplit(eaten, target) : null;
  const actual = split?.actual ? percentages(split.actual) : null;
  const goal = split?.target ? percentages(split.target) : null;
  const keys = [
    { key: 'carb', color: colors.data.carb },
    { key: 'protein', color: colors.data.protein },
    { key: 'fat', color: colors.data.fat },
  ] as const;

  return (
    <Card style={styles.card}>
      <Text variant="headline" accessibilityRole="header">
        {t('stats.macroTitle')}
      </Text>
      {loading ? (
        <SkeletonGroup style={styles.gapSm}>
          <Skeleton height={14} radius={7} />
          <SkeletonText variant="footnote" lines={3} />
        </SkeletonGroup>
      ) : !actual ? (
        <Text variant="footnote" color="secondary">
          {t('stats.macroNone')}
        </Text>
      ) : (
        <FadeIn style={styles.gapMd}>
          <View
            accessible
            accessibilityLabel={t('stats.macroA11y', actual)}
            style={[styles.stack, { backgroundColor: colors.fill }]}>
            {keys.map((k, i) =>
              actual[k.key] > 0 ? (
                <GrowIn key={k.key} from="left" delay={staggerDelay(i)} style={{ flex: actual[k.key], backgroundColor: k.color }} />
              ) : null,
            )}
          </View>
          {keys.map((k) => (
            <View key={k.key} style={styles.macroRow}>
              <View style={[styles.swatch, { backgroundColor: k.color }]} />
              <Text variant="subheadline" style={styles.flex}>
                {t('stats.macroValue', { name: t(`today:macros.${k.key}`), pct: actual[k.key] })}
              </Text>
              {goal ? (
                <Text variant="footnote" color="secondary">
                  {t('stats.macroTarget', { pct: goal[k.key] })}
                </Text>
              ) : null}
            </View>
          ))}
        </FadeIn>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Day mode
// ---------------------------------------------------------------------------------------------

/**
 * Thống kê – Ngày (PRG-06): eaten / deficit / bonus / left tiles, kcal by meal, intake vs
 * expenditure for that day (one `useDayEnergy`), macro split. What was eaten is `useIntakeSeries`.
 */
export function DayStats({ day, today }: { day: LocalDate; today: LocalDate }) {
  const { t } = useTranslation(['progress', 'nutrition']);
  const { colors } = useTheme();
  const f = useFormat();
  const num = (v: number) => f.num(v);
  const energy = useDayEnergy(day);
  const food = useIntakeSeries(day, day);
  const meals = useMealsForDay(day);
  const targets = useCurrentTargets();
  const bonusSetting = useActivityBonusSetting();
  const row = energy.row ? withIntake(energy.row, food.data?.[0]) : null;
  const live = day === today;
  const loading = energy.isLoading || food.isLoading || meals.isLoading;

  const items = (meals.data ?? []).flatMap((m) => m.meal_items.map((i) => ({ slot: m.meal_slot, item: i })));
  const bySlot = MEAL_SLOTS.map((slot) => ({
    slot,
    kcal: Math.round(items.filter((x) => x.slot === slot).reduce((s, x) => s + Number(x.item.kcal ?? 0), 0)),
  }));
  const slotsLogged = new Set((meals.data ?? []).map((m) => m.meal_slot)).size;

  const fig = row ? figuresOf(row) : null;
  const intake = Math.round(row?.intakeKcal ?? 0);
  const target = fig?.targetKcal ?? null;
  const deficit = fig?.deficitKcal ?? null;
  const plan = fig?.planDeficitKcal ?? null;
  const left = target !== null ? target - intake : null;
  const expenditure = row?.energy?.expenditureKcal ?? null;
  const bonus = row?.bonus.bonusKcal ?? 0;
  const maxSlot = Math.max(1, ...bySlot.map((s) => s.kcal));
  const maxBar = Math.max(1, intake, expenditure ?? 0);

  const bonusSub = !row || row.activeKcal <= 0
    ? t('stats.tiles.bonusSubRest')
    : bonus > 0
      ? t('stats.tiles.bonusSubBurn', { active: num(row.activeKcal), usual: num(row.usual.usualKcal) })
      : t('stats.tiles.bonusSubUsual', { active: num(row.activeKcal) });

  if (food.isError && !food.data) return <ErrorCard message={t('error')} onRetry={() => void food.refetch()} />;
  return (
    <>
      {loading ? (
        <TilesSkeleton />
      ) : (
        <View style={styles.tiles}>
          <Tile
            label={t('stats.tiles.eaten')}
            value={f.num(intake)}
            sub={t('stats.tiles.eatenSub', { meals: slotsLogged })}
          />
          <Tile
            label={t('stats.tiles.deficit')}
            value={deficit === null ? t('stats.tiles.none') : signedNumber(deficit, num)}
            tone={deficit === null ? 'label' : deficit <= 0 ? 'tint' : 'warning'}
            sub={
              plan === null
                ? t('stats.noData')
                : t(live ? 'stats.tiles.deficitSubLive' : 'stats.tiles.deficitSub', { plan: signedNumber(plan, num) })
            }
          />
          {bonusSetting.enabled ? (
            <Tile
              label={t('stats.tiles.bonus')}
              value={bonus > 0 ? `+${f.num(bonus)}` : '0'}
              sub={bonusSub}
            />
          ) : null}
          <Tile
            label={left !== null && left < 0 ? t('stats.tiles.over') : t('stats.tiles.left')}
            value={left === null ? t('stats.tiles.none') : f.num(Math.abs(left))}
            tone={left !== null && left < 0 ? 'warning' : 'label'}
            sub={left !== null && left < 0 ? t('stats.tiles.overSub') : t('stats.tiles.leftSub')}
          />
        </View>
      )}

      <Card style={styles.card}>
        <Text variant="headline" accessibilityRole="header">
          {t('stats.mealsTitle')}
        </Text>
        {loading ? (
          <SkeletonText variant="subheadline" lines={4} />
        ) : (
          <View
            accessible
            accessibilityLabel={t('stats.mealsA11y', {
              list: bySlot.map((s) => t('stats.mealA11y', { slot: t(`nutrition:slotsShort.${s.slot}`), kcal: num(s.kcal) })).join(', '),
            })}
            style={styles.gapSm}>
            {bySlot.map((s, i) => (
              <View key={s.slot} style={styles.hRow}>
                <Text variant="subheadline" color="secondary" style={styles.hLabel}>
                  {t(`nutrition:slotsShort.${s.slot}`)}
                </Text>
                <View style={[styles.hTrack, { backgroundColor: colors.fill }]}>
                  {s.kcal > 0 ? (
                    <GrowIn
                      from="left"
                      delay={staggerDelay(i)}
                      style={[styles.hFill, { width: `${(s.kcal / maxSlot) * 100}%`, backgroundColor: colors.tint }]}
                    />
                  ) : null}
                </View>
                <RollingNumber value={f.num(s.kcal)} variant="subheadline" weight="600" style={styles.hValue} />
              </View>
            ))}
          </View>
        )}
      </Card>

      <Card style={styles.card}>
        <View style={styles.titleRow}>
          <Text variant="headline" accessibilityRole="header" style={styles.flex}>
            {t('stats.deficitTitle')}
          </Text>
          {!loading && deficit !== null ? (
            <Text variant="subheadline" weight="600" color={deficit <= 0 ? 'tint' : 'warning'}>
              {t(live ? 'stats.deficitDayLive' : 'stats.deficitDay', { value: signedNumber(deficit, num) })}
            </Text>
          ) : null}
        </View>
        {loading ? (
          <SkeletonText variant="subheadline" lines={3} />
        ) : !row?.logged ? (
          <Text variant="footnote" color="secondary">
            {t('stats.dayUnlogged')}
          </Text>
        ) : expenditure === null ? (
          <Text variant="footnote" color="secondary">
            {t('stats.noTdee')}
          </Text>
        ) : (
          <FadeIn style={styles.gapSm}>
            {[
              { key: 'eaten', label: t('stats.dayEaten'), value: intake, color: colors.tint },
              { key: 'burn', label: t('stats.dayBurnLabel'), value: expenditure, color: colors.secondaryLabel },
            ].map((b, i) => (
              <View key={b.key} accessible accessibilityLabel={`${b.label} ${num(b.value)}`} style={styles.hRow}>
                <Text variant="subheadline" color="secondary" style={styles.hLabelWide}>
                  {b.label}
                </Text>
                <View style={[styles.hTrack, { backgroundColor: colors.fill }]}>
                  <GrowIn
                    from="left"
                    delay={staggerDelay(i)}
                    style={[
                      styles.hFill,
                      { width: `${(b.value / maxBar) * 100}%`, backgroundColor: b.color, opacity: live && b.key === 'eaten' ? LIVE_OPACITY : 1 },
                    ]}
                  />
                </View>
                <RollingNumber value={f.num(b.value)} variant="subheadline" weight="600" style={styles.hValue} />
              </View>
            ))}
            <Text variant="footnote" color="tertiary">
              {bonus > 0 && row.tdeeKcal !== null
                ? t('stats.dayBurnBonus', { tdee: num(row.tdeeKcal), bonus: num(bonus) })
                : row.activeKcal > 0
                  ? t('stats.dayBurn', { active: num(row.activeKcal) })
                  : t('stats.dayBurnRest')}
            </Text>
            {live ? (
              <Text variant="footnote" color="tertiary">
                {t('stats.dayLiveNote')}
              </Text>
            ) : null}
          </FadeIn>
        )}
      </Card>

      <ExplainCard />
      <MacroCard eaten={macroTotals(food.data ?? [])} target={targetsOn(targets.data?.history ?? [], day)} loading={loading || targets.isLoading} />
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Week / month / custom / year
// ---------------------------------------------------------------------------------------------

/**
 * Thống kê – Tuần / Tháng / Năm / custom (PRG-06): 4 summary tiles (AC-4: unlogged days stay out
 * of the means), intake vs target, deficit bars + deficit by log vs by weight trend (BR-5a), macro
 * split. One `useEnergyRange` and one `useIntakeSeries` for the whole period.
 */
export function RangeStats({
  period,
  today,
  minDay,
  onPickDay,
}: {
  period: StatsPeriod;
  today: LocalDate;
  minDay: LocalDate | null;
  /** Tap on a bar: that day in Day mode. */
  onPickDay: (day: LocalDate) => void;
}) {
  const { t } = useTranslation(['progress', 'today']);
  const { colors } = useTheme();
  const f = useFormat();
  const num = (v: number) => f.num(v);
  const range = dataRange(period, today);
  const energy = useEnergyRange({ from: period.from, to: range.to });
  const food = useIntakeSeries(range.from, range.to);
  const targets = useCurrentTargets();
  const weighIns = useWeighIns(Math.max(1, time.diffDays(range.from, today)) + TREND_LEAD_DAYS);

  const year = period.mode === 'year';
  const loading = energy.isLoading || food.isLoading;
  const foodByDay = new Map((food.data ?? []).map((r) => [r.start, r]));
  const rows = energy.days.map((r) => withIntake(r, foodByDay.get(r.day)));
  const days = rows.map(figuresOf);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const summary = summarizeRange(days, today, minDay);
  const buckets = year ? yearBuckets(Number(period.from.slice(0, 4)), days, today, minDay) : [];
  const yearSum = year ? summarizeYear(buckets) : null;
  const plans = rows.flatMap((r) => (r.energy ? [r.energy.planDeficitKcal] : []));
  const plan = mean(plans);
  const trend = weighIns.data ? weightTrendDeficit(weighIns.data, range.from, range.to) : null;

  const all = time.datesBetween(period.from, period.to);
  const hidden = (d: LocalDate) => time.compareDates(d, today) > 0 || (minDay !== null && time.compareDates(d, minDay) < 0);
  const short = all.length <= 7;
  const label = (d: LocalDate, i: number) => {
    if (short) return t(`today:weekdayShort.${time.isoWeekday(d)}`);
    if (all.length <= 14) return String(Number(d.slice(8, 10)));
    return i % 7 === 0 ? String(Number(d.slice(8, 10))) : '';
  };

  const intakeBars: IntakeBar[] = year
    ? buckets.map((b) => ({
        key: b.start,
        label: t(`stats.monthShort.${b.month as MonthNumber}`),
        value: b.status === 'data' ? b.avgIntakeKcal : null,
        target: b.avgTargetKcal,
        live: b.current,
        future: b.status === 'future' || b.status === 'beforeStart',
      }))
    : all.map((d, i) => {
        const r = byDay.get(d);
        return {
          key: d,
          label: label(d, i),
          value: r?.logged ? Math.round(r.intakeKcal) : null,
          target: r ? figuresOf(r).targetKcal : null,
          live: d === today,
          future: hidden(d),
          note: short && r && !r.logged && d !== today ? t('stats.unlogged') : undefined,
        };
      });

  const deficitBars: DeficitBar[] = year
    ? buckets.map((b) => ({
        key: b.start,
        label: t(`stats.monthShort.${b.month as MonthNumber}`),
        value: b.status === 'data' ? b.avgDeficitKcal : null,
        state: b.status === 'future' || b.status === 'beforeStart' ? 'future' : b.status !== 'data' ? 'unlogged' : b.current ? 'live' : 'closed',
      }))
    : all.map((d, i) => {
        const r = byDay.get(d);
        const value = r?.logged ? (r.energy?.deficitKcal ?? null) : null;
        const dayLabel = `${t(`today:weekdayShort.${time.isoWeekday(d)}`)} ${f.dayMonth(d)}`;
        return {
          key: d,
          label: label(d, i),
          value,
          state: hidden(d) ? 'future' : value === null ? 'unlogged' : d === today ? 'live' : 'closed',
          note: short && r && !r.logged && d !== today ? t('stats.unlogged') : undefined,
          a11y: t('today:deficit.barA11y', {
            day: dayLabel,
            value: value === null ? t('today:strip.unlogged') : t('today:deficit.barValue', { value: signedNumber(value, num) }),
          }),
          onPress: () => onPickDay(d),
        };
      });

  const targetLine = year
    ? mean(buckets.flatMap((b) => (b.avgTargetKcal !== null && b.status === 'data' ? [b.avgTargetKcal] : [])))
    : mean(days.flatMap((d) => (d.targetKcal !== null && !hidden(d.day) ? [d.targetKcal] : [])));
  const { avgIntakeKcal: avgIntake, avgDeficitKcal: avgDeficit } = summary;
  const none = t('stats.tiles.none');

  if (food.isError && !food.data) return <ErrorCard message={t('error')} onRetry={() => void food.refetch()} />;
  return (
    <>
      {loading ? (
        <TilesSkeleton />
      ) : (
        <View style={styles.tiles}>
          <Tile
            label={t('stats.tiles.avgIntake')}
            value={avgIntake === null ? none : f.num(avgIntake)}
            sub={t(year ? 'stats.tiles.avgIntakeSubYear' : 'stats.tiles.avgIntakeSub')}
          />
          <Tile
            label={t('stats.tiles.avgDeficit')}
            value={avgDeficit === null ? none : signedNumber(avgDeficit, num)}
            tone={avgDeficit === null ? 'label' : avgDeficit <= 0 ? 'tint' : 'warning'}
            sub={t('stats.tiles.avgDeficitSub')}
          />
          {yearSum ? (
            <>
              <Tile label={t('stats.tiles.inTargetMonths')} value={`${yearSum.inTarget}/${yearSum.counted}`} sub={t('stats.tiles.inTargetMonthsSub')} />
              <Tile label={t('stats.tiles.unloggedMonths')} value={String(yearSum.empty)} sub={t('stats.tiles.unloggedSub')} />
            </>
          ) : (
            <>
              <Tile label={t('stats.tiles.inTarget')} value={`${summary.inTarget}/${summary.counted}`} sub={t('stats.tiles.inTargetSub')} />
              <Tile label={t('stats.tiles.unlogged')} value={String(summary.unlogged)} sub={t('stats.tiles.unloggedSub')} />
            </>
          )}
        </View>
      )}

      <Card style={styles.card}>
        {loading ? (
          <ChartSkeleton height={PLOT} />
        ) : (
          <>
            <Text variant="headline" accessibilityRole="header">
              {t(year ? 'stats.intakeTitleYear' : 'stats.intakeTitle')}
            </Text>
            <View
              accessible
              accessibilityLabel={t('stats.intakeA11y', {
                avg: avgIntake === null ? none : num(avgIntake),
                target: targetLine === null ? none : num(targetLine),
              })}>
              <IntakeBars
                bars={intakeBars}
                targetKcal={targetLine}
                targetLabel={targetLine === null ? null : t('stats.targetLine', { kcal: num(targetLine) })}
                height={PLOT}
                barWidth={barWidthFor(intakeBars.length)}
              />
            </View>
          </>
        )}
      </Card>

      <Card style={styles.card}>
        {loading ? (
          <ChartSkeleton height={DEFICIT_PLOT} />
        ) : (
          <>
            <View style={styles.titleRow}>
              <Text variant="headline" accessibilityRole="header" style={styles.flex}>
                {t('stats.deficitTitle')}
              </Text>
              {avgDeficit !== null ? (
                <Text variant="subheadline" weight="600" color={avgDeficit <= 0 ? 'tint' : 'warning'}>
                  {t('stats.deficitAvg', { value: signedNumber(avgDeficit, num) })}
                </Text>
              ) : null}
            </View>
            <View style={styles.axisHints}>
              <Text variant="caption" color="tertiary">
                {t('stats.surplusUp')}
              </Text>
              <Text variant="caption" color="tertiary">
                {t('stats.deficitDown')}
              </Text>
            </View>
            <DeficitBars
              bars={deficitBars}
              planKcal={plan}
              planLabel={plan === null ? null : t('today:deficit.planLine', { kcal: signedNumber(plan, num) })}
              height={DEFICIT_PLOT}
              barWidth={barWidthFor(deficitBars.length)}
            />
            <View style={styles.legend}>
              <Legend color={colors.tint} label={t('stats.legend.deficit')} />
              <Legend color={colors.data.fat} label={t('stats.legend.surplus')} />
              <Legend color={colors.tint} opacity={LIVE_OPACITY} label={t('stats.legend.live')} />
              <Legend color={colors.separatorStrong} line label={t('stats.legend.unlogged')} />
            </View>
            <View style={styles.compare}>
              <View style={[styles.compareTile, { backgroundColor: colors.fill }]}>
                <Text variant="footnote" color="secondary">
                  {t('stats.byLog')}
                </Text>
                <Text variant="headline" weight="700">
                  {avgDeficit === null ? none : t('stats.perDay', { value: signedNumber(avgDeficit, num) })}
                </Text>
              </View>
              <View style={[styles.compareTile, { backgroundColor: colors.fill }]}>
                <Text variant="footnote" color="secondary">
                  {t('stats.byWeight')}
                </Text>
                {weighIns.isLoading ? (
                  <SkeletonText variant="headline" width={90} />
                ) : trend ? (
                  <>
                    <Text variant="headline" weight="700">
                      {t('stats.perDay', { value: signedNumber(trend.kcalPerDay, num) })}
                    </Text>
                    <Text variant="caption" color="tertiary">
                      {t('stats.byWeightSub', { change: signedNumber(trend.changeKg * 10, (v) => f.num(v / 10, 1)), days: trend.days })}
                    </Text>
                  </>
                ) : (
                  <Text variant="caption" color="tertiary">
                    {t('stats.byWeightNone')}
                  </Text>
                )}
              </View>
            </View>
          </>
        )}
      </Card>

      <ExplainCard />
      <MacroCard
        eaten={macroTotals(food.data ?? [])}
        target={targetsOn(targets.data?.history ?? [], range.to)}
        loading={food.isLoading || targets.isLoading}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gapXs: { gap: spacing.xs },
  gapSm: { gap: spacing.sm },
  gapMd: { gap: spacing.md },
  card: { gap: spacing.md },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexBasis: '45%', flexGrow: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  axisHints: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: -spacing.sm },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs },
  compare: { flexDirection: 'row', gap: spacing.sm },
  compareTile: { flex: 1, borderRadius: 12, padding: spacing.md, gap: 2 },
  stack: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 2 },
  macroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  hRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 },
  hLabel: { width: 44 },
  hLabelWide: { width: 72 },
  hTrack: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' },
  hFill: { height: '100%', borderRadius: 5 },
  hValue: { minWidth: 52, alignItems: 'flex-end' },
});
