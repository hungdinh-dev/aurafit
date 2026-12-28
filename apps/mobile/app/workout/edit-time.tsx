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
import { formatTime } from '@/features/workout/format';
import {
  PAST_LOG_DEFAULT_START_MIN,
  PAST_LOG_MAX_DURATION,
  PAST_LOG_MIN_DURATION,
  PAST_LOG_START_STEP,
  becomesLoggedLater,
  endClock,
  previousDayFix,
  sessionWindow,
  validatePastLog,
  windowMinutes,
  type PastLogError,
  type SessionWindow,
} from '@/features/workout/pastLog';
import { useLanguage } from '@/i18n';
import { deviceTimeZone } from '@/lib/locale';
import { useGoBack } from '@/lib/useGoBack';
import {
  Button,
  Card,
  GroupedList,
  ListRow,
  Screen,
  Stepper,
  SymbolIcon,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const DURATION_STEP = 5;

interface Draft {
  date: time.LocalDate;
  startMin: number;
  duration: number;
}

/**
 * Sửa thời gian buổi tập (WRK-26 · EditSessionTime mockup): day, start and duration of a saved,
 * finished session; sets move with it. A session started 00:00–02:59 gets a one-tap "move to the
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
  const [error, setError] = useState<PastLogError | 'save' | null>(null);
  const today = todayLocal();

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
  const base: Draft = {
    date: m.localDate,
    startMin: time.localMinutesOfDay(m.startedAt, zone),
    duration: Math.max(PAST_LOG_MIN_DURATION, windowMinutes(saved)),
  };
  const cur = draft ?? base;
  const set = (patch: Partial<Draft>) => {
    setError(null);
    setDraft({ ...cur, ...patch });
  };
  const slot = sessionWindow(cur.date, cur.startMin, cur.duration, zone);
  const changed = cur.date !== base.date || cur.startMin !== base.startMin || cur.duration !== base.duration;
  const end = endClock(cur.startMin, cur.duration);
  const willBeLater = m.loggedLater || (changed && (cur.date !== base.date || becomesLoggedLater(saved, slot)));

  // One-tap fix for a start between 00:00 and 02:59.
  const fixDay = previousDayFix(m.startedAt, zone);
  const fixed = fixDay !== null && cur.date === fixDay;
  const toggleFix = () => {
    haptics.selection();
    if (fixed) {
      setError(null);
      setDraft(null);
    } else if (fixDay) {
      set({ date: fixDay, startMin: PAST_LOG_DEFAULT_START_MIN });
    }
  };

  const sets = detail.data?.sets ?? [];
  const exerciseCount = new Set(sets.map((s) => s.exerciseSlug)).size;
  const name = detail.data?.plannedName ?? t('session.quickTitle');

  const submit = async () => {
    const invalid = validatePastLog({ date: cur.date, startMin: cur.startMin, durationMin: cur.duration }, new Date(), zone);
    if (invalid) {
      haptics.error();
      setError(invalid);
      return;
    }
    try {
      await update.mutateAsync({ sessionId: m.id, localDate: cur.date, from: saved, to: slot, loggedLater: willBeLater });
      haptics.success();
      goBack();
    } catch {
      haptics.error();
      setError('save');
    }
  };

  const errorText = error === 'save' ? t('pastLog.edit.error') : error ? t(`pastLog.errors.${error}`) : null;
  const endText = end.nextDay
    ? t('pastLog.endNextDay', { time: time.formatTimeOfDay(end.min), day: dayLabel(time.addDays(cur.date, 1), language) })
    : time.formatTimeOfDay(end.min);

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
              minutes: base.duration,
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
        <DateChips value={cur.date} today={today} onChange={(date) => set({ date })} />
      </View>

      <GroupedList footer={t('pastLog.edit.durationNote')}>
        <ListRow
          title={t('pastLog.start')}
          trailing={
            <Stepper
              value={cur.startMin}
              onChange={(v) => set({ startMin: ((v % time.MINUTES_PER_DAY) + time.MINUTES_PER_DAY) % time.MINUTES_PER_DAY })}
              step={PAST_LOG_START_STEP}
              format={(v) => time.formatTimeOfDay(v)}
              accessibilityLabel={t('pastLog.start')}
              decrementLabel={t('pastLog.earlier')}
              incrementLabel={t('pastLog.later')}
            />
          }
        />
        <ListRow
          title={t('pastLog.duration')}
          trailing={
            <Stepper
              value={cur.duration}
              onChange={(v) => set({ duration: v })}
              min={PAST_LOG_MIN_DURATION}
              max={PAST_LOG_MAX_DURATION}
              step={DURATION_STEP}
              format={(v) => t('pastLog.minutes', { value: v })}
              accessibilityLabel={t('pastLog.duration')}
              decrementLabel={t('pastLog.durationLess')}
              incrementLabel={t('pastLog.durationMore')}
            />
          }
        />
        <ListRow title={t('pastLog.end')} value={endText} />
      </GroupedList>

      {changed ? <OverlapNote date={cur.date} slot={slot} excludeId={m.id} showNone onStartAt={(startMin) => set({ startMin })} /> : null}

      {willBeLater ? <LoggedLaterCard /> : null}
      {changed && !m.loggedLater && willBeLater ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('pastLog.edit.loggedLaterOn')}
        </Text>
      ) : null}
      {cur.date !== base.date ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('pastLog.edit.twoDays')}
        </Text>
      ) : null}
      {changed ? <ClosedDayNote dates={[base.date, cur.date]} /> : null}

      <View style={styles.block}>
        {errorText ? (
          <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite" style={styles.caption}>
            {errorText}
          </Text>
        ) : null}
        <Button
          title={t('pastLog.edit.save')}
          symbol="checkmark"
          loading={update.isPending}
          disabled={!changed}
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
