/**
 * Lịch giờ (WRK-34, screen L1e): a Notion-style hour calendar of 1, 3 or 7 days. Each training
 * session sits at its start time with its length from `workout.estimateSessionMinutes`; rest days,
 * sports and sessions without a start time go in the top row. Today is marked with a red line at
 * the current time. Tapping a session opens the start-time sheet (L1f2). The program week is the
 * one Tuần / Tháng use (overrides included, `useTrainingCalendar`). Grid maths in `../timeGrid.ts`.
 */
import { time, workout } from '@aurafit/core';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { deviceTimeZone } from '@/lib/locale';
import { FadeIn, GlassSurface, MIN_TOUCH, PressScale, SkeletonCard, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { displaySessionName } from '../../split';
import {
  TIME_SPANS,
  blockFrame,
  clockToMin,
  gmtLabel,
  gridHours,
  shiftAnchor,
  viewDates,
  type TimeSpan,
} from '../timeGrid';
import { useDayLabels } from '../useDayLabels';
import { useTrainingCalendar } from '../useTrainingCalendar';

const HOUR_PX = 56;
const GUTTER = 44;
/** Height of the scrolling hour grid; it starts scrolled to the first session. */
const GRID_VIEW_PX = 480;
const MAX_MUSCLES = 3;

export interface SessionTimeTarget {
  sessionId: string;
  /** Date the session was tapped on; null when opened outside the calendar (rotation). */
  date: string | null;
}

interface Block {
  date: string;
  sessionId: string;
  name: string;
  startMin: number;
  minutes: number;
  detail: string;
  status: workout.CalendarStatus;
  a11y: string;
}

export function TimeSection({
  today,
  span,
  anchor,
  onAnchorChange,
  onOpenTime,
}: {
  today: string;
  span: TimeSpan;
  anchor: string;
  onAnchorChange: (date: string) => void;
  onOpenTime: (target: SessionTimeTarget) => void;
}) {
  const labels = useDayLabels();
  const { t, f, names, sportTag } = labels;
  const { colors } = useTheme();
  const dates = viewDates(anchor, span);
  const calendar = useTrainingCalendar(dates[0]!, dates[dates.length - 1]!, today);
  const nowMin = useNowMinutes();
  const narrow = span === 7;

  const muscles = (exercises: readonly workout.PlannedExercise[]) =>
    [...new Set(exercises.flatMap((e) => workout.getExercise(e.exerciseSlug)?.primaryMuscle ?? []))]
      .slice(0, MAX_MUSCLES)
      .map((m) => names.muscle(m))
      .join(' · ');

  const nameOf = (sessionId: string, fallback: string) => {
    const tag = calendar.tagBySession.get(sessionId);
    return tag ? t(`calendar.tag.${tag}`) : displaySessionName(fallback);
  };

  // Timed blocks per date, and the top row (rest / sport / session without a time).
  const blocks: Block[] = [];
  for (const date of dates) {
    const day = calendar.byDate.get(date);
    const planned = day?.session ? (calendar.sessionById.get(day.session.id) ?? null) : null;
    const startMin = clockToMin(planned?.startTime);
    if (!day?.session || !planned || startMin === null) continue;
    const minutes = workout.estimateSessionMinutes(planned.exercises);
    const name = nameOf(planned.id, planned.name);
    const sets = planned.exercises.reduce((a, e) => a + e.sets, 0);
    blocks.push({
      date,
      sessionId: planned.id,
      name,
      startMin,
      minutes,
      detail: t('scheduleTime.detail', { muscles: muscles(planned.exercises), count: planned.exercises.length, sets }),
      status: day.status,
      a11y: t('scheduleTime.blockA11y', {
        day: labels.dayLabel(date),
        name,
        from: time.formatTimeOfDay(startMin),
        to: time.formatTimeOfDay(startMin + minutes),
      }),
    });
  }
  const hours = gridHours(blocks);
  const gridPx = (hours.to - hours.from) * HOUR_PX;
  const firstMin = blocks.length > 0 ? Math.min(...blocks.map((b) => b.startMin)) : dates.includes(today) ? nowMin : 17 * 60;

  // Start scrolled to the first session (or now / 17:00), half an hour above it.
  const scroller = useRef<ScrollViewInstance>(null);
  const scrollY = Math.max(0, ((firstMin - hours.from * 60) / 60 - 0.5) * HOUR_PX);
  const viewKey = `${dates[0]}|${span}|${calendar.isLoading ? 0 : 1}`;
  useEffect(() => {
    scroller.current?.scrollTo({ y: scrollY, animated: false });
    // Only when the days shown or the data change, not on every minute tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey]);

  const y = Number(dates[0]!.slice(0, 4));
  const m = Number(dates[0]!.slice(5, 7));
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

  if (calendar.isLoading) {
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
      {!calendar.program ? (
        <Text variant="footnote" color="secondary" style={styles.pad}>
          {t('scheduleTime.noProgram')}
        </Text>
      ) : null}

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
            const planned = day?.session ? (calendar.sessionById.get(day.session.id) ?? null) : null;
            const untimed = planned && clockToMin(planned.startTime) === null ? planned : null;
            const sport = day?.activities[0] ?? null;
            return (
              <View key={date} style={styles.allDayCell}>
                {untimed && day ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('scheduleTime.untimedA11y', {
                      day: labels.dayLabel(date),
                      name: nameOf(untimed.id, untimed.name),
                    })}
                    disabled={day.status === 'done'}
                    onPress={() => {
                      haptics.selection();
                      onOpenTime({ sessionId: untimed.id, date });
                    }}
                    style={({ pressed }) => [
                      styles.tag,
                      styles.tagPress,
                      { backgroundColor: colors.tintSoft, borderColor: colors.tint, opacity: pressed ? 0.6 : 1 },
                    ]}>
                    <Text variant="caption" weight="600" color={colors.tintText} numberOfLines={1}>
                      {nameOf(untimed.id, untimed.name)}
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
                {!day?.session && !sport && day?.inProgram ? (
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
                    const done = b.status === 'done';
                    const missed = b.status === 'missed';
                    const bg = done ? colors.tint : missed ? colors.destructiveSoft : colors.tintSoft;
                    const fg = done ? colors.onTint : missed ? colors.destructive : colors.tintText;
                    const timeText = narrow
                      ? time.formatTimeOfDay(b.startMin)
                      : `${time.formatTimeOfDay(b.startMin)} – ${time.formatTimeOfDay(b.startMin + b.minutes)}`;
                    return (
                      <PressScale
                        key={b.sessionId}
                        accessibilityRole="button"
                        accessibilityLabel={b.a11y}
                        disabled={done}
                        onPress={() => {
                          haptics.selection();
                          onOpenTime({ sessionId: b.sessionId, date: b.date });
                        }}
                        style={[styles.event, { top: frame.top, height: frame.height, backgroundColor: bg }]}>
                        <Text variant={narrow ? 'caption' : 'subheadline'} weight="700" color={fg} numberOfLines={1}>
                          {b.name}
                        </Text>
                        <Text variant="caption" color={done ? fg : 'secondary'} numberOfLines={1} style={styles.num}>
                          {timeText}
                        </Text>
                        {span === 1 ? (
                          <Text variant="caption" color={done ? fg : 'secondary'} numberOfLines={2}>
                            {b.detail}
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
      <Text variant="footnote" color="secondary" style={styles.pad}>
        {t('scheduleTime.tapHint')}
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
    left: 3,
    right: 3,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 5,
    gap: 1,
    overflow: 'hidden',
  },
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
