import { time } from '@aurafit/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import { useCoachSettings, usePendingCoachSettings, useUpdateCoachSettings } from '@/features/coach/api';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { timeToMin } from '@/features/coach/lib/clock';
import {
  DEFAULT_NOTIFICATION_PREFS,
  MAX_REMINDERS_MAX,
  MAX_REMINDERS_MIN,
  useNotificationPrefs,
  useUpdateNotificationPrefs,
} from '@/features/notifications/api';
import { IconTile } from '@/features/notifications/components';
import type { NotificationTopic } from '@/features/notifications/kinds';
import { getPermissionState, type PermissionState } from '@/features/notifications/permission';
import { disablePush, enablePush, getPushStatus, sendTestPush } from '@/features/notifications/push';
import type { PushStatus } from '@/features/notifications/pushLogic';
import { useAuth } from '@/lib/auth';
import {
  Button,
  Card,
  FadeIn,
  GroupedList,
  ListRow,
  MIN_TOUCH,
  Screen,
  Skeleton,
  Stepper,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const STEP = 30;
const fmtTime = (min: number) => time.formatTimeOfDay(min);
const stepperSkeleton = <Skeleton width={176} height={MIN_TOUCH} radius={radii.pill} />;

const GROUPS: { key: 'coach' | 'health' | 'friends'; topics: NotificationTopic[] }[] = [
  { key: 'coach', topics: ['meal', 'achievements', 'boss', 'weekly'] },
  { key: 'health', topics: ['water', 'weigh'] },
  { key: 'friends', topics: ['friends'] },
];

/**
 * Cài đặt thông báo (NTF-02, NotifSettings.dc.html). Channels: the in-app inbox always; push
 * (NTF-03) per device – the card on top shows this device's state, a switch and "Gửi thử".
 */
export default function NotificationSettingsScreen() {
  const { t } = useTranslation(['notifications', 'settings', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const prefsQuery = useNotificationPrefs();
  const updatePrefs = useUpdateNotificationPrefs();
  const settings = useCoachSettings();
  const updateCoach = useUpdateCoachSettings();
  const pending = usePendingCoachSettings();
  const [perm, setPerm] = useState<PermissionState | null>(null);
  const [push, setPush] = useState<PushStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  // Re-read the browser / OS answer whenever the screen comes back (after the priming screen).
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void getPermissionState().then((p) => alive && setPerm(p));
      void getPushStatus().then((s) => alive && setPush(s));
      return () => {
        alive = false;
      };
    }, []),
  );

  const prefs = prefsQuery.data ?? DEFAULT_NOTIFICATION_PREFS;
  const s = settings.data && pending ? { ...settings.data, ...pending } : settings.data;
  const canEdit = !!user;
  const loading = prefsQuery.isLoading || settings.isLoading;
  const quietStart = timeToMin(s?.quiet_start, 22 * 60 + 30);
  const quietEnd = timeToMin(s?.quiet_end, 6 * 60 + 30);

  const onError = () => {
    haptics.error();
    void dialog.notify({ title: t('notifications:settings.saveError') });
  };
  const setMuted = (topic: NotificationTopic, on: boolean) => {
    const muted = new Set(prefs.mutedTopics);
    if (on) muted.delete(topic);
    else muted.add(topic);
    updatePrefs.mutate({ mutedTopics: [...muted] }, { onError });
  };

  const timeStepper = (label: string, value: number, onChange: (v: number) => void) =>
    settings.isLoading ? (
      stepperSkeleton
    ) : (
      <Stepper
        value={value}
        onChange={(v) => onChange(((v % 1440) + 1440) % 1440)}
        step={STEP}
        format={fmtTime}
        accessibilityLabel={label}
        decrementLabel={t('settings:earlier')}
        incrementLabel={t('settings:later')}
      />
    );

  const permAction =
    perm === 'default' || perm === 'denied' || perm === 'needs_install' ? t(`notifications:settings.push.action.${perm}`) : null;
  // Web with the permission granted: this device is either registered for push or switched off.
  const device = perm === 'granted' && (push === 'on' || push === 'off') ? push : null;
  const permGood = perm === 'granted' && device !== 'off';
  const cardKey = device ?? perm;

  const togglePush = async (on: boolean) => {
    setPushBusy(true);
    try {
      if (!on) {
        await disablePush({ remember: true });
        setPush('off');
        return;
      }
      const result = await enablePush();
      if (result === 'on') {
        haptics.success();
        setPush('on');
      } else if (result === 'denied') {
        setPerm(await getPermissionState()); // taken back in the device settings meanwhile
      } else {
        haptics.error();
        void dialog.notify({ title: t('notifications:settings.push.enableError') });
      }
    } finally {
      setPushBusy(false);
    }
  };

  const testPush = async () => {
    setTesting(true);
    try {
      const result = await sendTestPush();
      if (result === 'sent') haptics.success();
      else haptics.error();
      void dialog.notify({ title: t(`notifications:settings.push.testResult.${result}`) });
      if (result === 'not_registered') setPush(await getPushStatus());
    } finally {
      setTesting(false);
    }
  };

  return (
    <>
      <BackHeader />
      <Screen title={t('notifications:settings.title')}>
        {perm && cardKey ? (
          <FadeIn>
            <Card style={styles.permCard}>
              <View style={styles.permHead}>
                <IconTile symbol="bell.fill" color={permGood ? colors.icon.mint : colors.icon.orange} />
                <View style={styles.permTexts}>
                  <View style={styles.permTitleRow}>
                    <Text variant="headline">{t('notifications:settings.push.title')}</Text>
                    <View style={[styles.tag, { backgroundColor: permGood ? colors.tintSoft : colors.fill }]}>
                      <Text variant="caption" weight="600" color={permGood ? 'tint' : 'secondary'}>
                        {t(`notifications:settings.push.tags.${cardKey}`)}
                      </Text>
                    </View>
                  </View>
                  <Text variant="subheadline" color="secondary">
                    {t(`notifications:settings.push.body.${cardKey}`)}
                  </Text>
                </View>
              </View>
              {permAction ? (
                <Button
                  title={permAction}
                  variant={perm === 'default' ? 'filled' : 'gray'}
                  onPress={() => router.push('/notifications/permission')}
                />
              ) : null}
              {device ? (
                <View style={styles.deviceRow}>
                  <Text variant="body" style={styles.deviceLabel}>
                    {t('notifications:settings.push.device')}
                  </Text>
                  <ThemedSwitch
                    value={device === 'on'}
                    disabled={pushBusy || !canEdit}
                    accessibilityLabel={t('notifications:settings.push.device')}
                    onValueChange={(v) => void togglePush(v)}
                  />
                </View>
              ) : null}
              {device === 'on' ? (
                <Button
                  title={t('notifications:settings.push.test')}
                  variant="gray"
                  size="medium"
                  symbol="bell.fill"
                  loading={testing}
                  disabled={pushBusy}
                  onPress={() => void testPush()}
                />
              ) : null}
            </Card>
          </FadeIn>
        ) : null}

        <GroupedList header={t('notifications:settings.rhythm')} footer={t('notifications:settings.rhythmNote')}>
          <ListRow
            title={t('settings:quietStart')}
            trailing={timeStepper(t('settings:quietStart'), quietStart, (v) =>
              canEdit && updateCoach.mutate({ quiet_start: fmtTime(v) }, { onError }),
            )}
          />
          <ListRow
            title={t('settings:quietEnd')}
            trailing={timeStepper(t('settings:quietEnd'), quietEnd, (v) =>
              canEdit && updateCoach.mutate({ quiet_end: fmtTime(v) }, { onError }),
            )}
          />
          <ListRow
            title={t('notifications:settings.maxPerDay')}
            trailing={
              prefsQuery.isLoading ? (
                stepperSkeleton
              ) : (
                <Stepper
                  value={prefs.maxRemindersPerDay}
                  min={MAX_REMINDERS_MIN}
                  max={MAX_REMINDERS_MAX}
                  onChange={(v) => canEdit && updatePrefs.mutate({ maxRemindersPerDay: v }, { onError })}
                  format={(v) => t('notifications:settings.maxValue', { count: v })}
                  accessibilityLabel={t('notifications:settings.maxPerDay')}
                  decrementLabel={t('common:actions.decrease')}
                  incrementLabel={t('common:actions.increase')}
                />
              )
            }
          />
        </GroupedList>

        {GROUPS.map((g) => (
          <GroupedList key={g.key} header={t(`notifications:settings.groups.${g.key}`)}>
            {g.topics.map((topic) => {
              const label = t(`notifications:settings.topics.${topic}.label`);
              const on = !prefs.mutedTopics.includes(topic);
              return (
                <ListRow
                  key={topic}
                  title={label}
                  subtitle={t(`notifications:settings.topics.${topic}.sub`)}
                  trailing={
                    loading ? (
                      <Skeleton width={51} height={31} radius={radii.pill} />
                    ) : (
                      <ThemedSwitch
                        value={on}
                        disabled={!canEdit}
                        accessibilityLabel={label}
                        onValueChange={(v) => setMuted(topic, v)}
                      />
                    )
                  }
                />
              );
            })}
          </GroupedList>
        ))}

        <Text variant="footnote" color="secondary" style={styles.note}>
          {t('notifications:settings.channelNote')}
        </Text>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  permCard: { gap: spacing.md },
  permHead: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  permTexts: { flex: 1, gap: spacing.xs },
  permTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.pill },
  deviceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH },
  deviceLabel: { flex: 1 },
  note: { paddingHorizontal: spacing.lg },
});
