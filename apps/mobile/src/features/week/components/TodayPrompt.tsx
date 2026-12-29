import { coach, time } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { openCheckin } from '@/features/checkin/store';
import { localNowMin } from '@/features/coach/lib/clock';
import { IconButton } from '@/features/pwa/components/BannerParts';
import { useActiveRest } from '@/features/rest/api';
import { kv } from '@/lib/storage';
import { Card, FadeIn, LineIcon, MIN_TOUCH, Text, spacing, useTheme } from '@/ui';

import { useCheckinToday, usePlanWeek, useWeeklyMeeting } from '../hooks';
import { pickTodayPrompt } from '../prompt';

/**
 * One slim row above the score: the morning check-in, else the weekly meeting (board GC1). It never
 * shows before everything is known, so it does not flash for somebody who already answered.
 * Render it with `key={userId}`: what was hidden is read from the device once.
 */
export function TodayPrompt({ userId, today }: { userId: string; today: string }) {
  const { t } = useTranslation('today');
  const { colors } = useTheme();
  const router = useRouter();
  const checkin = useCheckinToday();
  const meeting = useWeeklyMeeting();
  const { start } = usePlanWeek();
  const rest = useActiveRest();
  const checkinKey = `aurafit.today.checkin-hidden.${userId}`;
  const meetingKey = `aurafit.today.meeting-hidden.${userId}`;
  const [checkinHiddenFor, setCheckinHiddenFor] = useState(() => kv.getString(checkinKey));
  const [meetingHiddenFor, setMeetingHiddenFor] = useState(() => kv.getString(meetingKey));

  if (!checkin.known || rest.isLoading || meeting.isLoading) return null;
  const prompt = pickTodayPrompt({
    today,
    nowMin: localNowMin(),
    checkedIn: checkin.checkedIn,
    checkinHiddenFor,
    meeting: meeting.due,
    meetingHiddenFor,
    resting: rest.period !== null,
  });
  if (!prompt) return null;

  const isCheckin = prompt.kind === 'checkin';
  const title = isCheckin
    ? t('prompt.checkin')
    : t('prompt.meeting', { week: coach.planWeekOf(start ?? prompt.weekStart, prompt.weekStart).week });
  // From Monday on the meeting is about last week.
  const isLate = !isCheckin && prompt.weekStart < time.startOfWeek(today);
  const sub = t(isCheckin ? 'prompt.checkinSub' : isLate ? 'prompt.meetingSubLate' : 'prompt.meetingSub');
  const open = () => (isCheckin ? openCheckin() : router.push('/plan/meeting' as Href));
  const hide = () => {
    if (isCheckin) {
      kv.setString(checkinKey, today);
      setCheckinHiddenFor(today);
    } else {
      kv.setString(meetingKey, prompt.weekStart);
      setMeetingHiddenFor(prompt.weekStart);
    }
  };

  return (
    <FadeIn>
      <Card style={styles.card}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityHint={sub}
          onPress={open}
          style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
          <LineIcon name={isCheckin ? 'sunrise.fill' : 'clock.arrow.circlepath'} color={colors.tint} />
          <View style={styles.flex}>
            <Text variant="body" weight="600">
              {title}
            </Text>
            <Text variant="footnote" color="secondary">
              {sub}
            </Text>
          </View>
        </Pressable>
        <IconButton symbol="xmark" label={t(isCheckin ? 'prompt.hideToday' : 'prompt.later')} onPress={hide} secondary />
      </Card>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH },
  flex: { flex: 1 },
});
