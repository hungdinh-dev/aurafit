/** Sections of the weekly report (WRK-44, boards BT1, BT1c). Read-only: nothing here changes the program. */
import { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatShortDate } from '@/features/workout/format';
import { Card, GroupedList, MIN_TOUCH, SymbolIcon, Text, spacing, useTheme, type ThemeColors } from '@/ui';

import { useReportFormat } from '../reportFormat';

/** Under this share of the planned sets a day is drawn in the warning colour. */
const DONE_SHARE = 0.75;
/** Right end of the muscle bars, in sets a week. */
const BAR_MAX = 24;

type Format = ReturnType<typeof useReportFormat>;

export function SectionHead({ title, note }: { title: string; note?: string }) {
  return (
    <View style={styles.head}>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      {note ? (
        <Text variant="footnote" color="secondary">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

export function WeekTotals({ report, loads }: { report: workout.WeekReport; loads: workout.WeekLoads | null }) {
  const f = useReportFormat();
  const { t } = f;
  const { colors } = useTheme();
  const { totals, previous, planned } = report;
  const compare = previous.sessions > 0;
  const diff = (now: number, before: number, show: (v: number) => string) => {
    if (!compare) return null;
    const d = Math.round((now - before) * 10) / 10;
    return { up: d > 0, text: `${d > 0 ? '+' : d < 0 ? '−' : '±'}${show(Math.abs(d))}` };
  };
  const count = (v: number) => f.num(v, 0);
  const tiles = [
    {
      key: 'sessions',
      value: count(totals.sessions),
      label: planned ? t('weekReport.tile.sessionsPlan', { count: planned.sessions }) : t('weekReport.tile.sessions'),
      delta: diff(totals.sessions, previous.sessions, count),
    },
    {
      key: 'sets',
      value: count(totals.sets),
      label: planned ? t('weekReport.tile.setsPlan', { count: planned.sets }) : t('weekReport.tile.sets'),
      delta: diff(totals.sets, previous.sets, count),
    },
    {
      key: 'tonnage',
      value: f.mf.tonnage(totals.tonnageKg),
      label: t('weekReport.tile.tonnage'),
      delta: diff(totals.tonnageKg, previous.tonnageKg, f.mf.tonnage),
    },
    {
      key: 'time',
      value: f.duration(totals.minutes),
      label: t('weekReport.tile.time'),
      delta: { up: false, text: t('weekReport.tile.average', { count: Math.round(totals.minutes / Math.max(1, totals.sessions)) }) },
    },
  ];
  const short = workout
    .shortDays(report, 0.5)
    .flatMap((d) => (d.name ? [d.name] : []))
    .slice(0, 2);
  const up = loads?.changes.filter((e) => e.now.metric === 'load' && (e.delta ?? 0) > 0).length ?? 0;
  const parts = [
    up ? t('weekReport.loads.up', { count: up }) : null,
    loads?.fresh.length ? t('weekReport.fresh.count', { count: loads.fresh.length }) : null,
  ].filter(Boolean);
  return (
    <Card style={styles.card}>
      <View style={styles.tiles}>
        {tiles.map((s) => (
          <View key={s.key} style={styles.tile} accessible accessibilityLabel={[s.value, s.label, s.delta?.text].filter(Boolean).join(', ')}>
            <Text variant="metric" numberOfLines={1} adjustsFontSizeToFit style={styles.value}>
              {s.value}
            </Text>
            <Text variant="footnote" color="secondary">
              {s.label}
            </Text>
            {s.delta ? (
              <Text variant="footnote" weight="600" color={s.delta.up ? 'success' : 'secondary'}>
                {s.delta.text}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
      <Text variant="footnote" color="secondary" style={[styles.ruled, { borderTopColor: colors.separator }]}>
        {[
          parts.length
            ? t('weekReport.exercisesWith', { count: totals.exercises, parts: parts.join(', ') })
            : t('weekReport.exercises', { count: totals.exercises }),
          planned && short.length > 0 ? t('weekReport.shortOn', { days: short.join(t('weekReport.and')) }) : null,
          compare ? t(report.running ? 'weekReport.compareRunning' : 'weekReport.compare') : null,
        ]
          .filter(Boolean)
          .join(' ')}
      </Text>
    </Card>
  );
}

export function WeekDays({ report }: { report: workout.WeekReport }) {
  const f = useReportFormat();
  const { t } = f;
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <SectionHead title={t('weekReport.days.title')} note={report.planned ? t('weekReport.days.note') : undefined} />
      <GroupedList>
        {report.days.map((d) => {
          const share = d.plannedSets ? d.sets / d.plannedSets : null;
          const name = d.name ?? t('weekReport.days.free');
          const sub = d.sessionId
            ? [
                t('units.minutes', { count: d.minutes }),
                d.tonnageKg > 0 ? f.mf.tonnage(d.tonnageKg) : null,
                d.plannedSets && d.exercises === 1 ? t('weekReport.days.one') : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : t('weekReport.days.missed');
          const sets = d.plannedSets ? `${d.sets} / ${d.plannedSets}` : t('weekReport.sets', { count: d.sets, formattedCount: f.num(d.sets, 0) });
          const content = (
            <>
              <View style={styles.date}>
                {d.date ? (
                  <>
                    <Text variant="caption" color="secondary">
                      {t(`weekdayShort.${weekday(d.date)}`)}
                    </Text>
                    <Text variant="headline">{Number(d.date.slice(8))}</Text>
                  </>
                ) : (
                  <Text variant="headline" color="secondary">
                    –
                  </Text>
                )}
              </View>
              <View style={styles.rowBody}>
                <View style={styles.line}>
                  <Text variant="headline" numberOfLines={1} style={styles.flex}>
                    {name}
                  </Text>
                  <Text variant="subheadline" weight="600">
                    {sets}
                  </Text>
                </View>
                {share !== null ? (
                  <View style={[styles.track, styles.thin, { backgroundColor: colors.fill }]}>
                    <View
                      style={[styles.fill, { width: `${Math.min(1, share) * 100}%`, backgroundColor: share >= DONE_SHARE ? colors.tint : colors.warning }]}
                    />
                  </View>
                ) : null}
                <Text variant="footnote" color="secondary">
                  {sub}
                </Text>
              </View>
            </>
          );
          const a11y = [d.date ? formatShortDate(`${d.date}T00:00:00`, f.mf.fmt.language) : null, name, `${t('weekReport.setsWord')} ${sets}`, sub]
            .filter(Boolean)
            .join(', ');
          return (
            <Row
              key={d.sessionId ?? `${d.name}-${d.date}`}
              label={a11y}
              onPress={
                d.sessionId ? () => router.push({ pathname: '/workout/summary/[sessionId]', params: { sessionId: d.sessionId! } }) : undefined
              }>
              {content}
            </Row>
          );
        })}
      </GroupedList>
    </View>
  );
}

export const LEVELS: readonly workout.MuscleLevel[] = ['none', 'low', 'in', 'high'];

/** One colour per level, shared by the figure and the list. */
export function levelColor(colors: ThemeColors, level: workout.MuscleLevel): string {
  return { none: colors.tertiaryLabel, low: colors.warning, in: colors.tint, high: colors.data.carb }[level];
}

export function WeekMuscles({ report }: { report: workout.WeekReport }) {
  const f = useReportFormat();
  const { t, names } = f;
  const { colors } = useTheme();
  const one = (v: number) => f.num(v, 1);
  const gaps = new Set(report.muscles.map((m) => m.gap));
  const minorDone = report.minor.filter((m) => m.sets > 0);
  const minorNone = report.minor.filter((m) => m.sets === 0);
  const legend = [
    { key: 'direct', color: colors.tint, opacity: 1 },
    { key: 'assisting', color: colors.tint, opacity: 0.42 },
    { key: 'target', color: colors.fill, opacity: 1 },
  ] as const;
  return (
    <View style={styles.section}>
      <SectionHead title={t('weekReport.muscles.title')} note={t('weekReport.muscles.note')} />
      <View style={styles.legend}>
        {legend.map((l) => (
          <View key={l.key} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: l.color, opacity: l.opacity }]} />
            <Text variant="caption" color="secondary">
              {t(`weekReport.muscles.legend.${l.key}`)}
            </Text>
          </View>
        ))}
      </View>
      {gaps.has('not_done') || gaps.has('plan_low') || gaps.has('plan_none') ? (
        <Text variant="footnote" color="secondary">
          {(['not_done', 'plan_low', 'plan_none'] as const)
            .filter((g) => gaps.has(g))
            .map((g) => t(`weekReport.gapNote.${g}`))
            .join(' ')}
        </Text>
      ) : null}
      {LEVELS.map((level) => {
        const rows = report.muscles.filter((m) => m.level === level).sort((a, b) => (level === 'low' ? a.sets - b.sets : b.sets - a.sets));
        if (rows.length === 0) return null;
        return (
          <GroupedList key={level}>
            <View style={styles.level}>
              <View style={[styles.dot, { backgroundColor: levelColor(colors, level) }]} />
              <Text variant="subheadline" weight="600" style={styles.flex} accessibilityRole="header">
                {t(`weekReport.level.${level}`)}
              </Text>
              <Text variant="footnote" color="secondary">
                {t('weekReport.muscles.count', { count: rows.length })}
              </Text>
            </View>
            {rows.map((m) => {
              const parts =
                m.sets === 0
                  ? t('weekReport.muscles.nothing')
                  : m.assisting > 0
                    ? t('weekReport.muscles.split', { direct: one(m.direct), assisting: one(m.assisting) })
                    : t('weekReport.muscles.direct', { direct: one(m.direct) });
              const sub = [parts, m.planned !== null ? t('weekReport.muscles.plan', { sets: one(m.planned) }) : null].filter(Boolean).join(' · ');
              const gap = m.gap ? t(`weekReport.gap.${m.gap}`) : null;
              const name = names.muscle(m.muscle);
              return (
                <Row
                  key={m.muscle}
                  label={[name, t('weekReport.sets', { count: m.sets, formattedCount: one(m.sets) }), sub, gap].filter(Boolean).join(', ')}
                  onPress={() => router.push({ pathname: '/progress/muscle', params: { m: m.muscle } })}>
                  <View style={styles.rowBody}>
                    <View style={styles.line}>
                      <Text variant="body" style={styles.flex}>
                        {name}
                      </Text>
                      {gap ? (
                        <Text variant="caption" weight="600" color={m.gap === 'not_done' ? 'secondary' : 'warning'}>
                          {gap}
                        </Text>
                      ) : null}
                      <Text variant="headline" align="right" style={styles.count}>
                        {one(m.sets)}
                      </Text>
                    </View>
                    <MuscleBar muscle={m} colors={colors} />
                    <Text variant="footnote" color="secondary">
                      {sub}
                    </Text>
                  </View>
                </Row>
              );
            })}
          </GroupedList>
        );
      })}
      <Text variant="footnote" color="secondary">
        {[
          minorNone.length ? t('weekReport.muscles.minorNone', { muscles: minorNone.map((m) => names.muscle(m.muscle)).join(', ') }) : null,
          minorDone.length ? `${minorDone.map((m) => `${names.muscle(m.muscle)} ${one(m.sets)}`).join(', ')}.` : null,
          t('weekReport.muscles.minorNote'),
        ]
          .filter(Boolean)
          .join(' ')}
      </Text>
    </View>
  );
}

function MuscleBar({ muscle, colors }: { muscle: workout.ReportMuscle; colors: ThemeColors }) {
  const { setsMin, setsMax } = workout.defaultVolumeTarget(muscle.muscle);
  const at = (v: number) => `${Math.min(1, v / BAR_MAX) * 100}%` as const;
  return (
    <View style={[styles.track, { backgroundColor: colors.surfaceNested }]}>
      <View style={[styles.band, { left: at(setsMin), width: at(setsMax - setsMin), backgroundColor: colors.fill }]} />
      <View style={[styles.fill, { width: at(muscle.sets), backgroundColor: colors.tint, opacity: 0.42 }]} />
      <View style={[styles.fill, { width: at(muscle.direct), backgroundColor: colors.tint }]} />
    </View>
  );
}

export function WeekMechanics({ report }: { report: workout.WeekReport }) {
  const f = useReportFormat();
  const { t, names } = f;
  const { colors } = useTheme();
  const rows = report.muscles
    .filter((m) => m.compound + m.isolation > 0)
    .sort((a, b) => b.compound + b.isolation - a.compound - a.isolation);
  const missing = workout.missingIsolation(report);
  if (rows.length === 0) return null;
  const cell = (v: number) => (
    <Text variant="subheadline" align="right" color={v ? 'label' : 'secondary'} style={styles.cell}>
      {f.num(v, 0)}
    </Text>
  );
  return (
    <View style={styles.section}>
      <SectionHead title={t('weekReport.mechanics.title')} note={t('weekReport.mechanics.note')} />
      <Card style={styles.card}>
        <View style={styles.line}>
          <Text variant="subheadline" style={styles.flex}>
            {t('weekReport.mechanics.compound', { count: report.compound })}
          </Text>
          <Text variant="subheadline">{t('weekReport.mechanics.isolation', { count: report.isolation })}</Text>
        </View>
        <View style={styles.split} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {report.compound > 0 ? <View style={{ flex: report.compound, backgroundColor: colors.tint }} /> : null}
          {report.isolation > 0 ? <View style={{ flex: report.isolation, backgroundColor: colors.data.carb }} /> : null}
        </View>
        <View>
          <View style={styles.line}>
            <Text variant="caption" color="secondary" style={styles.flex}>
              {t('weekReport.muscles.title')}
            </Text>
            <Text variant="caption" color="secondary" align="right" style={styles.cell}>
              {t('weekReport.mechanics.compoundHead')}
            </Text>
            <Text variant="caption" color="secondary" align="right" style={styles.cell}>
              {t('weekReport.mechanics.isolationHead')}
            </Text>
          </View>
          {rows.map((m) => (
            <View
              key={m.muscle}
              style={[styles.line, styles.mechRow]}
              accessible
              accessibilityLabel={`${names.muscle(m.muscle)}: ${m.compound} compound, ${m.isolation} isolation`}>
              <Text variant="subheadline" style={styles.flex}>
                {names.muscle(m.muscle)}
              </Text>
              {cell(m.compound)}
              {cell(m.isolation)}
            </View>
          ))}
        </View>
        {missing ? (
          <Text variant="footnote" color="secondary" style={[styles.ruled, { borderTopColor: colors.separator }]}>
            {t('weekReport.mechanics.missing', { muscle: names.muscle(missing.muscle), done: missing.compound, count: missing.plannedIsolation })}
          </Text>
        ) : null}
      </Card>
    </View>
  );
}

export function WeekTips({ tips }: { tips: readonly workout.WeekTip[] }) {
  const f = useReportFormat();
  const { t, names } = f;
  if (tips.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionHead title={t('weekReport.tips.title')} note={t('weekReport.tips.note')} />
      <GroupedList>
        {tips.map((tip) => {
          const v = tipText(tip, f);
          return (
            <Row key={v.title} label={`${v.title}. ${v.body} ${v.action}`} onPress={v.open}>
              <View style={[styles.rowBody, styles.tip]}>
                <Text variant="headline">{v.title}</Text>
                <Text variant="footnote" color="secondary">
                  {v.body}
                </Text>
                <Text variant="subheadline" weight="600" color="tint">
                  {v.action}
                </Text>
              </View>
            </Row>
          );
        })}
      </GroupedList>
    </View>
  );

  function tipText(tip: workout.WeekTip, { num }: Format): { title: string; body: string; action: string; open: () => void } {
    if (tip.kind === 'finish') {
      const muscles = tip.muscles.map((m, i) =>
        t('weekReport.tips.muscle', {
          muscle: i === 0 ? names.muscle(m.muscle) : names.muscle(m.muscle).toLowerCase(),
          sets: num(m.sets, 1),
          planned: num(m.planned ?? 0, 1),
        })
      );
      return {
        title: t('weekReport.tips.finish', { days: tip.days.join(t('weekReport.and')) }),
        body: [muscles.length ? `${muscles.join(', ')}.` : null, t('weekReport.tips.finishBody')].filter(Boolean).join(' '),
        action: t('weekReport.tips.finishAction'),
        open: () => router.push('/workout/schedule'),
      };
    }
    const muscle = names.muscle(tip.muscle);
    return {
      title: t('weekReport.tips.add', { muscle }),
      body: tip.planned > 0 ? t('weekReport.tips.addBody', { sets: num(tip.planned, 1) }) : t('weekReport.tips.addNone'),
      action: t('weekReport.tips.addAction', { exercise: names.exerciseEn(tip.exerciseSlug), day: tip.dayName }),
      open: () => router.push({ pathname: '/workout/schedule-day', params: { session: tip.dayId, add: tip.exerciseSlug } }),
    };
  }
}

export function Row({ label, onPress, children }: { label: string; onPress?: () => void; children: React.ReactNode }) {
  const { colors } = useTheme();
  if (!onPress) {
    return (
      <View style={styles.row} accessible accessibilityLabel={label}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceNested : 'transparent' }]}>
      {children}
      <SymbolIcon name="chevron.right" size={13} color="tertiary" weight="semibold" />
    </Pressable>
  );
}

const weekday = (date: string) => String(new Date(`${date}T00:00:00`).getDay() || 7) as '1' | '2' | '3' | '4' | '5' | '6' | '7';

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  head: { gap: 2 },
  flex: { flex: 1, minWidth: 0 },
  card: { gap: spacing.md },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.lg, columnGap: spacing.md },
  tile: { flexBasis: '45%', flexGrow: 1, gap: 1 },
  // Taller than the type style: one-line text is clipped on web and cuts the tail of "giờ".
  value: { lineHeight: 38 },
  ruled: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH, paddingHorizontal: spacing.lg, paddingVertical: 10 },
  rowBody: { flex: 1, minWidth: 0, gap: 5 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  date: { width: 34 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  thin: { height: 6 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4 },
  band: { position: 'absolute', top: 0, bottom: 0 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 14, height: 8, borderRadius: 4 },
  level: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: 14, paddingBottom: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  count: { minWidth: 34 },
  cell: { width: 76 },
  mechRow: { minHeight: 32 },
  split: { flexDirection: 'row', gap: 2, height: 10, borderRadius: 5, overflow: 'hidden' },
  tip: { gap: 2, paddingVertical: 4 },
});
