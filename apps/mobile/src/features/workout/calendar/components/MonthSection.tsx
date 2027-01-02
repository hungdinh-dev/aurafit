/**
 * Lịch tập – month (WRK-23 screen 71, shown under "Tháng" on Lịch tập since L1c, PO 19/12): every
 * day of the month coloured by session type (upper / lower / full body / sport), solid when done,
 * light when upcoming, red when missed, dashed in a deload week, an orange dot where the plan was
 * changed. Tapping a day shows its card, for viewing only (WRK-40): changes to one day are made on
 * the Train tab, the plan itself in Thiết lập lịch.
 */
import { time, workout } from '@aurafit/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Chip, FadeIn, MIN_TOUCH, PressScale, SkeletonCard, SymbolIcon, Text, radii, spacing, useTheme, type SFSymbol } from '@/ui';

import { programProgress } from '../../plan';
import { programNameKey } from '../../split';
import { loggedSets } from '../model';
import { useCalendarActions } from '../useCalendarActions';
import { movedTo } from '../placeSession';
import { useDayLabels } from '../useDayLabels';
import { useTrainingCalendar } from '../useTrainingCalendar';
import { DayCell } from './DayCell';
import { DayDetailCard } from './DayDetailCard';
import { HolidayLine } from './HolidayLine';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export function MonthSection({ today }: { today: string }) {
  const labels = useDayLabels();
  const { t, f, palette } = labels;
  const { colors } = useTheme();
  const [month, setMonth] = useState(() => workout.addMonths(today, 0));
  const [selected, setSelected] = useState(today);

  const grid = workout.monthGrid(month);
  const calendar = useTrainingCalendar(grid[0]!, grid[grid.length - 1]!, today);
  const actions = useCalendarActions(labels);
  const program = calendar.program;
  const end = program ? workout.programEnd(program) : null;

  // Months from the program start or 3 months back, whichever is earlier (workouts done before the
  // program stay reachable), to one month after the end (or today).
  const back = time.addDays(today, -90);
  const minMonth = workout.addMonths(program && program.startedOn < back ? program.startedOn : back, 0);
  const lastDay = end && end > today ? end : today;
  const maxMonth = workout.addMonths(lastDay, 1);
  const canPrev = month > minMonth;
  const canNext = month < maxMonth;
  const thisMonth = workout.addMonths(today, 0);

  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const monthName = new Intl.DateTimeFormat(f.locale, { month: 'long' }).format(new Date(y, m - 1, 15));
  const monthLabel = t('calendar.month.label', { month: m, monthName, year: y });

  const day = calendar.byDate.get(selected) ?? null;
  const summary = workout.summarizeMonth(calendar.days, month);
  const progress = program ? programProgress(program, today) : null;
  // Null before the start and after the end; 0 while this week still follows the previous program.
  const week = program && workout.programWeekOf(program, today) !== null ? progress!.week : null;
  const meta = program
    ? t('calendar.month.meta', {
        split: t(programNameKey(program)),
        from: f.dayMonth(progress!.startsOn),
        to: f.dayMonth(end!),
      }) + (week ? ` · ${t('calendar.month.atWeek', { week, total: progress!.total })}` : '')
    : t('plan.noProgram');

  const goToday = () => {
    setMonth(thisMonth);
    setSelected(today);
  };
  const weeks: string[][] = [];
  for (let i = 0; i < grid.length; i += 7) weeks.push(grid.slice(i, i + 7));
  const legend: { key: string; label: string; swatch: object }[] = [
    { key: 'upper', label: t('calendar.focus.upper'), swatch: { backgroundColor: palette.upper.solid } },
    { key: 'lower', label: t('calendar.focus.lower'), swatch: { backgroundColor: palette.lower.solid } },
    { key: 'full', label: t('calendar.focus.full'), swatch: { backgroundColor: palette.full.solid } },
    { key: 'sport', label: t('calendar.legend.sport'), swatch: { backgroundColor: palette.sport.solid } },
    { key: 'deload', label: t('calendar.badge.deload'), swatch: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.secondaryLabel } },
    { key: 'missed', label: t('calendar.badge.missed'), swatch: { borderWidth: 1, borderColor: palette.missed } },
    { key: 'changed', label: t('calendar.badge.changed'), swatch: { width: 7, height: 7, borderRadius: 4, backgroundColor: palette.changed } },
  ];

  return (
    <View style={styles.section}>
      <Text variant="footnote" color="secondary" style={styles.meta}>
        {meta}
      </Text>
      <View style={styles.nav}>
        <MonthNavButton
          symbol="chevron.left"
          accessibilityLabel={t('calendar.month.prev')}
          disabled={!canPrev}
          onPress={() => setMonth(workout.addMonths(month, -1))}
        />
        <Text variant="headline" align="center" style={styles.flex} accessibilityRole="header" accessibilityLiveRegion="polite">
          {monthLabel}
        </Text>
        <MonthNavButton
          symbol="chevron.right"
          accessibilityLabel={t('calendar.month.next')}
          disabled={!canNext}
          onPress={() => setMonth(workout.addMonths(month, 1))}
        />
      </View>
      {month !== thisMonth || selected !== today ? (
        <View style={styles.todayRow}>
          <Chip label={t('calendar.month.today')} onPress={goToday} />
        </View>
      ) : null}

      {calendar.isLoading && calendar.days.length === 0 ? (
        <SkeletonCard />
      ) : (
        <FadeIn>
          <Card padding={8} style={styles.gridCard}>
            <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {WEEKDAYS.map((w) => (
                <Text key={w} variant="caption" color="secondary" align="center" style={styles.flex}>
                  {t(`weekdayShort.${w}` as 'weekdayShort.1')}
                </Text>
              ))}
            </View>
            {weeks.map((row) => (
              <View key={row[0]} style={styles.row}>
                {row.map((date) => {
                  const d = calendar.byDate.get(date);
                  if (!d) return <View key={date} style={styles.flex} />;
                  return (
                    <DayCell
                      key={date}
                      dayNumber={String(Number(date.slice(8)))}
                      visual={labels.visual(d, { restTag: false, tags: calendar.tagBySession })}
                      selected={date === selected}
                      isToday={date === today}
                      marked={d.marked}
                      dimmed={date.slice(0, 7) !== month.slice(0, 7)}
                      height={54}
                      accessibilityLabel={labels.a11y(d, today)}
                      onPress={() => setSelected(date)}
                    />
                  );
                })}
              </View>
            ))}
          </Card>
        </FadeIn>
      )}

      <HolidayLine from={month} to={time.addDays(workout.addMonths(month, 1), -1)} labels={labels} />

      <View style={styles.legend} accessibilityLabel={t('calendar.legend.title')}>
        {legend.map((l) => (
          <View key={l.key} style={styles.legendItem}>
            <View style={[styles.swatch, l.swatch]} />
            <Text variant="caption" color="secondary">
              {l.label}
            </Text>
          </View>
        ))}
        <Text variant="caption" color="secondary">
          {t('calendar.legend.solid')}
        </Text>
      </View>

      {day ? (
        <DayDetailCard
          day={day}
          today={today}
          session={day.session ? (calendar.sessionById.get(day.session.id) ?? null) : null}
          doneSets={loggedSets(day, calendar.done)}
          baseName={day.baseSession?.name ?? null}
          movedTo={movedTo(day, calendar.overrides, calendar.sessionById)}
          labels={labels}
          range={program && end ? { from: program.startedOn, to: end } : null}
          onSummary={actions.onSummary}
          onLogPast={actions.onLogPast}
        />
      ) : null}

      <Card style={styles.summary} accessible accessibilityLabel={t('calendar.summary.a11y', { ...summary, month: monthLabel })}>
        <SummaryItem value={`${f.num(summary.done)}/${f.num(summary.total)}`} label={t('calendar.summary.done')} />
        <SummaryItem value={f.num(summary.sport)} label={t('calendar.summary.sport')} color={palette.sport.solid} />
        <SummaryItem value={f.num(summary.missed)} label={t('calendar.summary.missed')} color={summary.missed ? palette.missed : undefined} />
      </Card>
    </View>
  );
}

function MonthNavButton(p: { symbol: SFSymbol; accessibilityLabel: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={p.accessibilityLabel}
      accessibilityState={{ disabled: p.disabled }}
      disabled={p.disabled}
      onPress={p.onPress}
      style={[styles.navBtn, { backgroundColor: colors.fill, opacity: p.disabled ? 0.4 : 1 }]}>
      <SymbolIcon name={p.symbol} size={17} color="label" />
    </PressScale>
  );
}

function SummaryItem({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <View style={styles.summaryItem}>
      <Text variant="metric" style={color ? { color } : undefined}>
        {value}
      </Text>
      <Text variant="caption" color="secondary" align="center">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 20 },
  meta: { paddingHorizontal: spacing.xs, marginBottom: -spacing.sm },
  flex: { flex: 1 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  navBtn: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  todayRow: { flexDirection: 'row', justifyContent: 'center', marginTop: -spacing.sm },
  gridCard: { gap: 2 },
  row: { flexDirection: 'row', gap: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2, columnGap: spacing.md, paddingHorizontal: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 16, height: 10, borderRadius: radii.pill },
  summary: { flexDirection: 'row' },
  summaryItem: { flex: 1, alignItems: 'center', gap: 2 },
});
