/**
 * "30 ngày qua" card of the Train tab (WRK-27): Lịch (the heat calendar, WRK-25) or Khối lượng –
 * metric chips Set / Bài tập / Phút / kcal, the 30-day total against the 30 days before, sessions
 * and average per session, a day readout with ‹ › session stepping, 30 daily bars (weights light,
 * cardio mint, rest ticks, dashed average per session) and weekly sets per muscle group.
 * The chosen view is remembered on the device. "Ghi cardio" opens the cardio log (HLT-09).
 */
import { time } from '@aurafit/core';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { kv } from '@/lib/storage';
import { LineIcon, PressScale, SegmentedControl, Skeleton, SkeletonText, Text, haptics, radii, spacing, useTheme } from '@/ui';

import type { TrainFormat } from '../format';
import type { CalendarCell } from '../stats';
import {
  GROUP_WEEKLY_RANGE,
  VOLUME_METRICS,
  activeDayIndexes,
  metricParts,
  metricTotal,
  stepActive,
  type MuscleGroupVolume,
  type Volume30,
  type VolumeDay,
  type VolumeMetric,
} from '../volume';

import { HeatCalendarBody } from './HeatCalendar';

export type Train30View = 'calendar' | 'volume';
const VIEW_KEY = 'aurafit.train.thirtyDayView';
const readView = (): Train30View => (kv.getString(VIEW_KEY) === 'volume' ? 'volume' : 'calendar');

/** Bar area (pt): drawable height and the baseline below it. */
const CHART_H = 132;
const PLOT_H = 124;
/** Upper end of the muscle-group scale (sets / week); the 10–20 zone sits inside it. */
const GROUP_SCALE_MAX = 24;
const AXIS_DAYS = [2, 9, 16, 23] as const;

export function Train30Card({
  volume,
  cells,
  loading,
  kcalLoading,
  summary,
  calendarA11y,
  onOpenCalendar,
  onLogCardio,
  fmt,
}: {
  volume: Volume30;
  cells: readonly CalendarCell[];
  loading: boolean;
  kcalLoading: boolean;
  /** "17/30 ngày · lịch 4 buổi/tuần". */
  summary: string;
  calendarA11y: string;
  /** Lịch view: opens the "days trained" sheet. */
  onOpenCalendar: () => void;
  onLogCardio: () => void;
  fmt: TrainFormat;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const [view, setViewState] = useState<Train30View>(readView);
  const setView = (v: Train30View) => {
    setViewState(v);
    kv.setString(VIEW_KEY, v);
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.head}>
        <View style={styles.headText}>
          <Text variant="headline" accessibilityRole="header">
            {t('train.calendar.title')}
          </Text>
          {loading ? (
            <Skeleton width={110} height={14} />
          ) : (
            <Text variant="footnote" color="secondary" numberOfLines={1}>
              {summary}
            </Text>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('train30.logCardioA11y')}
          onPress={() => {
            haptics.selection();
            onLogCardio();
          }}
          hitSlop={4}
          style={({ pressed }) => [styles.logCardio, { backgroundColor: colors.fill, opacity: pressed ? 0.7 : 1 }]}>
          <LineIcon name="plus" size={18} color={colors.tint} />
          <Text variant="subheadline" weight="600">
            {t('train30.logCardio')}
          </Text>
        </Pressable>
      </View>

      <SegmentedControl
        options={[
          { value: 'calendar', label: t('train30.view.calendar') },
          { value: 'volume', label: t('train30.view.volume') },
        ]}
        value={view}
        onChange={setView}
        accessibilityLabel={t('train30.viewsA11y')}
      />

      {view === 'calendar' ? (
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={calendarA11y}
          accessibilityHint={t('train.tile.hint')}
          onPress={onOpenCalendar}>
          <HeatCalendarBody cells={cells} loading={loading} />
        </PressScale>
      ) : (
        <VolumeView volume={volume} loading={loading} kcalLoading={kcalLoading} fmt={fmt} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Khối lượng

function VolumeView({ volume, loading, kcalLoading, fmt }: { volume: Volume30; loading: boolean; kcalLoading: boolean; fmt: TrainFormat }) {
  const { t } = useTranslation(['workout', 'health']);
  const { colors } = useTheme();
  const [metric, setMetric] = useState<VolumeMetric>('sets');
  const days = volume.days;
  const lastActive = activeDayIndexes(days).at(-1);
  const [picked, setPicked] = useState<{ date: string } | null>(null);
  const pickedIndex = picked ? days.findIndex((d) => d.date === picked.date) : -1;
  const sel = pickedIndex >= 0 ? pickedIndex : (lastActive ?? days.length - 1);
  const select = (i: number) => {
    const d = days[i];
    if (d) setPicked({ date: d.date });
  };

  if (loading || (metric === 'kcal' && kcalLoading)) {
    return (
      <View style={styles.volume}>
        <MetricChips metric={metric} onChange={setMetric} />
        <SkeletonText variant="footnote" lines={2} />
        <Skeleton height={40} width="50%" />
        <Skeleton height={CHART_H} radius={radii.field} />
      </View>
    );
  }

  const cur = volume.current;
  const prev = volume.previous;
  const total = metricTotal(cur, metric);
  const prevTotal = metricTotal(prev, metric);
  const change = volume.change[metric];
  const per = volume.perSession[metric];
  const kcalUnknown = metric === 'kcal' && total === null;
  const decimals = metric === 'sets' || metric === 'exercises' ? 1 : 0;
  const num = (v: number) => fmt.f.num(v, 0);
  const valueText = (v: number | null, digits = 0) => (v === null ? '–' : t(`train30.value.${metric}`, { value: fmt.f.num(v, digits) }));
  const totalText = total === null ? '–' : metric === 'kcal' ? `~${num(total)}` : num(total);
  const dm = fmt.dm;
  const dayLabel = (date: string) => `${t(`weekdayShort.${time.isoWeekday(date)}` as 'weekdayShort.1')} ${dm(date)}`;

  const caption = kcalUnknown
    ? t('train30.kcalUnknown')
    : metric === 'minutes'
      ? t('train30.caption.minutes', { gym: num(cur.gymMinutes), cardio: num(cur.cardioMinutes) })
      : t(`train30.caption.${metric}`);
  const prevLine =
    prevTotal !== null && prevTotal > 0
      ? t('train30.prevLine', { value: num(prevTotal), unit: t(`train30.unitPlain.${metric}`), from: dm(volume.prevFrom), to: dm(volume.prevTo) })
      : t('train30.prevNone', { from: dm(volume.prevFrom), to: dm(volume.prevTo) });

  const sessionsSub = [
    t('train30.sessionsSub', { gym: num(cur.gymDays), cardio: num(cur.cardioSessions) }),
    volume.missed > 0 ? t('train30.sessionsMissed', { count: volume.missed }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const avgLabel = metric === 'sets' || metric === 'exercises' ? t('train30.avgGym') : t('train30.avgAll');
  const avgText = valueText(per.avg, decimals);
  const tilde = metric === 'kcal' ? '~' : '';
  const avgSub =
    metric === 'sets' || metric === 'exercises'
      ? per.max !== null && per.min !== null
        ? t('train30.spread', { max: num(per.max), min: num(per.min) })
        : ''
      : per.gymAvg !== null || per.cardioAvg !== null
        ? t('train30.split', {
            gym: per.gymAvg === null ? '–' : `${tilde}${num(per.gymAvg)}`,
            cardio: per.cardioAvg === null ? '–' : `${tilde}${num(per.cardioAvg)}`,
          })
        : '';

  // Bars: weights at the bottom, cardio on top; the scale also fits the average line.
  const totals = days.map((d) => {
    const p = metricParts(d, metric);
    return p.gym + p.cardio;
  });
  const max = Math.max(1, per.avg ?? 0, ...totals);
  const scale = (v: number) => Math.max(3, Math.round((v / max) * PLOT_H));
  const avgTop = per.avg !== null && per.avg > 0 ? CHART_H - 1 - Math.round((per.avg / max) * PLOT_H) : null;
  const noSets = metric === 'sets' || metric === 'exercises';
  const unit = t(`train30.unit.${metric}`);

  const barWhat = (d: VolumeDay): string => {
    const p = metricParts(d, metric);
    if (d.gym || d.cardio) {
      if (noSets && !d.gym) return `${readoutLabel(d)}, ${t('train30.readout.noSets')}`;
      return `${readoutLabel(d)}, ${fmt.f.num(p.gym + p.cardio, 0)} ${unit}`;
    }
    if (d.kind === 'missed') return t('train30.readout.missed');
    if (d.kind === 'today') return `${t('train30.readout.today')}, ${t('train30.readout.todayLine')}`;
    return t('train30.readout.rest');
  };

  function readoutLabel(d: VolumeDay): string {
    const cardio = d.cardioActivities.map((a) => t(`health:activity.${a}`)).join(', ');
    const km = d.cardioDistanceM > 0 ? ` ${t('train30.readout.km', { value: fmt.f.num(d.cardioDistanceM / 1000, 1) })}` : '';
    if (d.gym) {
      const gym = d.groups.length ? d.groups.map((g) => t(`train30.group.${g}`)).join(' · ') : t('train30.readout.gym');
      return d.cardio ? `${gym} + ${cardio}` : gym;
    }
    return `${cardio}${km}`;
  }

  const day = days[sel]!;
  const readout = (() => {
    const date = dayLabel(day.date);
    if (!day.gym && !day.cardio) {
      if (day.kind === 'missed') return { title: t('train30.readout.title', { date, label: t('train30.readout.missed') }), parts: [{ text: t('train30.readout.missedLine'), on: false }], dot: 'missed' as const };
      if (day.kind === 'today') return { title: t('train30.readout.title', { date, label: t('train30.readout.today') }), parts: [{ text: t('train30.readout.todayLine'), on: false }], dot: 'today' as const };
      return { title: t('train30.readout.title', { date, label: t('train30.readout.rest') }), parts: [{ text: t('train30.readout.restLine'), on: false }], dot: 'rest' as const };
    }
    const kcal = (day.gymKcal ?? 0) + (day.cardioKcal ?? 0);
    const kcalKnown = day.gymKcal !== null || day.cardioKcal !== null;
    const parts: { text: string; on: boolean }[] = [];
    if (day.gym) {
      parts.push({ text: t('train30.value.sets', { value: num(day.workingSets) }), on: metric === 'sets' });
      parts.push({ text: t('train30.value.exercises', { value: num(day.exercises) }), on: metric === 'exercises' });
    }
    parts.push({ text: t('train30.value.minutes', { value: num(day.gymMinutes + day.cardioMinutes) }), on: metric === 'minutes' });
    if (kcalKnown) parts.push({ text: t('train30.value.kcal', { value: num(kcal) }), on: metric === 'kcal' });
    if (!day.gym && noSets) parts.push({ text: t('train30.readout.noSets'), on: false });
    return { title: t('train30.readout.title', { date, label: readoutLabel(day) }), parts, dot: day.gym ? ('gym' as const) : ('cardio' as const) };
  })();
  const dotStyle =
    readout.dot === 'gym'
      ? { backgroundColor: colors.label }
      : readout.dot === 'cardio'
        ? { backgroundColor: colors.tint }
        : readout.dot === 'rest'
          ? { backgroundColor: colors.fill }
          : { borderWidth: 1.5, borderColor: readout.dot === 'today' ? colors.tint : colors.tertiaryLabel };

  const deltaUp = (change ?? 0) >= 0;
  const hasAny = cur.sessions > 0;

  return (
    <View style={styles.volume}>
      <MetricChips metric={metric} onChange={setMetric} />
      <Text variant="footnote" color="secondary">
        {caption}
      </Text>

      <View style={styles.totalBlock}>
        <View style={styles.totalRow}>
          <Text variant="largeTitle" style={styles.tabular}>
            {totalText}
          </Text>
          <Text variant="body" color="secondary" style={styles.flex} numberOfLines={1}>
            {unit}
          </Text>
          {change !== null && !kcalUnknown ? (
            <View style={[styles.badge, { backgroundColor: deltaUp ? colors.tintSoft : colors.fill }]}>
              <Text variant="footnote" weight="600" color={deltaUp ? 'tint' : 'label'}>
                {fmt.pct(change)}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="footnote" color="secondary">
          {prevLine}
        </Text>
      </View>

      <View style={styles.tiles}>
        <View style={[styles.tile, { backgroundColor: colors.surfaceNested }]}>
          <Text variant="caption" color="secondary">
            {t('train30.sessions')}
          </Text>
          <Text variant="title" weight="700" style={styles.tabular}>
            {num(cur.sessions)}
          </Text>
          <Text variant="caption" color="secondary" numberOfLines={2}>
            {sessionsSub}
          </Text>
        </View>
        <View style={[styles.tile, { backgroundColor: colors.surfaceNested }]}>
          <Text variant="caption" color="secondary" numberOfLines={1}>
            {avgLabel}
          </Text>
          <Text variant="title" weight="700" style={styles.tabular}>
            {avgText}
          </Text>
          <Text variant="caption" color="secondary" numberOfLines={2}>
            {avgSub}
          </Text>
        </View>
      </View>

      <View style={[styles.readout, { backgroundColor: colors.surfaceNested }]}>
        <StepButton dir={-1} label={t('train30.prev')} onPress={() => select(stepActive(days, sel, -1))} />
        <View style={styles.readoutText} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${readout.title}. ${readout.parts.map((p) => p.text).join(', ')}`}>
          <View style={styles.readoutTitle}>
            <View style={[styles.dot, dotStyle]} />
            <Text variant="subheadline" weight="600" numberOfLines={1} style={styles.flexShrink}>
              {readout.title}
            </Text>
          </View>
          <Text variant="footnote" color="secondary" align="center">
            {readout.parts.map((p, i) => (
              <Text key={p.text} variant="footnote" color={p.on ? 'label' : 'secondary'} weight={p.on ? '600' : undefined}>
                {i > 0 ? ' · ' : ''}
                {p.text}
              </Text>
            ))}
          </Text>
        </View>
        <StepButton dir={1} label={t('train30.next')} onPress={() => select(stepActive(days, sel, 1))} />
      </View>

      <View style={styles.chartBlock}>
        <View
          accessibilityRole="image"
          accessibilityLabel={t('train30.chartA11y', {
            unit,
            from: dm(volume.from),
            to: dm(volume.to),
            total: `${totalText} ${unit}`,
            avg: avgText,
          })}
          style={styles.chart}>
          <View style={[styles.baseline, { backgroundColor: colors.separator }]} />
          <View style={styles.bars}>
            {days.map((d, i) => {
              const p = metricParts(d, metric);
              const on = i === sel;
              let mark: ReactNode;
              if (p.gym + p.cardio > 0) {
                mark = (
                  <View style={styles.stack}>
                    {p.cardio > 0 ? <View style={[styles.seg, { height: scale(p.cardio), backgroundColor: colors.tint }]} /> : null}
                    {p.gym > 0 ? <View style={[styles.seg, { height: scale(p.gym), backgroundColor: colors.label }]} /> : null}
                  </View>
                );
              } else if (d.cardio) {
                mark = <View style={[styles.cardioDot, { backgroundColor: colors.tint }]} />;
              } else if (d.kind === 'today' || d.kind === 'missed') {
                mark = <View style={[styles.hollow, { borderColor: d.kind === 'today' ? colors.tint : colors.tertiaryLabel }]} />;
              } else {
                mark = <View style={[styles.tick, { backgroundColor: colors.fill }]} />;
              }
              return (
                <Pressable
                  key={d.date}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={t('train30.barA11y', { date: dayLabel(d.date), what: barWhat(d) })}
                  onPress={() => select(i)}
                  style={[styles.barCol, on ? { backgroundColor: colors.fill } : null]}>
                  {mark}
                </Pressable>
              );
            })}
          </View>
          {avgTop !== null ? (
            <>
              <View pointerEvents="none" style={[styles.avgLine, { top: avgTop }]}>
                <Svg width="100%" height={2}>
                  <Line x1="0" y1="1" x2="100%" y2="1" stroke={colors.tertiaryLabel} strokeWidth={1} strokeDasharray="4 3" />
                </Svg>
              </View>
              <View pointerEvents="none" style={[styles.avgLabel, { top: Math.max(0, avgTop - 15), backgroundColor: colors.surface }]}>
                <Text variant="caption" color="secondary" style={styles.small}>
                  {t('train30.avgLine', { value: avgText })}
                </Text>
              </View>
            </>
          ) : null}
        </View>
        <View style={styles.axis} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {AXIS_DAYS.map((i) => (
            <Text
              key={i}
              variant="caption"
              color="tertiary"
              align="center"
              style={[styles.axisLabel, { left: `${((i + 0.5) / days.length) * 100}%` }]}>
              {days[i] ? dm(days[i].date) : ''}
            </Text>
          ))}
          <Text variant="caption" color="tertiary" style={[styles.small, styles.axisToday]}>
            {t('train30.todayAxis')}
          </Text>
        </View>
        <View style={styles.legend} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <LegendItem swatch={{ backgroundColor: colors.label }} label={t('train30.legend.gym')} />
          <LegendItem
            swatch={{ backgroundColor: colors.tint }}
            label={
              metric === 'sets' ? t('train30.legend.cardioNoSets') : metric === 'exercises' ? t('train30.legend.cardioNotCounted') : t('train30.legend.cardio')
            }
          />
          <LegendItem swatch={[styles.tickSwatch, { backgroundColor: colors.fill }]} label={t('train30.legend.rest')} />
          <LegendItem swatch={[styles.dashSwatch, { borderColor: colors.tertiaryLabel }]} label={t('train30.legend.avg')} />
        </View>
        {!hasAny ? (
          <Text variant="footnote" color="secondary">
            {t('train30.empty')}
          </Text>
        ) : null}
      </View>

      <View style={[styles.divider, { backgroundColor: colors.separator }]} />

      <MuscleGroups groups={volume.groups} groupedSets={volume.groupedSets} weeks={volume.weeks} fmt={fmt} />
    </View>
  );
}

function MetricChips({ metric, onChange }: { metric: VolumeMetric; onChange: (m: VolumeMetric) => void }) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('train30.metricsA11y')} style={styles.chips}>
      {VOLUME_METRICS.map((m) => {
        const on = m === metric;
        return (
          <Pressable
            key={m}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={t(`train30.metric.${m}`)}
            onPress={() => {
              if (on) return;
              haptics.selection();
              onChange(m);
            }}
            style={styles.chipHit}>
            <View
              style={[
                styles.chip,
                on ? { backgroundColor: colors.label } : { borderWidth: 1, borderColor: colors.separator },
              ]}>
              <Text variant="subheadline" weight="600" color={on ? colors.background : 'label'} numberOfLines={1}>
                {t(`train30.metric.${m}`)}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function StepButton({ dir, label, onPress }: { dir: -1 | 1; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [styles.step, { opacity: pressed ? 0.5 : 1 }]}>
      <LineIcon name={dir < 0 ? 'chevron.left' : 'chevron.right'} size={20} color="label" />
    </Pressable>
  );
}

function LegendItem({ swatch, label }: { swatch: object | object[]; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, swatch]} />
      <Text variant="caption" color="secondary">
        {label}
      </Text>
    </View>
  );
}

function MuscleGroups({ groups, groupedSets, weeks, fmt }: { groups: readonly MuscleGroupVolume[]; groupedSets: number; weeks: number; fmt: TrainFormat }) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const { min, max } = GROUP_WEEKLY_RANGE;
  const name = (g: MuscleGroupVolume) => t(`train30.group.${g.group}`);
  const list = (zone: MuscleGroupVolume['zone']) => groups.filter((g) => g.zone === zone).map(name).join(', ');
  const notes =
    groupedSets === 0
      ? [t('train30.groups.none')]
      : [
          list('in') ? t('train30.groups.noteIn', { list: list('in') }) : null,
          list('below') ? t('train30.groups.noteBelow', { list: list('below'), min }) : null,
          list('above') ? t('train30.groups.noteAbove', { list: list('above'), max }) : null,
        ].filter((x): x is string => !!x);

  return (
    <View style={styles.groups}>
      <View style={styles.groupsHead}>
        <Text variant="headline" accessibilityRole="header">
          {t('train30.groups.title')}
        </Text>
        <Text variant="caption" color="secondary">
          {t('train30.groups.sub', { sets: fmt.int(groupedSets), weeks: fmt.one(weeks), min, max })}
        </Text>
      </View>
      {groups.map((g) => {
        const inZone = g.zone === 'in';
        const value = fmt.one(g.perWeek);
        return (
          <View
            key={g.group}
            accessible
            accessibilityLabel={t('train30.groups.rowA11y', { name: name(g), value, zone: t(`train30.groups.zone.${g.zone}`) })}
            style={styles.groupRow}>
            <Text variant="subheadline" style={styles.groupName} numberOfLines={1}>
              {name(g)}
            </Text>
            <View style={[styles.track, { backgroundColor: colors.surfaceNested }]}>
              <View
                style={[
                  styles.zone,
                  { left: `${(min / GROUP_SCALE_MAX) * 100}%`, width: `${((max - min) / GROUP_SCALE_MAX) * 100}%`, backgroundColor: colors.tintSoft },
                ]}
              />
              <View
                style={[
                  styles.fill,
                  { width: `${Math.min(100, (g.perWeek / GROUP_SCALE_MAX) * 100)}%`, backgroundColor: inZone ? colors.tint : colors.secondaryLabel },
                ]}
              />
            </View>
            <Text variant="subheadline" weight="600" align="right" color={inZone ? 'tint' : 'label'} style={styles.groupValue}>
              {value}
            </Text>
          </View>
        );
      })}
      {notes.length ? (
        <Text variant="footnote" color="secondary">
          {notes.join(' ')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.group, padding: spacing.lg, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headText: { flex: 1, gap: 2 },
  logCardio: {
    minHeight: 44,
    borderRadius: 22,
    paddingLeft: 10,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  volume: { gap: spacing.md },
  chips: { flexDirection: 'row', gap: 6, marginVertical: -4 },
  chipHit: { flex: 1, minWidth: 0, height: 44, paddingVertical: 5 },
  chip: { flex: 1, borderRadius: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  totalBlock: { gap: 2 },
  totalRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  tabular: { fontVariant: ['tabular-nums'] },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  badge: { borderRadius: 12, paddingHorizontal: 9, paddingVertical: 2, alignSelf: 'center' },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, borderRadius: radii.field, paddingHorizontal: spacing.md, paddingVertical: 10, gap: 2 },
  readout: { borderRadius: radii.field, minHeight: 60, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 2 },
  readoutText: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: spacing.sm },
  readoutTitle: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chartBlock: { gap: 10 },
  chart: { height: CHART_H, position: 'relative' },
  baseline: { position: 'absolute', left: 0, right: 0, top: CHART_H - 1, height: StyleSheet.hairlineWidth },
  bars: { position: 'absolute', left: 0, right: 0, top: 0, height: CHART_H, flexDirection: 'row', gap: 2 },
  barCol: {
    flex: 1,
    minWidth: 0,
    height: CHART_H,
    borderRadius: 4,
    paddingHorizontal: 1,
    paddingBottom: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  stack: { width: '100%', gap: 1 },
  seg: { width: '100%', borderRadius: 2 },
  cardioDot: { width: 6, height: 6, borderRadius: 3, marginBottom: 1 },
  hollow: { width: '100%', height: 6, borderRadius: 2, borderWidth: 1.5 },
  tick: { width: '100%', height: 3, borderRadius: 2 },
  avgLine: { position: 'absolute', left: 0, right: 0, height: 2 },
  avgLabel: { position: 'absolute', left: 0, paddingRight: 4 },
  small: { fontSize: 11, lineHeight: 13 },
  axis: { height: 14, marginTop: -4 },
  axisLabel: { position: 'absolute', top: 0, width: 40, marginLeft: -20, fontSize: 11, lineHeight: 14 },
  axisToday: { position: 'absolute', top: 0, right: 0, lineHeight: 14 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  tickSwatch: { height: 3, borderRadius: 2 },
  dashSwatch: { width: 14, height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderRadius: 0 },
  divider: { height: StyleSheet.hairlineWidth },
  groups: { gap: 10 },
  groupsHead: { gap: 2 },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 24 },
  groupName: { width: 92 },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', position: 'relative' },
  zone: { position: 'absolute', top: 0, bottom: 0 },
  fill: { position: 'absolute', top: 1, bottom: 1, left: 0, borderRadius: 3 },
  groupValue: { width: 40, fontVariant: ['tabular-nums'] },
});
