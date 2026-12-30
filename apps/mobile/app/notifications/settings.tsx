import { time, workout } from '@aurafit/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { currentTrainingRules, useClientConfig } from '@/features/appConfig/api';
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
import {
  NOTIFICATION_CHANNELS,
  channelOf,
  timerPushOn,
  withChannel,
  withTimerPush,
  type NotificationChannel,
  type NotificationTopic,
} from '@/features/notifications/kinds';
import { getPermissionState, type PermissionState } from '@/features/notifications/permission';
import { disablePush, enablePush, getPushStatus, sendTestPush } from '@/features/notifications/push';
import type { PushStatus } from '@/features/notifications/pushLogic';
import type { TimerPushKind } from '@/features/notifications/timerPush';
import { useAuth } from '@/lib/auth';
import {
  BottomSheet,
  Button,
  Card,
  FadeIn,
  GroupedList,
  ListRow,
  MIN_TOUCH,
  Screen,
  Skeleton,
  Stepper,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

const STEP = 30;
const fmtTime = (min: number) => time.formatTimeOfDay(min);
const stepperSkeleton = <Skeleton width={176} height={MIN_TOUCH} radius={radii.pill} />;

const GROUPS: { key: 'mine' | 'coach' | 'health' | 'friends'; topics: NotificationTopic[] }[] = [
  { key: 'mine', topics: ['notes'] },
  { key: 'coach', topics: ['meal', 'achievements', 'boss', 'weekly'] },
  { key: 'health', topics: ['water', 'weigh', 'workout'] },
  { key: 'friends', topics: ['friends'] },
];

const TOPIC_ICON: Record<NotificationTopic, SFSymbol> = {
  notes: 'note.text',
  meal: 'fork.knife',
  achievements: 'star.fill',
  boss: 'target',
  weekly: 'clock.arrow.circlepath',
  water: 'drop.fill',
  weigh: 'scalemass.fill',
  workout: 'dumbbell.fill',
  friends: 'person.2.fill',
};

const CHANNEL_ICON: Record<NotificationChannel, SFSymbol> = {
  push: 'bell.fill',
  inbox: 'tray.and.arrow.down.fill',
  off: 'minus.circle',
};

/** Timers that end while the phone is locked, and the forgotten workout (WRK-46): pushed only, never stored in the inbox. */
const TIMERS: { kind: TimerPushKind; key: 'rest' | 'workout' | 'focus'; icon: SFSymbol }[] = [
  { kind: 'rest_done', key: 'rest', icon: 'dumbbell.fill' },
  { kind: 'workout_idle', key: 'workout', icon: 'flag' },
  { kind: 'focus_done', key: 'focus', icon: 'clock' },
];

/**
 * Cài đặt thông báo (NTF-02, NotifSettingsChannels.dc.html). On top this device's push state
 * (NTF-03): a switch and "Gửi thử". Then one row per type; a tap opens a sheet with three
 * channels – push + inbox, inbox only, off. Timers are push-only, so they get a plain switch.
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
  // The admin's rule for a forgotten workout; before it loads, the last one this device saw.
  const clientConfig = useClientConfig().data;
  const trainingRules = clientConfig ? (clientConfig.training?.body ?? workout.DEFAULT_TRAINING_RULES) : currentTrainingRules();
  const [perm, setPerm] = useState<PermissionState | null>(null);
  const [push, setPush] = useState<PushStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [picking, setPicking] = useState<NotificationTopic | null>(null);
  // The sheet keeps its text while it slides out.
  const [lastPicked, setLastPicked] = useState<NotificationTopic>('meal');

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
  const setChannel = (topic: NotificationTopic, channel: NotificationChannel) => {
    if (channelOf(topic, prefs) !== channel) updatePrefs.mutate(withChannel(prefs, topic, channel), { onError });
  };
  const setTimer = (kind: TimerPushKind, on: boolean) =>
    updatePrefs.mutate({ pushMutedTopics: withTimerPush(prefs.pushMutedTopics, kind, on) }, { onError });
  const openPicker = (topic: NotificationTopic) => {
    setLastPicked(topic);
    setPicking(topic);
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

        {GROUPS.map((g, gi) => (
          <GroupedList
            key={g.key}
            header={t(`notifications:settings.groups.${g.key}`)}
            footer={gi === GROUPS.length - 1 ? t('notifications:settings.channelNote') : undefined}>
            {g.topics.map((topic) => {
              const label = t(`notifications:settings.topics.${topic}.label`);
              const channel = channelOf(topic, prefs);
              const channelLabel = t(`notifications:settings.channels.${channel}.short`);
              return (
                <ListRow
                  key={topic}
                  icon={TOPIC_ICON[topic]}
                  title={label}
                  subtitle={t(`notifications:settings.topics.${topic}.sub`)}
                  subtitleLines={3}
                  chevron
                  disabled={!canEdit}
                  accessibilityLabel={`${label}, ${channelLabel}`}
                  accessibilityHint={t('notifications:settings.channels.hint')}
                  onPress={() => !loading && openPicker(topic)}
                  trailing={
                    loading ? (
                      <Skeleton width={56} height={20} radius={radii.tile} />
                    ) : (
                      <Text
                        variant="subheadline"
                        weight={channel === 'push' ? '600' : '400'}
                        color={channel === 'push' ? 'tint' : channel === 'inbox' ? 'secondary' : 'tertiary'}
                        numberOfLines={1}>
                        {channelLabel}
                      </Text>
                    )
                  }
                />
              );
            })}
          </GroupedList>
        ))}

        {Platform.OS === 'web' ? (
          <GroupedList header={t('notifications:settings.groups.timers')} footer={t('notifications:settings.timersNote')}>
            {TIMERS.map(({ kind, key, icon }) => {
              const label = t(`notifications:settings.timers.${key}.label`);
              const offForAll = kind === 'workout_idle' && !trainingRules.remind;
              return (
                <ListRow
                  key={kind}
                  icon={icon}
                  title={label}
                  subtitle={
                    offForAll
                      ? t('notifications:settings.timers.workout.off')
                      : key === 'workout'
                        ? t('notifications:settings.timers.workout.sub', { minutes: trainingRules.remindAfterMin })
                        : t(`notifications:settings.timers.${key}.sub`)
                  }
                  subtitleLines={3}
                  trailing={
                    loading ? (
                      <Skeleton width={51} height={31} radius={radii.pill} />
                    ) : (
                      <ThemedSwitch
                        value={timerPushOn(kind, prefs.pushMutedTopics)}
                        disabled={!canEdit}
                        unavailable={offForAll}
                        accessibilityLabel={label}
                        onValueChange={(v) => setTimer(kind, v)}
                      />
                    )
                  }
                />
              );
            })}
          </GroupedList>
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
      </Screen>

      <BottomSheet
        visible={picking !== null}
        onClose={() => setPicking(null)}
        title={t(`notifications:settings.topics.${lastPicked}.label`)}>
        <View style={styles.sheet} accessibilityRole="radiogroup">
          <Text variant="subheadline" color="secondary">
            {t(`notifications:settings.topics.${lastPicked}.sub`)}
          </Text>
          <View style={[styles.options, { backgroundColor: colors.surfaceNested }]}>
            {NOTIFICATION_CHANNELS.map((channel, i) => {
              const selected = channelOf(lastPicked, prefs) === channel;
              const name = t(`notifications:settings.channels.${channel}.label`);
              const about = t(`notifications:settings.channels.${channel}.sub`);
              return (
                <Pressable
                  key={channel}
                  accessibilityRole="radio"
                  accessibilityLabel={`${name}. ${about}`}
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    haptics.selection();
                    setChannel(lastPicked, channel);
                    setPicking(null);
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null,
                    { opacity: pressed ? 0.6 : 1 },
                  ]}>
                  <SymbolIcon name={CHANNEL_ICON[channel]} size={22} color={selected ? colors.tintText : colors.secondaryLabel} />
                  <View style={styles.optionTexts}>
                    <Text variant="body" weight={selected ? '600' : '400'}>
                      {name}
                    </Text>
                    <Text variant="footnote" color="secondary">
                      {about}
                    </Text>
                  </View>
                  {selected ? <SymbolIcon name="checkmark" size={18} color={colors.tintText} weight="semibold" /> : <View style={styles.checkGap} />}
                </Pressable>
              );
            })}
          </View>
          {Platform.OS === 'web' && device !== 'on' ? (
            <Text variant="footnote" color="secondary">
              {t('notifications:settings.channels.deviceOff')}
            </Text>
          ) : null}
        </View>
      </BottomSheet>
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
  sheet: { gap: spacing.md, paddingBottom: spacing.sm },
  options: { borderRadius: radii.group, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 64 },
  optionTexts: { flex: 1, gap: 2 },
  checkGap: { width: 18 },
});
