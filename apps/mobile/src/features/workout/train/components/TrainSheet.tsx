/**
 * Detail sheets of the Train tab v2 (WRK-25 FR-3): big rolling number + change, one sentence,
 * a chart, a 3–4 row summary and a note with a link. Rendered only while a sheet is open.
 */
import { health } from '@aurafit/core';
import type { Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCatalogNames } from '@/features/workout/catalog';
import { FadeIn, RollingNumber, Text, radii, spacing, useTheme } from '@/ui';

import type { TrainFormat } from '../format';
import { BAR_WEEKS, pctChange, type TrainStats, type WeightStats } from '../stats';
import { SheetBars, SheetLine } from './Charts';
import type { SheetKind } from './StatGrid';

interface Row {
  k: string;
  sub?: string;
  v: string;
}

interface SheetSchedule {
  weekdays: readonly number[];
  daysPerWeek: number | null;
  rotation: boolean;
  dates: ReadonlySet<string>;
}

/** Sheet title (also the dialog's accessible name). */
export function useSheetTitle(kind: SheetKind | null): string {
  const { t } = useTranslation('workout');
  return kind ? t(`train.sheet.${kind}.title`) : '';
}

export function TrainSheetBody({
  kind,
  stats,
  weight,
  schedule,
  fmt,
  onNavigate,
}: {
  kind: SheetKind;
  stats: TrainStats;
  weight: WeightStats | null;
  schedule: SheetSchedule;
  fmt: TrainFormat;
  /** Closes the sheet, then opens the route. */
  onNavigate: (href: Href) => void;
}) {
  const { t } = useTranslation(['workout', 'health']);
  const { colors } = useTheme();
  const names = useCatalogNames();
  const cur = stats.current;
  const prev = stats.previous;
  const bars = stats.weeks.slice(-BAR_WEEKS);
  const weekLabel = (w: { week: string; current: boolean }) => fmt.week(w.week, w.current);
  const barColor = (current: boolean) => (current ? colors.tertiaryLabel : colors.label);
  const lineAxis = (): [string, string, string] => [
    fmt.dm(stats.weeks[0]?.week ?? stats.from),
    fmt.dm(stats.weeks[Math.floor(stats.weeks.length / 2)]?.week ?? stats.from),
    t('train.sheet.thisWeek'),
  ];
  const delta = (c: number | null, p: number | null) => {
    const d = pctChange(c, p);
    return d === null ? { delta: null, up: false } : { delta: fmt.pct(d), up: d > 0 };
  };
  const prevRow = (hasPrev: boolean, sub: string, v: string): Row[] =>
    hasPrev ? [{ k: t('train.sheet.prev'), sub, v }] : [];
  const sessions = (count: number) => t('train.sheet.sessions', { count });

  switch (kind) {
    case 'workouts': {
      const cardioNames = stats.energy.cardio.map((c) => `${t(`health:activity.${c.activity}`)} × ${fmt.int(c.count)}`).join(' · ');
      const scheduleSub = schedule.weekdays.length
        ? schedule.weekdays.map((d) => t(`weekdayShort.${d as 1 | 2 | 3 | 4 | 5 | 6 | 7}`)).join(', ')
        : schedule.rotation
          ? t('train.sheet.workouts.rotation')
          : t('train.sheet.workouts.noProgram');
      const rows: Row[] = [
        {
          k: t('train.sheet.workouts.schedule'),
          sub: scheduleSub,
          v: schedule.daysPerWeek ? t('train.sheet.workouts.perWeek', { count: schedule.daysPerWeek }) : '–',
        },
        ...(schedule.dates.size > 0
          ? [
              {
                k: t('train.sheet.workouts.missed'),
                sub: stats.missed.last
                  ? t('train.sheet.workouts.missedLast', { date: fmt.dm(stats.missed.last) })
                  : t('train.sheet.workouts.missedNone'),
                v: sessions(stats.missed.count),
              },
            ]
          : []),
        { k: t('train.sheet.workouts.cardio'), sub: cardioNames || undefined, v: sessions(cur.cardioSessions) },
        ...prevRow(
          prev.trainingDays > 0,
          t('train.sheet.days', { count: prev.trainingDays }),
          t('train.sheet.daysDelta', { value: fmt.signed(cur.trainingDays - prev.trainingDays) })
        ),
      ];
      return (
        <SheetLayout
          big={fmt.int(cur.trainingDays)}
          {...delta(cur.trainingDays, prev.trainingDays)}
          unit={t('train.sheet.workouts.unit')}
          text={
            stats.missed.count > 0
              ? t('train.sheet.workouts.textMissed', { gym: cur.gymSessions, cardio: cur.cardioSessions, missed: stats.missed.count })
              : t('train.sheet.workouts.text', { gym: cur.gymSessions, cardio: cur.cardioSessions })
          }
          chartTitle={t('train.sheet.workouts.chart')}
          chartNote={t('train.sheet.notFinished')}
          chart={
            <SheetBars
              bars={bars.map((w) => ({ key: w.week, value: w.trainingDays, top: fmt.int(w.trainingDays), label: weekLabel(w), color: barColor(w.current) }))}
              accessibilityLabel={bars.map((w) => `${weekLabel(w)}: ${fmt.int(w.trainingDays)}`).join(', ')}
            />
          }
          rows={rows}
          note={schedule.dates.size > 0 ? t('train.sheet.workouts.note') : undefined}
        />
      );
    }

    case 'sets': {
      const diff = cur.workingSets - prev.workingSets;
      const rows: Row[] = [
        ...(stats.avgRir !== null
          ? [
              {
                k: t('train.sheet.sets.rir'),
                sub: t('train.sheet.sets.rirSub', { value: fmt.one(stats.avgRir) }),
                v: t('train.sheet.sets.rirValue', { value: fmt.one(stats.avgRir) }),
              },
            ]
          : []),
        ...(stats.muscles.most
          ? [
              {
                k: t('train.sheet.sets.most'),
                sub: names.muscle(stats.muscles.most.muscle),
                v: t('train.sheet.sets.perWeek', { value: fmt.one(stats.muscles.most.perWeek) }),
              },
            ]
          : []),
        ...(stats.muscles.least
          ? [
              {
                k: t('train.sheet.sets.least'),
                sub: t('train.sheet.sets.leastSub', {
                  muscle: names.muscle(stats.muscles.least.muscle),
                  min: fmt.int(stats.muscles.least.targetMin),
                }),
                v: t('train.sheet.sets.perWeek', { value: fmt.one(stats.muscles.least.perWeek) }),
              },
            ]
          : []),
        ...prevRow(prev.workingSets > 0, t('train.sheet.sets.count', { value: fmt.int(prev.workingSets) }), fmt.signed(diff)),
      ];
      return (
        <SheetLayout
          big={fmt.int(cur.workingSets)}
          {...delta(cur.workingSets, prev.workingSets)}
          unit={t('train.sheet.sets.unit')}
          text={
            cur.gymSessions > 0
              ? t('train.sheet.sets.text', { perSession: fmt.int(cur.workingSets / cur.gymSessions) })
              : t('train.sheet.sets.textNoSession')
          }
          chartTitle={t('train.sheet.sets.chart')}
          chartNote={t('train.sheet.notFinished')}
          chart={
            <SheetBars
              bars={bars.map((w) => ({ key: w.week, value: w.workingSets, top: fmt.int(w.workingSets), label: weekLabel(w), color: barColor(w.current) }))}
              accessibilityLabel={bars.map((w) => `${weekLabel(w)}: ${fmt.int(w.workingSets)}`).join(', ')}
            />
          }
          rows={rows}
          note={t('train.sheet.sets.note')}
          link={{ label: t('train.sheet.sets.link'), onPress: () => onNavigate('/recovery/volume') }}
        />
      );
    }

    case 'volume': {
      const tonnes = (kg: number) => t('report.tonnes', { value: fmt.tonnes(kg) });
      const best = stats.weeks.reduce((a, w) => (w.tonnageKg > a.tonnageKg ? w : a), stats.weeks[0]!);
      const week = stats.weeks[stats.weeks.length - 1]!;
      const h = stats.heaviest;
      const text = [
        cur.gymSessions > 0 ? t('train.sheet.volume.text', { perSession: fmt.tonnes(cur.tonnageKg / cur.gymSessions) }) : null,
        h
          ? t('train.sheet.volume.heaviest', {
              exercise: names.exerciseEn(h.slug),
              load: fmt.kg(h.loadKg),
              reps: fmt.int(h.reps),
              date: fmt.dm(h.date),
            })
          : null,
      ]
        .filter(Boolean)
        .join(' ');
      const rows: Row[] = [
        ...(cur.gymSessions > 0
          ? [
              {
                k: t('train.sheet.volume.perSession'),
                sub: t('train.sheet.volume.perSessionSub', { count: cur.gymSessions }),
                v: tonnes(cur.tonnageKg / cur.gymSessions),
              },
            ]
          : []),
        ...(best.tonnageKg > 0
          ? [
              {
                k: t('train.sheet.volume.bestWeek'),
                sub: t('train.sheet.volume.bestWeekSub', { date: fmt.dm(best.week), count: best.gymSessions }),
                v: tonnes(best.tonnageKg),
              },
            ]
          : []),
        { k: t('train.sheet.thisWeek'), sub: sessions(week.gymSessions), v: tonnes(week.tonnageKg) },
        ...prevRow(prev.tonnageKg > 0, tonnes(prev.tonnageKg), `${fmt.signed((cur.tonnageKg - prev.tonnageKg) / 1000, 1)}`),
      ];
      return (
        <SheetLayout
          big={fmt.tonnes(cur.tonnageKg)}
          {...delta(cur.tonnageKg, prev.tonnageKg)}
          unit={t('train.sheet.volume.unit')}
          text={text || undefined}
          chartTitle={t('train.sheet.volume.chart')}
          chartNote={t('train.sheet.volume.chartNote')}
          chart={
            <SheetLine
              values={stats.weeks.map((w) => w.tonnageKg / 1000)}
              axis={lineAxis()}
              highlight={(v) => t('report.tonnes', { value: fmt.one(v) })}
              accessibilityLabel={stats.weeks.map((w) => `${weekLabel(w)}: ${tonnes(w.tonnageKg)}`).join(', ')}
            />
          }
          rows={rows}
          note={t('train.sheet.volume.note')}
          link={{ label: t('train.sheet.volume.link'), onPress: () => onNavigate('/progress/strength') }}
        />
      );
    }

    case 'hours': {
      const total = cur.gymMinutes + cur.cardioMinutes;
      const prevTotal = prev.gymMinutes + prev.cardioMinutes;
      const hoursValue = (min: number) => t('train.sheet.hours.value', { value: fmt.hours(min) });
      const rows: Row[] = [
        ...(stats.longestGym
          ? [
              {
                k: t('train.sheet.hours.longest'),
                sub: fmt.dm(stats.longestGym.date),
                v: t('train.sheet.hours.minutes', { value: fmt.int(stats.longestGym.minutes) }),
              },
            ]
          : []),
        { k: t('train.sheet.hours.gym'), sub: sessions(cur.gymSessions), v: hoursValue(cur.gymMinutes) },
        { k: t('train.sheet.hours.cardio'), sub: sessions(cur.cardioSessions), v: hoursValue(cur.cardioMinutes) },
        ...prevRow(prevTotal > 0, hoursValue(prevTotal), fmt.signed((total - prevTotal) / 60, 1)),
      ];
      return (
        <SheetLayout
          big={fmt.hours(total)}
          {...delta(total, prevTotal)}
          unit={t('train.sheet.hours.unit')}
          text={
            cur.gymSessions > 0
              ? t('train.sheet.hours.text', { min: fmt.int(cur.gymMinutes / cur.gymSessions), cardio: fmt.hours(cur.cardioMinutes) })
              : t('train.sheet.hours.textNoGym', { cardio: fmt.hours(cur.cardioMinutes) })
          }
          chartTitle={t('train.sheet.hours.chart')}
          chartNote={t('train.sheet.hours.chartNote')}
          chart={
            <SheetBars
              bars={bars.map((w) => ({ key: w.week, value: w.minutes, top: fmt.hours(w.minutes), label: weekLabel(w), color: barColor(w.current) }))}
              accessibilityLabel={bars.map((w) => `${weekLabel(w)}: ${hoursValue(w.minutes)}`).join(', ')}
            />
          }
          rows={rows}
          note={t('train.sheet.hours.note')}
        />
      );
    }

    case 'kcal': {
      const link = { label: t('train.sheet.kcal.link'), onPress: () => onNavigate('/health/cardio') };
      if (cur.kcal === null) {
        return <SheetLayout big="–" unit={t('train.sheet.kcal.unit')} text={t('train.sheet.kcal.missing')} rows={[]} note={t('train.sheet.kcal.note')} link={link} />;
      }
      const avg = (kcal: number | null, count: number) => (kcal === null || count === 0 ? '–' : fmt.int(kcal / count));
      const methods = (Object.entries(stats.energy.methods) as [health.SessionEnergyMethod, number][])
        .filter(([, n]) => n > 0)
        .map(([m, n]) => t('train.sheet.kcal.methodCount', { n: fmt.int(n), method: t(`train.sheet.kcal.method.${m}`) }));
      const rows: Row[] = [
        ...(stats.energy.gym.count > 0
          ? [
              {
                k: t('train.sheet.kcal.gym'),
                sub: t('train.sheet.kcal.gymSub'),
                v: t('train.sheet.kcal.times', { n: fmt.int(stats.energy.gym.count), kcal: avg(stats.energy.gym.kcal, stats.energy.gym.count) }),
              },
            ]
          : []),
        ...stats.energy.cardio.slice(0, 3).map((c) => ({
          k: t(`health:activity.${c.activity}`),
          sub: c.method ? t(`train.sheet.kcal.method.${c.method}`) : undefined,
          v: t('train.sheet.kcal.times', { n: fmt.int(c.count), kcal: avg(c.kcal, c.count) }),
        })),
        ...(methods.length ? [{ k: t('train.sheet.kcal.source'), sub: methods.join(' · '), v: '' }] : []),
      ];
      const bonus = stats.bonus;
      const days = stats.days;
      const mid = days[Math.floor(days.length / 2)];
      return (
        <SheetLayout
          big={fmt.int(cur.kcal)}
          {...delta(cur.kcal, prev.kcal)}
          unit={t('train.sheet.kcal.unit')}
          text={[
            t('train.sheet.kcal.text'),
            !bonus.known
              ? t('train.sheet.kcal.bonusUnknown')
              : bonus.days > 0
                ? t('train.sheet.kcal.bonus', { count: bonus.days, kcal: fmt.int(bonus.totalKcal) })
                : t('train.sheet.kcal.bonusNone'),
          ].join(' ')}
          chartTitle={t('train.sheet.kcal.chart')}
          chartNote={bonus.known ? t('train.sheet.kcal.chartNote') : undefined}
          chart={
            <SheetBars
              bars={days.map((d) => ({
                key: d.date,
                value: d.kcal ?? 0,
                color: (d.bonusKcal ?? 0) > 0 ? colors.tint : colors.tertiaryLabel,
              }))}
              gap={3}
              radius={3}
              axis={[fmt.dm(days[0]?.date ?? stats.from), fmt.dm(mid?.date ?? stats.from), t('train.calendar.today')]}
              accessibilityLabel={days
                .filter((d) => (d.kcal ?? 0) > 0)
                .map((d) => `${fmt.dm(d.date)}: ${fmt.int(d.kcal ?? 0)}${(d.bonusKcal ?? 0) > 0 ? ` (+${fmt.int(d.bonusKcal ?? 0)})` : ''}`)
                .join(', ')}
            />
          }
          rows={rows}
          note={t('train.sheet.kcal.note')}
          link={link}
        />
      );
    }

    case 'top': {
      const top = stats.lifts.top;
      if (!top) {
        return <SheetLayout big="–" unit={t('train.tile.topNone')} text={t('train.sheet.top.empty')} rows={[]} note={t('train.sheet.top.note')} />;
      }
      const exercise = names.exerciseEn(top.slug);
      const rows: Row[] = stats.lifts.others.map((l) => ({
        k: names.exerciseEn(l.slug),
        sub: `${fmt.kg(l.loadKg)} × ${fmt.int(l.reps)}`,
        v: `~${fmt.kg(l.oneRmKg, 0)}${l.deltaKg !== null ? ` · ${fmt.signed(l.deltaKg, 1)}` : ''}`,
      }));
      return (
        <SheetLayout
          big={`~${fmt.int(top.oneRmKg)}`}
          delta={top.deltaKg !== null ? fmt.kgDelta(top.deltaKg) : null}
          up={(top.deltaKg ?? 0) > 0}
          unit={t('train.sheet.top.unit', { exercise })}
          text={t('train.sheet.top.text', { load: fmt.kg(top.loadKg), reps: fmt.int(top.reps), date: fmt.dm(top.date) })}
          chartTitle={t('train.sheet.top.chart', { exercise })}
          chartNote={t('train.sheet.top.chartNote')}
          chart={
            <SheetLine
              values={stats.lifts.weekly.map((w) => w.oneRmKg)}
              axis={lineAxis()}
              highlight={(v) => fmt.kg(v, 0)}
              accessibilityLabel={stats.lifts.weekly
                .filter((w) => w.oneRmKg !== null)
                .map((w) => `${fmt.dm(w.week)}: ${fmt.kg(w.oneRmKg ?? 0, 0)}`)
                .join(', ')}
            />
          }
          rows={rows}
          note={t('train.sheet.top.note')}
          link={{
            label: t('train.sheet.top.link'),
            onPress: () => onNavigate({ pathname: '/exercises/[slug]', params: { slug: top.slug, tab: 'history' } }),
          }}
        />
      );
    }

    case 'weight': {
      const link = { label: t('train.sheet.weight.link'), onPress: () => onNavigate('/health/log') };
      if (!weight) {
        return <SheetLayout big="–" unit={t('train.sheet.weight.unit')} text={t('train.sheet.weight.empty')} rows={[]} link={link} />;
      }
      const towardGoal =
        weight.deltaKg !== null && weight.targetKg !== null && Math.sign(weight.deltaKg) === Math.sign(weight.targetKg - weight.trendKg);
      const mid = weight.points[Math.floor(weight.points.length / 2)];
      const rows: Row[] = [
        ...(weight.targetKg !== null && weight.leftKg !== null
          ? [{ k: t('train.sheet.weight.left'), sub: fmt.kg(weight.targetKg), v: fmt.kg(weight.leftKg) }]
          : []),
        { k: t('train.sheet.weight.days'), sub: t('train.sheet.weight.daysSub'), v: `${fmt.int(weight.weighInDays)}/30` },
        ...(weight.rateKgPerWeek !== null
          ? [
              {
                k: t('train.sheet.weight.rateRow'),
                sub: t('train.sheet.weight.rateSub'),
                v: t('train.sheet.weight.rateValue', { value: fmt.signed(weight.rateKgPerWeek, 2) }),
              },
            ]
          : []),
      ];
      return (
        <SheetLayout
          big={fmt.one(weight.trendKg)}
          delta={weight.deltaKg !== null ? fmt.kgDelta(weight.deltaKg) : null}
          up={towardGoal}
          unit={t('train.sheet.weight.unit')}
          text={[
            weight.targetKg !== null ? t('train.sheet.weight.goal', { target: fmt.one(weight.targetKg) }) : null,
            weight.rateKgPerWeek !== null
              ? t('train.sheet.weight.rate', { rate: fmt.signed(weight.rateKgPerWeek, 2) })
              : t('train.sheet.weight.noRate'),
          ]
            .filter(Boolean)
            .join(' ')}
          chartTitle={t('train.sheet.weight.chart')}
          chartNote={t('train.sheet.weight.chartNote')}
          chart={
            weight.points.length > 1 ? (
              <SheetLine
                values={weight.points.map((p) => p.trendKg)}
                color={colors.tint}
                dots={false}
                axis={[fmt.dm(weight.points[0]!.date), fmt.dm(mid?.date ?? weight.points[0]!.date), t('train.calendar.today')]}
                accessibilityLabel={`${fmt.kg(weight.points[0]!.trendKg)} → ${fmt.kg(weight.trendKg)}`}
              />
            ) : undefined
          }
          rows={rows}
          note={t('train.sheet.weight.note')}
          link={link}
        />
      );
    }
  }
}

function SheetLayout({
  big,
  delta,
  up,
  unit,
  text,
  chartTitle,
  chartNote,
  chart,
  rows,
  note,
  link,
}: {
  big: string;
  delta?: string | null;
  up?: boolean;
  unit: string;
  text?: string;
  chartTitle?: string;
  chartNote?: string;
  chart?: React.ReactNode;
  rows: readonly Row[];
  note?: string;
  link?: { label: string; onPress: () => void };
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  return (
    <>
      <FadeIn delay={120} style={styles.head}>
        <Text variant="caption" color="secondary" style={styles.eyebrow}>
          {t('train.sheet.eyebrow')}
        </Text>
        <View style={styles.bigRow}>
          <RollingNumber value={big} variant="metricLarge" delay={280} accessibilityLabel={`${big} ${unit}`} />
          {delta ? (
            <View style={[styles.badge, { backgroundColor: up ? colors.tintSoft : colors.fill }]}>
              <Text variant="footnote" weight="600" color={up ? 'tint' : 'secondary'}>
                {delta}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="headline">{unit}</Text>
      </FadeIn>
      {text ? (
        <FadeIn delay={200}>
          <Text variant="subheadline" color="secondary">
            {text}
          </Text>
        </FadeIn>
      ) : null}
      {chart ? (
        <FadeIn delay={260} style={[styles.chartBox, { backgroundColor: colors.surfaceNested }]}>
          <View style={styles.chartHead}>
            <Text variant="footnote" weight="600" style={styles.flex} numberOfLines={1}>
              {chartTitle}
            </Text>
            {chartNote ? (
              <Text variant="caption" color="secondary" numberOfLines={1} style={styles.chartNote}>
                {chartNote}
              </Text>
            ) : null}
          </View>
          {chart}
        </FadeIn>
      ) : null}
      {rows.length > 0 ? (
        <FadeIn delay={320}>
          <Text variant="caption" color="secondary" accessibilityRole="header" style={styles.eyebrow}>
            {t('train.sheet.summary')}
          </Text>
          {rows.map((r) => (
            <View
              key={r.k}
              accessible
              accessibilityLabel={[r.k, r.sub, r.v].filter(Boolean).join(', ')}
              style={[styles.row, { borderTopColor: colors.separator }]}>
              <View style={styles.flex}>
                <Text variant="subheadline">{r.k}</Text>
                {r.sub ? (
                  <Text variant="caption" color="secondary">
                    {r.sub}
                  </Text>
                ) : null}
              </View>
              {r.v ? (
                <Text variant="headline" align="right" style={styles.rowValue}>
                  {r.v}
                </Text>
              ) : null}
            </View>
          ))}
        </FadeIn>
      ) : null}
      {note || link ? (
        <FadeIn delay={420} style={styles.noteBox}>
          {note ? (
            <Text variant="caption" color="secondary">
              {note}
            </Text>
          ) : null}
          {link ? (
            <Pressable
              accessibilityRole="link"
              onPress={link.onPress}
              style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}>
              <Text variant="footnote" weight="600" color="tint">
                {link.label} ›
              </Text>
            </Pressable>
          ) : null}
        </FadeIn>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { gap: 2 },
  eyebrow: { textTransform: 'uppercase', letterSpacing: 0.5 },
  bigRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  badge: { borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 4 },
  chartBox: { borderRadius: radii.inner + 4, padding: spacing.md, gap: spacing.sm },
  chartHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chartNote: { flexShrink: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowValue: { maxWidth: '50%' },
  noteBox: { gap: 2 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
