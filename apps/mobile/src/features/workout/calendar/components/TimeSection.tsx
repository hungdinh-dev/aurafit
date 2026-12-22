/**
 * Lịch giờ (WRK-34, screen L1e; WRK-37): a Notion-style hour calendar of 1 day, 3 days, a week or a
 * month. Past workouts and cardio sit at the time they happened (green); planned sessions at their
 * start time, or at the user's usual time with a dashed edge until one is set (purple; red once
 * missed). Rest days and sports go in the top row. Today is marked with a red line at the current
 * time. Tapping a finished session opens its summary, a missed one logs it, one still to come opens
 * the start-time sheet (L1f2). Which blocks: `../timeBlocks.ts`; grid maths: `../timeGrid.ts`.
 */
import { time, workout } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCardioSessions } from '@/features/health/cardio';
import { deviceTimeZone } from '@/lib/locale';
import { FadeIn, GlassSurface, MIN_TOUCH, PressScale, SkeletonCard, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { splitTag } from '../../split';
import { ErrorCard } from '../../components/common';
import { usePastWorkouts } from '../api';
import { buildTimeBlocks, usualStartOf, type TimeBlock } from '../timeBlocks';
import {
  TIME_SPANS,
  blockFrame,
  gmtLabel,
  gridHours,
  shiftAnchor,
  viewDates,
  type TimeSpan,
} from '../timeGrid';
import { useCalendarActions } from '../useCalendarActions';
import { useDayLabels } from '../useDayLabels';
import { useTrainingCalendar } from '../useTrainingCalendar';
import { TimeLegend, TimeMonth, blockTime, useBlockColors, useBlockName } from './TimeBlockParts';

const HOUR_PX = 56;
const GUTTER = 44;
const SHORT_BLOCK_PX = 38;
/** Height of the scrolling hour grid; it starts scrolled to the first session. */
const GRID_VIEW_PX = 480;
const MAX_MUSCLES = 3;
/** Workouts read back to find the usual training time. */
const USUAL_DAYS = 60;

export interface SessionTimeTarget {
  sessionId: string;
  /** Date the session was tapped on; null when opened outside the calendar (rotation). */
  date: string | null;
}

export function TimeSection({
  today,
  span,
  anchor,
  onAnchorChange,
  onSpanChange,
  onOpenTime,
}: {
  today: string;
  span: TimeSpan;
  anchor: string;
  onAnchorChange: (date: string) => void;
  onSpanChange: (span: TimeSpan) => void;
  onOpenTime: (target: SessionTimeTarget) => void;
}) {
  const labels = useDayLabels();
  const { t, f, names, sportTag } = labels;
  const { colors } = useTheme();
  const dates = viewDates(anchor, span);
  const first = dates[0]!;
  const last = dates[dates.length - 1]!;
  const calendar = useTrainingCalendar(first, last, today);
  const usualFrom = time.addDays(today, -USUAL_DAYS);
  const past = usePastWorkouts(first < usualFrom ? first : usualFrom);
  const cardio = useCardioSessions(first, last);
  const actions = useCalendarActions(labels);
  const tones = useBlockColors();
  const blockName = useBlockName(labels);
  const nowMin = useNowMinutes();
  const narrow = span === 7;

  const { blocks, untimed } = useMemo(() => {
    const timeZone = deviceTimeZone();
    return buildTimeBlocks({
      dates: viewDates(anchor, span),
      byDate: calendar.byDate,
      sessionById: calendar.sessionById,
      tagBySession: calendar.tagBySession,
      split: calendar.program?.split ?? null,
      workouts: past.data ?? [],
      cardio: (cardio.data ?? []).map((c, i) => ({
        id: c.id ?? String(i),
        localDate: c.localDate,
        startedAt: c.startAt ?? null,
        minutes: Math.round(c.durationMin),
        activity: c.activity,
      })),
      usualMin: usualStartOf(past.data ?? [], timeZone),
      timeZone,
    });
  }, [anchor, span, calendar.byDate, calendar.sessionById, calendar.tagBySession, calendar.program, past.data, cardio.data]);

  const muscles = (slugs: readonly string[]) =>
    workout
      .sessionMuscles(slugs)
      .slice(0, MAX_MUSCLES)
      .map((m) => names.muscle(m))
      .join(' · ');
  const detailOf = (b: TimeBlock) =>
    b.exerciseSlugs.length > 0
      ? t('scheduleTime.detail', { muscles: muscles(b.exerciseSlugs), count: b.exerciseSlugs.length, sets: b.sets })
      : '';
  const a11yOf = (b: TimeBlock) =>
    [
      t('scheduleTime.blockA11y', {
        day: labels.dayLabel(b.date),
        name: blockName(b),
        from: time.formatTimeOfDay(b.startMin),
        to: time.formatTimeOfDay(b.startMin + b.minutes),
      }),
      t(`scheduleTime.state.${b.state}`),
      ...(b.estimated ? [t('scheduleTime.state.estimated')] : []),
    ].join(', ');
  const openBlock = (b: TimeBlock) => {
    haptics.selection();
    if (b.workoutId) actions.onSummary(b.workoutId);
    else if (b.activity) router.push('/health/cardio' as Href);
    else if (b.state === 'missed') actions.onLogPast(b.date);
    else if (b.sessionId) onOpenTime({ sessionId: b.sessionId, date: b.date });
  };
  const hasEstimated = blocks.some((b) => b.estimated);
  const isLoading = calendar.isLoading || past.isLoading || cardio.isLoading;
  const isError = calendar.isError || past.isError || cardio.isError;

  const hours = gridHours(blocks);
  const gridPx = (hours.to - hours.from) * HOUR_PX;
  const firstMin = blocks.length > 0 ? Math.min(...blocks.map((b) => b.startMin)) : dates.includes(today) ? nowMin : 17 * 60;

  // Start scrolled to the first session (or now / 17:00), half an hour above it.
  const scroller = useRef<ScrollViewInstance>(null);
  const scrollY = Math.max(0, ((firstMin - hours.from * 60) / 60 - 0.5) * HOUR_PX);
  const viewKey = `${first}|${span}|${isLoading ? 0 : 1}`;
  useEffect(() => {
    scroller.current?.scrollTo({ y: scrollY, animated: false });
    // Only when the days shown or the data change, not on every minute tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey]);

  // The month of the anchor: a month grid starts in the month before.
  const titleDate = span === 'month' ? anchor : first;
  const y = Number(titleDate.slice(0, 4));
  const m = Number(titleDate.slice(5, 7));
  const monthName = new Intl.DateTimeFormat(f.locale, { month: 'long' }).format(new Date(y, m - 1, 15));
  const title = t('calendar.month.label', { month: m, monthName, year: y });
  const gmt = gmtLabel(time.timeZoneOffsetMinutes(new Date(), deviceTimeZone()));

  const header = (
    <View style={styles.titleRow}>
      <Text variant="title" accessibilityRole="header" style={styles.flex} accessibilityLiveRegion="polite">
        {title}
      </Text>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={t('scheduleTime.prev')}
        onPress={() => onAnchorChange(shiftAnchor(anchor, span, -1))}
        style={[styles.navBtn, { backgroundColor: colors.fill }]}>
        <SymbolIcon name="chevron.left" size={17} color="label" />
      </PressScale>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={t('scheduleTime.today', { date: f.dayMonth(today) })}
        onPress={() => onAnchorChange(today)}
        style={[styles.todayPill, { backgroundColor: colors.tintSoft }]}>
        <Text variant="headline" color={colors.tintText} style={styles.num}>
          {String(Number(today.slice(8)))}
        </Text>
      </PressScale>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={t('scheduleTime.next')}
        onPress={() => onAnchorChange(shiftAnchor(anchor, span, 1))}
        style={[styles.navBtn, { backgroundColor: colors.fill }]}>
        <SymbolIcon name="chevron.right" size={17} color="label" />
      </PressScale>
    </View>
  );

  if (isLoading) {
    return (
      <View style={styles.block}>
        {header}
        <SkeletonCard lines={6} />
      </View>
    );
  }

  return (
    <View style={styles.block}>
      {header}
      {isError ? (
        <ErrorCard
          onRetry={() => {
            calendar.refetch();
            void past.refetch();
            void cardio.refetch();
          }}
        />
      ) : null}
      {!calendar.program && !isError ? (
        <Text variant="footnote" color="secondary" style={styles.pad}>
          {t('scheduleTime.noProgram')}
        </Text>
      ) : null}

      {span === 'month' ? (
        <FadeIn>
          <TimeMonth
            dates={dates}
            month={anchor}
            today={today}
            blocks={blocks}
            labels={labels}
            onOpenDate={(date) => {
              onAnchorChange(date);
              onSpanChange(7);
            }}
          />
        </FadeIn>
      ) : (
      <FadeIn style={[styles.board, { backgroundColor: colors.surface }]}>
        {/* Day heads */}
        <View style={styles.row}>
          <View style={[styles.gutter, styles.gmt]}>
            <Text variant="caption" color="tertiary" numberOfLines={1} adjustsFontSizeToFit style={styles.gmtText}>
              {gmt}
            </Text>
          </View>
          {dates.map((date) => {
            const isToday = date === today;
            return (
              <View key={date} style={styles.dayHead}>
                <Text variant="caption" color={isToday ? 'label' : 'secondary'}>
                  {t(`weekdayShort.${time.isoWeekday(date)}` as 'weekdayShort.1')}
                </Text>
                <View style={[styles.dayNum, isToday ? { backgroundColor: colors.label } : null]}>
                  <Text variant="headline" color={isToday ? colors.background : 'label'} style={styles.num}>
                    {String(Number(date.slice(8)))}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Top row: rest, sports, sessions without a start time */}
        <View style={[styles.row, styles.allDay]}>
          <View style={styles.gutter} />
          {dates.map((date) => {
            const day = calendar.byDate.get(date);
            const noTime = untimed.get(date) ?? null;
            const noTimeName = noTime ? t(`calendar.tag.${calendar.tagBySession.get(noTime.id) ?? splitTag(noTime, calendar.program?.split ?? null)}`) : '';
            const tone = tones[day?.status === 'missed' ? 'missed' : 'planned'];
            const trained = blocks.some((b) => b.date === date);
            const sport = day?.activities[0] ?? null;
            return (
              <View key={date} style={styles.allDayCell}>
                {noTime ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('scheduleTime.untimedA11y', { day: labels.dayLabel(date), name: noTimeName })}
                    onPress={() => {
                      haptics.selection();
                      onOpenTime({ sessionId: noTime.id, date });
                    }}
                    style={({ pressed }) => [
                      styles.tag,
                      styles.tagPress,
                      { backgroundColor: tone.bg, borderColor: tone.edge, opacity: pressed ? 0.6 : 1 },
                    ]}>
                    <Text variant="caption" weight="600" color={tone.fg} numberOfLines={1}>
                      {noTimeName}
                    </Text>
                  </Pressable>
                ) : null}
                {sport ? (
                  <View style={[styles.tag, { backgroundColor: colors.fill }]}>
                    <Text variant="caption" color="secondary" numberOfLines={1}>
                      {sportTag(sport.sport)}
                    </Text>
                  </View>
                ) : null}
                {!day?.session && !sport && !trained && day?.inProgram ? (
                  <View style={[styles.tag, { backgroundColor: colors.fill }]}>
                    <Text variant="caption" color="secondary" numberOfLines={1}>
                      {t('calendar.tag.rest')}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        {/* Hour grid */}
        <ScrollView
          ref={scroller}
          nestedScrollEnabled
          style={{ height: Math.min(gridPx, GRID_VIEW_PX), borderTopColor: colors.separator, borderTopWidth: StyleSheet.hairlineWidth }}
          showsVerticalScrollIndicator={false}>
          <View style={[styles.row, { height: gridPx }]}>
            {Array.from({ length: hours.to - hours.from + 1 }, (_, i) => hours.from + i).map((h) => (
              <View
                key={h}
                pointerEvents="none"
                style={[styles.hourLine, { top: (h - hours.from) * HOUR_PX, borderTopColor: colors.separator }]}>
                <Text variant="caption" color="tertiary" style={[styles.hourText, styles.num]}>
                  {time.formatTimeOfDay(h * 60)}
                </Text>
              </View>
            ))}
            <View style={styles.gutter} />
            {dates.map((date) => (
              <View key={date} style={[styles.dayCol, { borderLeftColor: colors.separator }]}>
                {blocks
                  .filter((b) => b.date === date)
                  .map((b) => {
                    const frame = blockFrame(b, hours.from, HOUR_PX);
                    const { bg, fg, edge } = tones[b.state];
                    const faint = b.state === 'done' ? fg : 'secondary';
                    const timeText = narrow
                      ? blockTime(b)
                      : `${blockTime(b)} – ${time.formatTimeOfDay(Math.min(b.startMin + b.minutes, 24 * 60 - 1))}`;
                    const lane = 100 / b.lanes;
                    // Under about 40 minutes two normal lines do not fit: both get smaller.
                    const short = frame.height < SHORT_BLOCK_PX;
                    return (
                      <PressScale
                        key={b.key}
                        accessibilityRole="button"
                        accessibilityLabel={a11yOf(b)}
                        onPress={() => openBlock(b)}
                        style={[
                          styles.event,
                          narrow ? styles.eventNarrow : null,
                          short ? styles.eventShort : null,
                          { top: frame.top, height: frame.height, left: `${b.lane * lane}%`, width: `${lane}%`, backgroundColor: bg },
                          b.estimated ? { borderColor: edge, borderStyle: 'dashed' } : null,
                        ]}>
                        <Text
                          variant={narrow || short ? 'caption' : 'subheadline'}
                          weight="700"
                          color={fg}
                          numberOfLines={1}
                          style={short ? styles.nameShort : undefined}>
                          {blockName(b)}
                        </Text>
                        <Text variant="caption" color={faint} numberOfLines={1} style={[styles.num, narrow ? styles.timeNarrow : null, short ? styles.timeShort : null]}>
                          {timeText}
                        </Text>
                        {span === 1 && !short && detailOf(b) ? (
                          <Text variant="caption" color={faint} numberOfLines={2}>
                            {detailOf(b)}
                          </Text>
                        ) : null}
                      </PressScale>
                    );
                  })}
                {date === today && nowMin >= hours.from * 60 && nowMin <= hours.to * 60 ? (
                  <View
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={[styles.now, { top: ((nowMin - hours.from * 60) / 60) * HOUR_PX, backgroundColor: colors.destructive }]}>
                    <View style={[styles.nowDot, { backgroundColor: colors.destructive }]} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </ScrollView>
      </FadeIn>
      )}
      <TimeLegend labels={labels} estimated={hasEstimated} />
      <Text variant="footnote" color="secondary" style={styles.pad}>
        {t(span === 'month' ? 'scheduleTime.monthHint' : 'scheduleTime.tapHint')}
      </Text>
    </View>
  );
}

/** Minutes after local midnight, refreshed every minute (the "now" line). */
function useNowMinutes(): number {
  const read = () => time.localMinutesOfDay(new Date(), deviceTimeZone());
  const [now, setNow] = useState(read);
  useEffect(() => {
    const id = setInterval(() => setNow(time.localMinutesOfDay(new Date(), deviceTimeZone())), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * Floating glass bar of Lịch giờ (L1e): the 1 ngày / 3 ngày / Tuần menu and "+" (change a day:
 * session, rest or sport – L1d). Render it outside the scroll view so it floats over the page.
 */
export function TimeViewBar({
  span,
  onSpanChange,
  onAdd,
}: {
  span: TimeSpan;
  onSpanChange: (span: TimeSpan) => void;
  onAdd: () => void;
}) {
  const { t } = useDayLabels();
  const { colors } = useTheme();
  const bottom = useSafeAreaInsets().bottom + spacing.xl;
  const [open, setOpen] = useState(false);
  return (
    <>
      {open ? (
        <Pressable
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onPress={() => setOpen(false)}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {open ? (
        <GlassSurface style={[styles.menu, { bottom: bottom + 64 }]}>
          <View accessibilityRole="menu" accessibilityLabel={t('scheduleTime.spanMenuTitle')}>
            {TIME_SPANS.map((s) => {
              const on = s === span;
              return (
                <Pressable
                  key={s}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    haptics.selection();
                    onSpanChange(s);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [styles.menuRow, pressed ? { backgroundColor: colors.fill } : null]}>
                  <Text variant="body" style={styles.flex}>
                    {t(`scheduleTime.span.${s}`)}
                  </Text>
                  {on ? <SymbolIcon name="checkmark" size={16} color="tint" weight="semibold" /> : null}
                </Pressable>
              );
            })}
            <View style={[styles.menuNote, { borderTopColor: colors.separator }]}>
              <Text variant="caption" color="tertiary">
                {t('scheduleTime.tapHint')}
              </Text>
            </View>
          </View>
        </GlassSurface>
      ) : null}
      <GlassSurface style={[styles.bar, { bottom }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('scheduleTime.spanMenu')}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            haptics.selection();
            setOpen((v) => !v);
          }}
          style={styles.barBtn}>
          <SymbolIcon name="calendar" size={22} color="label" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('scheduleTime.add')} onPress={onAdd} style={styles.barBtn}>
          <SymbolIcon name="plus" size={22} color="label" />
        </Pressable>
      </GlassSurface>
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  flex: { flex: 1 },
  pad: { paddingHorizontal: spacing.xs },
  num: { fontVariant: ['tabular-nums'] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  navBtn: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  todayPill: { minWidth: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  board: { borderRadius: radii.group, overflow: 'hidden', paddingRight: spacing.sm, paddingTop: spacing.sm },
  row: { flexDirection: 'row' },
  gutter: { width: GUTTER },
  gmt: { justifyContent: 'flex-end', paddingLeft: spacing.xs, paddingBottom: spacing.xs + 2 },
  gmtText: { fontSize: 10 },
  dayHead: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingBottom: spacing.xs + 2 },
  dayNum: { minWidth: 34, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  allDay: { minHeight: 32, paddingBottom: spacing.xs },
  allDayCell: { flex: 1, minWidth: 0, gap: 2, paddingHorizontal: 2, justifyContent: 'center' },
  tag: { minHeight: 24, borderRadius: radii.tile, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tagPress: { minHeight: 28, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed' },
  hourLine: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: StyleSheet.hairlineWidth },
  hourText: { position: 'absolute', left: 6, top: 2 },
  dayCol: { flex: 1, minWidth: 0, position: 'relative', borderLeftWidth: StyleSheet.hairlineWidth },
  event: {
    position: 'absolute',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 6,
    paddingVertical: 5,
    gap: 1,
    overflow: 'hidden',
  },
  // Seven columns on a phone are about 42 px wide: "Upper" and "~18:00" must still fit.
  eventNarrow: { paddingHorizontal: 1, borderRadius: 7, alignItems: 'center' },
  timeNarrow: { fontSize: 11 },
  eventShort: { paddingVertical: 0, justifyContent: 'center' },
  nameShort: { fontSize: 11, lineHeight: 13 },
  timeShort: { fontSize: 10, lineHeight: 12 },
  now: { position: 'absolute', left: -4, right: 0, height: 2 },
  nowDot: { position: 'absolute', left: 0, top: -3, width: 8, height: 8, borderRadius: 4 },
  bar: {
    position: 'absolute',
    right: spacing.gutter,
    height: 56,
    borderRadius: 28,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    overflow: 'hidden',
  },
  barBtn: { width: 52, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', right: spacing.gutter, width: 232, borderRadius: 22, paddingVertical: 6, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, paddingHorizontal: spacing.lg },
  menuNote: { paddingHorizontal: spacing.lg, paddingTop: 6, paddingBottom: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
