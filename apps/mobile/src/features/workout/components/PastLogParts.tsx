/**
 * Pieces shared by "Ghi buổi đã tập" (app/workout/log-past.tsx) and "Sửa thời gian"
 * (app/workout/edit-time.tsx) – WRK-26: the "Ghi bù" card, the day chips with their 30-day picker,
 * the closed-day note and the overlap warning.
 */
import { coach, time } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useLanguage, type Language } from '@/i18n';
import { deviceTimeZone } from '@/lib/locale';
import { BottomSheet, GlassButton, ListRow, GroupedList, MIN_TOUCH, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { todayLocal, useDayScore, useSessionsAround } from '../api';
import { formatShortDate, formatTime } from '../format';
import { overlapWith, pickableDates, startAfter, type SessionWindow } from '../pastLog';

/** "CN, 13/12" / "Sun, 12/13" for a local date. */
export function dayLabel(date: time.LocalDate, language: Language): string {
  return formatShortDate(`${date}T12:00:00`, language);
}

/** "Ghi bù – không tính thời gian thực" card. */
export function LoggedLaterCard() {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: colors.tintSoft }]}>
      <SymbolIcon name="clock.arrow.circlepath" size={18} color="tint" />
      <View style={styles.flex}>
        <Text variant="subheadline" weight="600" color="tint">
          {t('pastLog.badge.title')}
        </Text>
        <Text variant="footnote" color="secondary">
          {t('pastLog.badge.body')}
        </Text>
      </View>
    </View>
  );
}

/** Small "Ghi bù" pill (summary eyebrow area). */
export function LoggedLaterPill() {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: colors.tintSoft }]}>
      <SymbolIcon name="clock.arrow.circlepath" size={13} color="tint" />
      <Text variant="caption" weight="700" color="tint">
        {t('pastLog.badge.label')}
      </Text>
    </View>
  );
}

/** One line under a form for each day it touches that the server already closed: is it scored again? */
export function ClosedDayNote({ dates }: { dates: readonly time.LocalDate[] }) {
  const { t } = useTranslation('workout');
  const [language] = useLanguage();
  const [a, b] = dates;
  const two = b !== undefined && b !== a;
  const first = useDayScore(a);
  const second = useDayScore(b, two);
  const closed = [...(a && first.data ? [a] : []), ...(two && second.data ? [b] : [])];
  if (closed.length === 0) return null;
  return (
    <View style={{ gap: spacing.xs }} accessibilityLiveRegion="polite">
      {closed.map((d) => (
        <View key={d} style={styles.inline}>
          <SymbolIcon name="info.circle" size={16} color="secondary" />
          <Text variant="footnote" color="secondary" style={styles.flex}>
            {time.compareDates(coach.lateLogDeadline(d), todayLocal()) >= 0
              ? t('pastLog.closedDay', { date: dayLabel(d, language) })
              : t('pastLog.closedDayOld', { date: dayLabel(d, language), days: coach.BACKFILL_DAYS })}
          </Text>
        </View>
      ))}
    </View>
  );
}

type DateKey = 'today' | 'yesterday' | 'pick';

/** "Hôm nay / Hôm qua / Chọn ngày" chips; the third opens a list of the last 30 days. */
export function DateChips({ value, today, onChange }: { value: time.LocalDate; today: time.LocalDate; onChange: (date: time.LocalDate) => void }) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const [language] = useLanguage();
  const [picking, setPicking] = useState(false);
  const yesterday = time.addDays(today, -1);
  const key: DateKey = value === today ? 'today' : value === yesterday ? 'yesterday' : 'pick';
  const chips: { key: DateKey; title: string; sub: string; onPress: () => void }[] = [
    { key: 'today', title: t('pastLog.date.today'), sub: dayLabel(today, language), onPress: () => onChange(today) },
    { key: 'yesterday', title: t('pastLog.date.yesterday'), sub: dayLabel(yesterday, language), onPress: () => onChange(yesterday) },
    {
      key: 'pick',
      title: t('pastLog.date.pick'),
      sub: key === 'pick' ? dayLabel(value, language) : t('pastLog.date.pickSub'),
      onPress: () => setPicking(true),
    },
  ];
  return (
    <>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('pastLog.date.label')} style={styles.chipRow}>
        {chips.map((c) => {
          const on = key === c.key;
          return (
            <Pressable
              key={c.key}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={`${c.title}, ${c.sub}`}
              onPress={() => {
                haptics.selection();
                c.onPress();
              }}
              style={({ pressed }) => [
                styles.dateChip,
                { backgroundColor: on ? colors.tint : colors.fill, opacity: pressed ? 0.7 : 1 },
              ]}>
              <Text variant="subheadline" weight="600" color={on ? 'onTint' : 'label'} numberOfLines={1}>
                {c.title}
              </Text>
              <Text variant="caption" color={on ? 'onTint' : 'secondary'} numberOfLines={1}>
                {c.sub}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <BottomSheet
        visible={picking}
        onClose={() => setPicking(false)}
        title={t('pastLog.date.pickerTitle')}
        maxHeight={0.8}
        headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={() => setPicking(false)} />}>
        <GroupedList>
          {pickableDates(today).map((d) => (
            <ListRow
              key={d}
              title={dayLabel(d, language)}
              value={d === today ? t('pastLog.date.today') : d === yesterday ? t('pastLog.date.yesterday') : undefined}
              trailing={d === value ? <SymbolIcon name="checkmark" size={16} color="tint" /> : undefined}
              onPress={() => {
                onChange(d);
                setPicking(false);
              }}
            />
          ))}
        </GroupedList>
      </BottomSheet>
    </>
  );
}

/**
 * Overlap with another session dated around `date` (cancelled ones ignored). Offers a start right
 * after the other session. Renders nothing until the day's sessions are known.
 */
export function OverlapNote({
  date,
  slot,
  excludeId,
  showNone = false,
  onStartAt,
}: {
  date: time.LocalDate;
  slot: SessionWindow;
  excludeId?: string;
  showNone?: boolean;
  onStartAt: (startMin: number) => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const [language] = useLanguage();
  const around = useSessionsAround(date);
  if (!around.data) return null;
  const hit = overlapWith(
    slot,
    around.data.filter((s) => s.id !== excludeId)
  );
  if (!hit) {
    return showNone ? (
      <View style={styles.inline}>
        <SymbolIcon name="checkmark" size={16} color="success" />
        <Text variant="footnote" color="secondary">
          {t('pastLog.overlap.none')}
        </Text>
      </View>
    ) : null;
  }
  const fixMin = startAfter(hit.session, date, deviceTimeZone());
  return (
    <View style={[styles.notice, { backgroundColor: colors.warningSoft }]} accessibilityLiveRegion="polite">
      <SymbolIcon name="exclamationmark.triangle.fill" size={18} color="warning" />
      <View style={styles.flex}>
        <Text variant="subheadline" weight="600">
          {t('pastLog.overlap.title', { minutes: hit.minutes })}
        </Text>
        <Text variant="footnote" color="secondary">
          {t('pastLog.overlap.body', {
            name: hit.session.plannedName ?? t('session.quickTitle'),
            from: formatTime(hit.session.startedAt, language),
            to: formatTime(hit.session.endedAt, language),
          })}
        </Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => onStartAt(fixMin)} hitSlop={4} style={styles.link}>
        <Text variant="footnote" weight="600" color="tint">
          {t('pastLog.overlap.fix', { time: time.formatTimeOfDay(fixMin) })}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 18,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 24, paddingHorizontal: 9, borderRadius: 12 },
  chipRow: { flexDirection: 'row', gap: spacing.sm },
  dateChip: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderRadius: radii.field,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: { minHeight: MIN_TOUCH, maxWidth: 120, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
});
