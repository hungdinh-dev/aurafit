import { health, time } from '@aurafit/core';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, MIN_TOUCH, SymbolIcon, Text, spacing, useTheme } from '@/ui';

import type { Change, Insight, Tone, WeightView } from '../weightTrendView';

import { Glyph, changeGlyph, directionGlyph, type GlyphName, type WeightFormat } from './weightBits';

type T = TFunction<'health'>;

/** Insight sentence of the hero. */
export function insightText(insight: Insight, view: WeightView, fmt: WeightFormat, t: T): string {
  const goal = view.goal ? fmt.one(view.goal.targetKg) : '';
  const deadline = view.goal?.targetDate ? fmt.dm(view.goal.targetDate) : '';
  const date = insight.date ? fmt.dm(insight.date) : '';
  switch (insight.key) {
    case 'few':
      return '';
    case 'upStreak':
      return t('weightTrend.insight.upStreak', {
        weeks: insight.weeks,
        changes: (insight.changes ?? []).map((c) => fmt.signed(c)).join(t('weightTrend.insight.then')),
      });
    default:
      return t(`weightTrend.insight.${insight.key}`, { goal, deadline, date, weeks: insight.weeks });
  }
}

/** Hero: trend today vs the last scale reading, direction line, insight and the EMA footnote. */
export function WeightHero({ view, accent, accentSoft, fmt }: { view: WeightView; accent: string; accentSoft: string; fmt: WeightFormat }) {
  const { t } = useTranslation('health');
  const rate = view.rateKgPerWeek;
  const dirText =
    view.direction == null
      ? t('weightTrend.hero.stale')
      : view.direction === 'flat'
        ? t('weightTrend.hero.flat')
        : t(`weightTrend.hero.${view.direction}`, { rate: fmt.one(Math.abs(rate ?? 0)) });
  const last = view.last;
  return (
    <Card style={styles.hero}>
      <View style={styles.heroTop}>
        <View style={styles.flexShrink}>
          <Text variant="footnote" color="secondary">
            {t('weightTrend.hero.trendLabel')}
          </Text>
          <View style={styles.bigRow} accessible accessibilityLabel={`${t('weightTrend.hero.trendLabel')}: ${t('weightTrend.kg', { value: fmt.one(view.trendKg ?? 0) })}`}>
            <Text variant="metricLarge">{view.trendKg != null ? fmt.one(view.trendKg) : t('weightTrend.dash')}</Text>
            <Text variant="headline" color="secondary">
              {t('weightTrend.unit')}
            </Text>
          </View>
        </View>
        {last ? (
          <View style={styles.heroScale} accessible>
            <Text variant="caption" color="tertiary" weight="400">
              {last.date === view.today ? t('weightTrend.hero.scaleToday') : t('weightTrend.hero.scaleOn', { date: fmt.dm(last.date) })}
            </Text>
            <Text variant="headline" style={styles.tabular}>
              {t('weightTrend.kg', { value: fmt.one(last.weightKg) })}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.dirRow}>
        <View style={[styles.dirIcon, { backgroundColor: accentSoft }]}>
          <Glyph name={directionGlyph(view.direction)} size={16} color={accent} />
        </View>
        <Text variant="headline" color={accent} style={styles.flexShrink}>
          {dirText}
        </Text>
      </View>
      <Text variant="subheadline">{insightText(view.insight, view, fmt, t)}</Text>
      <FootRule />
      <Text variant="caption" color="tertiary" weight="400">
        {t('weightTrend.hero.footnote', { pct: Math.round(health.TREND_SMOOTHING * 100) })}
      </Text>
    </Card>
  );
}

function FootRule() {
  const { colors } = useTheme();
  return <View style={[styles.rule, { backgroundColor: colors.separator }]} />;
}

type TileProps = {
  label: string;
  value: string;
  unit?: boolean;
  badge: string;
  badgeIcon: GlyphName;
  tone: Tone;
  note?: string;
  band?: { position: number; a11y: string };
  sub: string;
  fmt: WeightFormat;
};

function Tile({ label, value, unit = true, badge, badgeIcon, tone, note, band, sub, fmt }: TileProps) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const c = fmt.tone(tone);
  const a11yValue = unit ? t('weightTrend.kg', { value }) : value;
  return (
    <View
      style={[styles.tile, { backgroundColor: colors.surface }]}
      accessible
      accessibilityLabel={[label, a11yValue, badge, band?.a11y, note, sub].filter(Boolean).join(', ')}>
      <Text variant="footnote" color="secondary" numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.tileRow}>
        <View style={styles.valueRow}>
          <Text variant="title" style={styles.tabular}>
            {value}
          </Text>
          {unit ? (
            <Text variant="footnote" color="secondary" weight="600">
              {t('weightTrend.unit')}
            </Text>
          ) : null}
        </View>
        <View style={[styles.badge, { backgroundColor: c.soft }]}>
          <Glyph name={badgeIcon} size={12} color={c.fg} strokeWidth={2.4} />
          <Text variant="caption" color={c.fg} weight="600" numberOfLines={1} style={styles.tabular}>
            {badge}
          </Text>
        </View>
      </View>
      {band ? (
        <View style={styles.bandWrap}>
          <View style={[styles.bandTrack, { backgroundColor: colors.fill }]}>
            <View style={[styles.bandZone, { backgroundColor: colors.tintSoft, borderColor: colors.tint }]} />
          </View>
          <View style={[styles.bandMark, { left: `${band.position * 100}%`, backgroundColor: c.fg }]} />
        </View>
      ) : null}
      {note ? (
        <Text variant="footnote" weight="600" numberOfLines={1}>
          {note}
        </Text>
      ) : null}
      <Text variant="caption" color="tertiary" weight="400">
        {sub}
      </Text>
    </View>
  );
}

/** 2 × 2 tiles: 7 days, 30 days, rate vs band, remaining to the goal + ETA. */
export function WeightTiles({ view, fmt }: { view: WeightView; fmt: WeightFormat }) {
  const { t } = useTranslation('health');
  const dash = t('weightTrend.dash');

  const changeTile = (c: Change | null, label: string, kind: 'd7' | 'd30'): TileProps => {
    if (!c) return { label, value: dash, badge: dash, badgeIcon: 'flat', tone: 'neutral', note: t('weightTrend.tile.noData'), sub: t('weightTrend.tile.noDataSub'), fmt };
    const note =
      kind === 'd7'
        ? c.kg <= -0.05
          ? t('weightTrend.tile.noteDown')
          : c.kg >= 0.05
            ? t('weightTrend.tile.noteUp')
            : t('weightTrend.tile.noteFlat')
        : t(c.kg <= 0 ? 'weightTrend.tile.d30Down' : 'weightTrend.tile.d30Up', { from: fmt.one(c.fromKg), to: fmt.one(view.trendKg ?? 0) });
    return {
      label,
      value: fmt.signed(c.kg),
      badge: t('weightTrend.pct', { value: fmt.signed(c.pct) }),
      badgeIcon: changeGlyph(c.kg),
      tone: c.tone,
      note,
      sub: t('weightTrend.tile.since', { date: kind === 'd7' ? fmt.dayLabel(c.fromDate) : fmt.dm(c.fromDate) }),
      fmt,
    };
  };

  const rate = view.rateKgPerWeek;
  const pct = view.ratePctPerWeek;
  const rateTile: TileProps =
    rate == null || pct == null || !view.band
      ? { label: t('weightTrend.tile.rate'), value: dash, badge: dash, badgeIcon: 'flat', tone: 'neutral', note: t('weightTrend.tile.noData'), sub: t('weightTrend.tile.noDataSub'), fmt }
      : {
          label: t('weightTrend.tile.rate'),
          value: fmt.signed(rate),
          badge: t('weightTrend.pct', { value: fmt.one(Math.abs(pct)) }),
          badgeIcon: directionGlyph(view.direction),
          tone: view.band.tone,
          band: { position: view.band.position, a11y: t('weightTrend.tile.bandA11y', { pct: fmt.one(Math.abs(pct)) }) },
          sub:
            view.goal?.towards === 'up'
              ? t('weightTrend.tile.rateGain')
              : view.direction === 'up'
                ? t('weightTrend.tile.rateUp')
                : t('weightTrend.tile.rateBand'),
          fmt,
        };

  const g = view.goal;
  let goalTile: TileProps;
  if (!g) {
    goalTile = { label: t('weightTrend.tile.goalNone'), value: dash, unit: false, badge: dash, badgeIcon: 'flag', tone: 'neutral', note: t('weightTrend.tile.noGoal'), sub: t('weightTrend.tile.noGoalSub'), fmt };
  } else {
    const deadline = g.targetDate ? fmt.dm(g.targetDate) : '';
    const onTrack = g.eta.status === 'on_track' && g.eta.date != null;
    const note =
      g.eta.status === 'reached'
        ? t('weightTrend.tile.reached')
        : !onTrack
          ? t('weightTrend.tile.noEta')
          : g.delayDays == null
            ? t('weightTrend.tile.noDeadline')
            : g.delayDays > 7
              ? t('weightTrend.tile.late', { deadline })
              : g.delayDays > 0
                ? t('weightTrend.tile.near', { deadline })
                : t('weightTrend.tile.onTime', { deadline });
    goalTile = {
      label: t('weightTrend.tile.goal', { goal: fmt.one(g.targetKg) }),
      value: fmt.one(g.remainingKg),
      badge: onTrack ? fmt.dm(g.eta.date!) : t('weightTrend.tile.notCalculated'),
      badgeIcon: 'flag',
      tone: g.tone,
      note,
      sub: onTrack
        ? t(g.eta.rateSource === 'observed' ? 'weightTrend.tile.etaObserved' : 'weightTrend.tile.etaPlanned')
        : t(g.towards === 'down' ? 'weightTrend.tile.needDown' : 'weightTrend.tile.needUp'),
      fmt,
    };
  }

  return (
    <View style={styles.grid}>
      <View style={styles.gridRow}>
        <Tile {...changeTile(view.change7, t('weightTrend.tile.d7'), 'd7')} />
        <Tile {...changeTile(view.change30, t('weightTrend.tile.d30'), 'd30')} />
      </View>
      <View style={styles.gridRow}>
        <Tile {...rateTile} />
        <Tile {...goalTile} />
      </View>
    </View>
  );
}

/** Few-data card: last reading, n / 3 progress, how to weigh, log button. */
export function WeightFewCard({ view, fmt, onLog, canLog }: { view: WeightView; fmt: WeightFormat; onLog: () => void; canLog: boolean }) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const last = view.last;
  const n = Math.min(3, view.count);
  const label = !last
    ? t('weightTrend.few.none')
    : last.date === view.today
      ? t('weightTrend.few.lastToday')
      : last.date === time.addDays(view.today, -1)
        ? t('weightTrend.few.lastYesterday')
        : t('weightTrend.few.lastOn', { date: fmt.dm(last.date) });
  return (
    <Card style={styles.hero}>
      <View>
        <Text variant="footnote" color="secondary">
          {label}
        </Text>
        {last ? (
          <View style={styles.bigRow}>
            <Text variant="metricLarge">{fmt.one(last.weightKg)}</Text>
            <Text variant="headline" color="secondary">
              {t('weightTrend.unit')}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.dirRow}>
        <View style={styles.fewBars} accessible accessibilityRole="image" accessibilityLabel={t('weightTrend.few.progressA11y', { n })}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.fewBar, { backgroundColor: i < n ? colors.tint : colors.fill }]} />
          ))}
        </View>
        <Text variant="footnote" weight="600">
          {t('weightTrend.few.count', { n })}
        </Text>
      </View>
      <Text variant="subheadline">{t('weightTrend.few.body')}</Text>
      <Button
        title={t('weightTrend.few.cta')}
        symbol="plus"
        size="medium"
        block={false}
        disabled={!canLog}
        onPress={onLog}
        style={{ alignSelf: 'flex-start' }}
      />
    </Card>
  );
}

/** "Theo tuần": last 6 weeks, mean, change vs the previous week, weigh-ins n / 7. */
export function WeightWeeks({ view, fmt }: { view: WeightView; fmt: WeightFormat }) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  return (
    <Card style={styles.weeks}>
      <View style={styles.sectionHead}>
        <Text variant="title" accessibilityRole="header">
          {t('weightTrend.weeks.title')}
        </Text>
        <Text variant="footnote" color="secondary" style={styles.flexShrink} align="right">
          {t('weightTrend.weeks.caption')}
        </Text>
      </View>
      {view.weeks.map((w) => {
        const range = fmt.weekRange(w.start, w.end);
        const label = w.current ? t('weightTrend.weeks.thisWeek', { range }) : range;
        const c = fmt.tone(w.tone);
        const avg = w.avgKg != null ? t('weightTrend.kg', { value: fmt.one(w.avgKg) }) : t('weightTrend.dash');
        const change = w.changeKg != null ? t('weightTrend.kg', { value: fmt.signed(w.changeKg) }) : t('weightTrend.dash');
        return (
          <View
            key={w.start}
            style={[styles.weekRow, { borderTopColor: colors.separator }]}
            accessible
            accessibilityLabel={[label, t('weightTrend.weeks.daysA11y', { n: w.count }), avg, change].join(', ')}>
            <View style={styles.weekLeft}>
              <Text variant="body" weight="600">
                {label}
              </Text>
              <View style={styles.dirRowTight}>
                <View style={styles.daySquares}>
                  {w.days.map((on, i) => (
                    <View key={i} style={[styles.daySquare, { backgroundColor: on ? colors.secondaryLabel : colors.fill }]} />
                  ))}
                </View>
                <Text variant="caption" color="secondary" weight="400">
                  {t('weightTrend.weeks.count', { n: w.count })}
                </Text>
              </View>
            </View>
            <View style={styles.weekRight}>
              <Text variant="headline" weight="700" style={styles.tabular}>
                {avg}
              </Text>
              <View style={styles.dirRowTight}>
                {w.changeKg != null ? <Glyph name={changeGlyph(w.changeKg)} size={12} color={c.fg} strokeWidth={2.4} /> : null}
                <Text variant="footnote" weight="600" color={c.fg} style={styles.tabular}>
                  {change}
                </Text>
              </View>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/** "Vì sao số cân dao động?" – water, salt, carbs + link to the plan page. */
export function WeightWhy({ losing, onOpenPlan }: { losing: boolean; onOpenPlan: () => void }) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const rows: { glyph: GlyphName; color: string; k: string; v: string }[] = [
    { glyph: 'drop', color: colors.data.carb, k: t('weightTrend.why.waterK'), v: t('weightTrend.why.water') },
    { glyph: 'salt', color: colors.secondaryLabel, k: t('weightTrend.why.saltK'), v: t('weightTrend.why.salt') },
    { glyph: 'grain', color: colors.data.fat, k: t('weightTrend.why.carbK'), v: t('weightTrend.why.carb') },
  ];
  const link = losing ? t('weightTrend.why.planLose') : t('weightTrend.why.plan');
  return (
    <Card style={styles.why}>
      <Text variant="headline" accessibilityRole="header">
        {t('weightTrend.why.title')}
      </Text>
      <View style={{ gap: spacing.sm }}>
        {rows.map((r) => (
          <View key={r.k} style={styles.whyRow}>
            <Glyph name={r.glyph} size={18} color={r.color} strokeWidth={1.8} />
            <Text variant="subheadline" style={styles.flexShrink}>
              <Text variant="subheadline" weight="600">
                {r.k}
              </Text>{' '}
              {r.v}
            </Text>
          </View>
        ))}
      </View>
      <Pressable accessibilityRole="link" accessibilityLabel={link} onPress={onOpenPlan} style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}>
        <Text variant="subheadline" color="tint" weight="600">
          {link}
        </Text>
        <SymbolIcon name="chevron.right" size={14} color="tint" />
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing.md },
  heroTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md },
  heroScale: { alignItems: 'flex-end', gap: 2, paddingBottom: spacing.sm },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  dirRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dirRowTight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dirIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  rule: { height: StyleSheet.hairlineWidth, marginTop: spacing.xs },
  flexShrink: { flexShrink: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  grid: { gap: 10 },
  gridRow: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, minWidth: 0, borderRadius: 18, padding: 14, gap: 6 },
  tileRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 6, rowGap: 4 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 22, paddingHorizontal: 7, borderRadius: 11 },
  bandWrap: { height: 17, justifyContent: 'center' },
  bandTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  bandZone: { position: 'absolute', left: '33.3%', width: '33.4%', top: 0, bottom: 0, borderRadius: 3 },
  bandMark: { position: 'absolute', top: 1, width: 4, height: 15, marginLeft: -2, borderRadius: 2 },
  fewBars: { flexDirection: 'row', gap: 4 },
  fewBar: { width: 34, height: 6, borderRadius: 3 },
  weeks: { paddingBottom: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm, paddingBottom: spacing.sm },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 58, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  weekLeft: { flex: 1, gap: 6 },
  weekRight: { alignItems: 'flex-end', gap: 2 },
  daySquares: { flexDirection: 'row', gap: 3 },
  daySquare: { width: 7, height: 7, borderRadius: 2 },
  why: { gap: 10, paddingBottom: spacing.sm },
  whyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  link: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
});
