import { notifications } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useNotificationText } from '@/features/notifications/text';
import { IconButton } from '@/features/pwa/components/BannerParts';
import { useActiveRest } from '@/features/rest/api';
import { useHolidayAhead } from '@/features/workout/calendar/useHolidayAhead';
import { kv } from '@/lib/storage';
import { Button, Card, FadeIn, Text, spacing } from '@/ui';

/**
 * "Mai nghỉ lễ: …" (WRK-48), on today's page the whole day before a public holiday that has planned
 * sessions. It only tells: what to do with them is up to the user, on the Train tab. Same words as
 * the notification. Render it with `key={userId}`: what was hidden is read from the device once.
 */
export function HolidayNotice({ userId, today }: { userId: string; today: string }) {
  const { t } = useTranslation('today');
  const router = useRouter();
  const ahead = useHolidayAhead(today);
  const rest = useActiveRest();
  const textOf = useNotificationText();
  const hiddenKey = `aurafit.today.holiday.${userId}`;
  const [hiddenFor, setHiddenFor] = useState(() => kv.getString(hiddenKey));

  if (!ahead || rest.isLoading || rest.period || hiddenFor === ahead.holiday.from) return null;
  const text = textOf({ kind: 'workout_reminder', params: notifications.holidayParams(ahead) });
  const hide = () => {
    kv.setString(hiddenKey, ahead.holiday.from);
    setHiddenFor(ahead.holiday.from);
  };
  return (
    <FadeIn>
      <Card style={styles.card}>
        <View style={styles.head}>
          <Text variant="headline" accessibilityRole="header" style={styles.flex}>
            {text.title}
          </Text>
          <IconButton symbol="xmark" label={t('notice.dismiss')} onPress={hide} secondary />
        </View>
        <Text variant="subheadline" color="secondary">
          {text.body}
        </Text>
        <Button
          title={text.action}
          variant="tinted"
          size="medium"
          onPress={() => router.navigate(`/train?date=${ahead.firstDate}` as Href)}
        />
      </Card>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
