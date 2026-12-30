import { time } from '@aurafit/core';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  todayLocal,
  useCanSync,
  useSessionMeta,
  useUpdateSessionTime,
  useWorkoutSessionDetail,
} from '@/features/workout/api';
import { EmptyCard, ErrorCard, LoadingCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { ClosedDayNote, DateChips, LoggedLaterCard, OverlapNote, dayLabel } from '@/features/workout/components/PastLogParts';
import { TimeRangeWheels } from '@/features/workout/components/TimeRangeWheels';
import { MovedSetsNote, TimeErrorNote, TimeTotals } from '@/features/workout/components/TimeTotals';
import { formatTime } from '@/features/workout/format';
import {
  PAST_LOG_DEFAULT_START_MIN,
  becomesLoggedLater,
  onSessionDay,
  previousDayFix,
  validateWheels,
  wheelsOf,
  windowMinutes,
  windowOfWheels,
  type SessionWindow,
  type WheelTimes,
} from '@/features/workout/pastLog';
import { useNow } from '@/features/workout/restTimer';
import { useLanguage } from '@/i18n';
import { deviceTimeZone } from '@/lib/locale';
import { useGoBack } from '@/lib/useGoBack';
import {
  Button,
  Card,
  Screen,
  SymbolIcon,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

interface Draft {
  date: time.LocalDate;
  /** The user picked the day; otherwise the times stay on the calendar day they were recorded. */
  dayPicked: boolean;
  startMin: number;
  endMin: number;
}

/**
 * Sửa thời gian buổi tập (WRK-26 · EditSessionTime mockup): day, start and end of a saved, finished
 * session; sets outside the new window move to its nearest edge. A session started 00:00–02:59 gets a one-tap "move to the
 * day before"; overlap with another session, the "Ghi bù" label and closed days are shown before
 * saving. `?sessionId=<uuid>`.
 */
export default function EditSessionTimeScreen() {
  const goBack = useGoBack();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { t } = useTranslation(['workout', 'common']);
  const { colors } = useTheme();
  const [language] = useLanguage();
  const canSync = useCanSync();
  const zone = deviceTimeZone();
  const meta = useSessionMeta(sessionId);
  const detail = useWorkoutSessionDetail(sessionId);
  const update = useUpdateSessionTime();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const today = todayLocal();
  const now = useNow(30_000, true);

  if (!canSync) {
    return (
      <Screen title={t('pastLog.edit.title')}>
        <PushedHeader />
        <PreviewNote text={t('pastLog.preview')} />
      </Screen>
    );
  }
  if (meta.isLoading || detail.isLoading) {
    return (
      <Screen title={t('pastLog.edit.title')}>
        <PushedHeader />
        <LoadingCard lines={4} />
      </Screen>
    );
  }
  if (meta.isError) {
    return (
      <Screen title={t('pastLog.edit.title')}>
        <PushedHeader />
        <ErrorCard onRetry={() => void meta.refetch()} />
      </Screen>
    );
  }
  const m = meta.data;
  if (!m || m.status !== 'completed') {
    return (
      <Screen title={t('pastLog.edit.title')}>
        <PushedHeader />
        <EmptyCard symbol="clock" body={t('pastLog.edit.notEditable')}>
          <Button title={t('common:actions.back')} variant="gray" onPress={goBack} />
        </EmptyCard>
      </Screen>
    );
  }

  const saved: SessionWindow = { startedAt: m.startedAt, endedAt: m.endedAt ?? m.startedAt };
  const recorded = wheelsOf(saved, zone);
  const base: Draft = { date: m.localDate, dayPicked: false, startMin: recorded.startMin, endMin: recorded.endMin };
  const cur = draft ?? base;
  const set = (patch: Partial<Draft>) => {
    setSaveFailed(false);
    setDraft({ ...cur, ...patch });
  };
  const clock = { startMin: cur.startMin, endMin: cur.endMin };
  const times: WheelTimes = cur.dayPicked
    ? { date: cur.date, ...clock }
    : onSessionDay({ date: recorded.date, ...clock }, saved, zone);
  // It began before midnight after all: it belongs to that day.
  const day = times.date < cur.date ? times.date : cur.date;
  const changed =
    day !== base.date || times.date !== recorded.date || cur.startMin !== base.startMin || cur.endMin !== base.endMin;
  const slot = changed ? windowOfWheels(times, saved, zone) : saved;
  const invalid = changed ? validateWheels(times, new Date(now), zone) : null;
  const willBeLater = m.loggedLater || (changed && (day !== base.date || becomesLoggedLater(saved, slot)));

  // One-tap fix for a start between 00:00 and 02:59.
  const fixDay = previousDayFix(m.startedAt, zone);
  const fixed = fixDay !== null && day === fixDay;
  const toggleFix = () => {
    haptics.selection();
    if (fixed) {
      setSaveFailed(false);
      setDraft(null);
    } else if (fixDay) {
      const endMin = (PAST_LOG_DEFAULT_START_MIN + windowMinutes(saved)) % time.MINUTES_PER_DAY;
      set({ date: fixDay, dayPicked: true, startMin: PAST_LOG_DEFAULT_START_MIN, endMin });
    }
  };

  const sets = detail.data?.sets ?? [];
  const exerciseCount = new Set(sets.map((s) => s.exerciseSlug)).size;
  const name = detail.data?.plannedName ?? t('session.quickTitle');

  const submit = async () => {
    if (validateWheels(times, new Date(), zone)) {
      haptics.error();
      return;
    }
    setSaveFailed(false);
    try {
      await update.mutateAsync({ sessionId: m.id, localDate: day, from: saved, to: slot, loggedLater: willBeLater });
      haptics.success();
      goBack();
    } catch {
      haptics.error();
      setSaveFailed(true);
    }
  };

  return (
    <Screen title={t('pastLog.edit.title')}>
      <PushedHeader />

      <Card style={styles.head}>
        <View style={[styles.iconTile, { backgroundColor: colors.fill }]}>
          <SymbolIcon name="dumbbell" size={18} color="label" />
        </View>
        <View style={styles.flex}>
          <Text variant="headline">{t('pastLog.edit.header', { name, exercises: exerciseCount, sets: sets.length })}</Text>
          <Text variant="footnote" color="secondary">
            {t('pastLog.edit.saved', {
              date: dayLabel(base.date, language),
              from: formatTime(saved.startedAt, language),
              to: formatTime(saved.endedAt, language),
              minutes: windowMinutes(saved),
            })}
          </Text>
        </View>
      </Card>

      {fixDay ? (
        <View style={[styles.notice, { backgroundColor: colors.surface }]}>
          <View style={styles.row}>
            <SymbolIcon name="moon.fill" size={18} color="tint" />
            <View style={styles.flex}>
              <Text variant="subheadline" weight="600">
                {t('pastLog.edit.nightTitle')}
              </Text>
              <Text variant="footnote" color="secondary">
                {t('pastLog.edit.nightBody', {
                  time: formatTime(m.startedAt, language),
                  start: time.formatTimeOfDay(PAST_LOG_DEFAULT_START_MIN),
                })}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={toggleFix}
            style={({ pressed }) => [
              styles.fixChip,
              { backgroundColor: fixed ? colors.tintSoft : colors.tint, opacity: pressed ? 0.75 : 1 },
            ]}>
            <SymbolIcon name={fixed ? 'checkmark' : 'arrow.uturn.backward'} size={15} color={fixed ? 'tint' : 'onTint'} />
            <Text variant="subheadline" weight="600" color={fixed ? 'tint' : 'onTint'}>
              {fixed
                ? t('pastLog.edit.moved', { day: dayLabel(fixDay, language) })
                : t('pastLog.edit.moveTo', { day: dayLabel(fixDay, language) })}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.block}>
        <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
          {t('pastLog.edit.date')}
        </Text>
        <DateChips value={day} today={today} onChange={(date) => set({ date, dayPicked: date !== base.date })} />
      </View>

      <View style={styles.block}>
        <Card style={styles.times}>
          <TimeRangeWheels value={times} onChange={({ startMin, endMin }) => set({ startMin, endMin })} />
          {invalid ? null : (
            <View style={[styles.totals, { borderTopColor: colors.separator }]}>
              <TimeTotals oldMin={windowMinutes(saved)} newMin={windowMinutes(slot)} />
            </View>
          )}
        </Card>
        {invalid ? (
          <TimeErrorNote error={invalid} now={now} />
        ) : changed ? (
          <MovedSetsNote setTimes={sets.map((s) => s.completedAt)} from={saved} to={slot} />
        ) : null}
      </View>

      {changed && !invalid ? (
        <OverlapNote date={times.date} slot={slot} excludeId={m.id} showNone onStartAt={(startMin) => set({ startMin })} />
      ) : null}

      {willBeLater ? <LoggedLaterCard /> : null}
      {changed && !m.loggedLater && willBeLater ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('pastLog.edit.loggedLaterOn')}
        </Text>
      ) : null}
      {day !== base.date ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('pastLog.edit.twoDays')}
        </Text>
      ) : null}
      {changed ? <ClosedDayNote dates={[base.date, day]} /> : null}

      <View style={styles.block}>
        {saveFailed ? (
          <View accessibilityRole="alert" style={[styles.saveError, { backgroundColor: colors.surface }]}>
            <SymbolIcon name="wifi.slash" size={18} color="destructive" />
            <Text variant="subheadline" style={styles.flex}>
              {t('pastLog.edit.error')}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => void submit()} disabled={update.isPending} style={styles.retry}>
              <Text variant="subheadline" weight="600" color="tint">
                {t('state.retry')}
              </Text>
            </Pressable>
          </View>
        ) : null}
        <Button
          title={t('pastLog.edit.save')}
          symbol="checkmark"
          loading={update.isPending}
          disabled={!changed || !!invalid}
          onPress={() => void submit()}
        />
        <Button title={t('pastLog.edit.cancel')} variant="plain" size="medium" block onPress={goBack} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  block: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconTile: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  notice: { gap: spacing.md, padding: 14, borderRadius: 18 },
  times: { gap: spacing.md, paddingBottom: spacing.xs },
  totals: { borderTopWidth: StyleSheet.hairlineWidth },
  saveError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    borderRadius: 18,
  },
  retry: { minHeight: 44, minWidth: 44, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  fixChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
  },
});
