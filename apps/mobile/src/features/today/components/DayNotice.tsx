import { coach, time } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useClosedDays } from '@/features/coach/api';
import { useFormat } from '@/features/coach/lib/format';
import { viewFromClosedRow } from '@/features/coach/scoreBreakdown';
import { useIntakeByDay } from '@/features/nutrition/api';
import { IconButton } from '@/features/pwa/components/BannerParts';
import { useHideNumbers } from '@/features/rest/api';
import { kv } from '@/lib/storage';
import { Button, Card, FadeIn, Text, spacing } from '@/ui';

import { pickDayNotice } from '../dayNotice';

/**
 * One card about earlier days, on today's page only: "Hai ngày liền ghi khá ít" (NUT-01, a question,
 * never a warning) or the days that can still be logged so the streak goes on (COA-02).
 * Both can be hidden. Render it with `key={userId}`: what was hidden is read from the device once.
 */
export function DayNotice({
  userId,
  today,
  streak,
  floorKcal,
}: {
  userId: string;
  today: string;
  streak: number;
  floorKcal: number | null;
}) {
  const { t } = useTranslation('today');
  const router = useRouter();
  const f = useFormat();
  const hide = useHideNumbers();
  const from = time.addDays(today, -coach.BACKFILL_DAYS);
  const yesterday = time.addDays(today, -1);
  const closed = useClosedDays(from, yesterday);
  const intake = useIntakeByDay(from, yesterday);
  const answeredKey = `aurafit.today.light-days.${userId}`;
  const [answeredFor, setAnsweredFor] = useState(() => kv.getString(answeredKey));
  const openHiddenKey = `aurafit.today.open-days.${userId}`;
  const [openHiddenFor, setOpenHiddenFor] = useState(() => kv.getString(openHiddenKey));

  if (!closed.data || !intake.data || hide.isLoading) return null;
  const notice = pickDayNotice({
    today,
    closed: closed.data.map(viewFromClosedRow),
    intake: intake.data,
    floorKcal,
    answeredFor,
    openHiddenFor,
    hideScores: hide.hideScores,
  });
  if (!notice) return null;

  const openDiary = (date: string) => router.push({ pathname: '/diary', params: { date } });

  if (notice.kind === 'open_days') {
    const texts = { dates: notice.dates.map(f.dayMonth).join(', '), deadline: f.dayMonth(notice.deadline) };
    const dismiss = () => {
      const newest = notice.dates.at(-1) ?? yesterday;
      kv.setString(openHiddenKey, newest);
      setOpenHiddenFor(newest);
    };
    return (
      <FadeIn>
        <Card style={styles.card}>
          <View style={styles.head}>
            <Text variant="subheadline" style={styles.flex}>
              {streak > 0 ? t('notice.openDays', { ...texts, days: streak }) : t('notice.openDaysNoStreak', texts)}
            </Text>
            <IconButton symbol="xmark" label={t('notice.dismiss')} onPress={dismiss} secondary />
          </View>
          <Button
            title={t('notice.backfill')}
            variant="tinted"
            size="medium"
            onPress={() => openDiary(notice.dates[0] ?? yesterday)}
          />
        </Card>
      </FadeIn>
    );
  }

  const answer = () => {
    kv.setString(answeredKey, notice.to);
    setAnsweredFor(notice.to);
  };
  const days = { a: f.dayMonth(notice.from), b: f.dayMonth(notice.to) };
  return (
    <FadeIn>
      <Card style={styles.card}>
        <View style={styles.head}>
          <Text variant="headline" accessibilityRole="header" style={styles.flex}>
            {t('notice.lightTitle')}
          </Text>
          <IconButton symbol="xmark" label={t('notice.dismiss')} onPress={answer} secondary />
        </View>
        <Text variant="subheadline" color="secondary">
          {hide.hideNumbers || floorKcal === null
            ? t('notice.lightBodyNoKcal', days)
            : t('notice.lightBody', { ...days, kcal: f.num(floorKcal) })}
        </Text>
        <View style={styles.actions}>
          <Button
            title={t('notice.lightMissing')}
            variant="tinted"
            size="medium"
            onPress={() => {
              answer();
              openDiary(notice.to);
            }}
          />
          <Button
            title={t('notice.lightPlan')}
            variant="gray"
            size="medium"
            onPress={() => {
              answer();
              router.navigate('/plan' as Href);
            }}
          />
        </View>
      </Card>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
