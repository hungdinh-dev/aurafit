import { time } from '@aurafit/core';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useCoachSettings } from '@/features/coach/api';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { timeToMin } from '@/features/coach/lib/clock';
import { DEFAULT_NOTIFICATION_PREFS, useNotificationPrefs, useUpdateNotificationPrefs } from '@/features/notifications/api';
import { IconTile } from '@/features/notifications/components';
import { NOTIFICATIONS_ROUTE } from '@/features/notifications/routes';
import { getPermissionState, requestPermission, storedPermission, type PermissionState } from '@/features/notifications/permission';
import { enablePush, getPushStatus } from '@/features/notifications/push';
import type { EnablePushResult } from '@/features/notifications/pushLogic';
import { useAuth } from '@/lib/auth';
import {
  Button,
  Card,
  FadeIn,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  SkeletonCard,
  SymbolIcon,
  Text,
  haptics,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

type Platform = 'ios' | 'android';
const STEPS = ['s1', 's2', 's3', 's4'] as const;

/**
 * Xin quyền thông báo (NTF-03 priming, PermissionPrime.dc.html). Asks the browser / OS, stores the
 * answer and – on the web – registers this device for push right away (features/notifications/push).
 */
export default function NotificationPermissionScreen() {
  const { t } = useTranslation(['notifications', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const prefs = useNotificationPrefs().data ?? DEFAULT_NOTIFICATION_PREFS;
  const settings = useCoachSettings().data;
  const updatePrefs = useUpdateNotificationPrefs();
  const [state, setState] = useState<PermissionState | null>(null);
  const [asking, setAsking] = useState(false);
  const [platform, setPlatform] = useState<Platform>('ios');
  const [rechecked, setRechecked] = useState(false);
  /** Web: did registering this device for push work? null = not tried / not applicable (native). */
  const [push, setPush] = useState<EnablePushResult | null>(null);

  useEffect(() => {
    let alive = true;
    void getPermissionState().then((p) => alive && setState(p));
    // Already allowed earlier: show whether this device is really registered.
    void getPushStatus().then((s) => alive && s === 'on' && setPush('on'));
    return () => {
      alive = false;
    };
  }, []);

  const remember = (p: PermissionState) => {
    if (user) updatePrefs.mutate({ pushPermission: storedPermission(p), pushPermissionAt: new Date().toISOString() });
  };

  const ask = async () => {
    setAsking(true);
    try {
      const p = await requestPermission();
      setState(p);
      remember(p);
      if (p === 'granted') {
        haptics.success();
        setPush(await enablePush());
      }
    } finally {
      setAsking(false);
    }
  };

  const recheck = async () => {
    const p = await getPermissionState();
    setState(p);
    setRechecked(true);
    if (p !== 'denied') remember(p);
    if (p === 'granted') setPush(await enablePush());
  };

  const later = () => (router.canGoBack() ? router.back() : router.replace(NOTIFICATIONS_ROUTE));
  const quiet = {
    from: time.formatTimeOfDay(timeToMin(settings?.quiet_start, 22 * 60 + 30)),
    to: time.formatTimeOfDay(timeToMin(settings?.quiet_end, 6 * 60 + 30)),
  };

  const benefit = (key: 'notes' | 'water' | 'meal' | 'news', symbol: SFSymbol, color: string) => (
    <ListRow
      key={key}
      icon={symbol}
      iconDataColor={color}
      title={t(`permission.push.benefits.${key}.title`)}
      subtitle={t(`permission.push.benefits.${key}.body`)}
    />
  );

  const inboxRow = (
    <GroupedList>
      <ListRow
        icon="bell.fill"
        iconDataColor={colors.icon.blue}
        title={t('permission.denied.inboxTitle')}
        subtitle={t('permission.denied.inboxBody')}
        onPress={() => router.replace(NOTIFICATIONS_ROUTE)}
      />
    </GroupedList>
  );

  return (
    <>
      <BackHeader />
      <Screen>
        {state === null ? (
          <SkeletonCard />
        ) : state === 'default' || state === 'granted' ? (
          <FadeIn style={styles.stack}>
            <View style={styles.hero}>
              <IconTile symbol="bell.fill" color={colors.icon.mint} size={64} />
              <Text variant="largeTitle" align="center" accessibilityRole="header">
                {t('permission.push.title')}
              </Text>
              <Text variant="body" color="secondary" align="center">
                {t('permission.push.lead')}
              </Text>
            </View>
            <Card level="nested" style={styles.nowCard}>
              <SymbolIcon name="tray.and.arrow.down.fill" size={18} color="tint" />
              <Text variant="subheadline" style={styles.flex}>
                {t('permission.push.now')}
              </Text>
            </Card>
            <GroupedList header={t('permission.push.soon')}>
              {benefit('notes', 'note.text', colors.icon.blue)}
              {benefit('water', 'drop.fill', colors.data.water)}
              {benefit('meal', 'fork.knife', colors.icon.orange)}
              {benefit('news', 'rosette', colors.icon.indigo)}
            </GroupedList>
            <View style={styles.limit}>
              <SymbolIcon name="shield.fill" size={18} color="tint" />
              <Text variant="footnote" color="secondary" style={styles.flex}>
                {t('permission.push.limit', { count: prefs.maxRemindersPerDay, from: quiet.from, to: quiet.to })}
              </Text>
            </View>
            {state === 'granted' ? (
              <View style={styles.actions}>
                <View style={styles.granted} accessibilityRole="text" accessibilityLiveRegion="polite">
                  <SymbolIcon name="checkmark.circle.fill" size={20} color="success" />
                  <Text variant="headline" color="success">
                    {push === 'on' ? t('permission.push.granted') : t('permission.push.grantedNoPush')}
                  </Text>
                </View>
                {push === 'error' ? (
                  <Text variant="footnote" color="secondary" align="center">
                    {t('permission.push.enableError')}
                  </Text>
                ) : null}
                <Button title={t('permission.push.chooseKinds')} variant="tinted" onPress={() => router.replace('/notifications/settings')} />
              </View>
            ) : (
              <View style={styles.actions}>
                <Button title={t('permission.push.grant')} loading={asking} onPress={() => void ask()} />
                <Text variant="footnote" color="secondary" align="center">
                  {t('permission.push.grantHint')}
                </Text>
                <Button title={t('permission.later')} variant="plain" onPress={later} />
              </View>
            )}
          </FadeIn>
        ) : state === 'needs_install' ? (
          <FadeIn style={styles.stack}>
            <View style={styles.hero}>
              <IconTile symbol="plus.app" color={colors.icon.green} size={64} />
              <Text variant="largeTitle" align="center" accessibilityRole="header">
                {t('permission.install.title')}
              </Text>
              <Text variant="body" color="secondary" align="center">
                {t('permission.install.lead')}
              </Text>
            </View>
            <GroupedList>
              <ListRow
                icon="plus.app"
                iconDataColor={colors.icon.mint}
                title={t('permission.install.stepTitle')}
                subtitle={t('permission.install.stepBody')}
              />
            </GroupedList>
            <View style={styles.actions}>
              <Button title={t('permission.install.guide')} onPress={() => router.push('/install')} />
              <Button title={t('permission.install.inbox')} variant="gray" onPress={() => router.replace(NOTIFICATIONS_ROUTE)} />
              <Button title={t('permission.later')} variant="plain" onPress={later} />
            </View>
          </FadeIn>
        ) : state === 'denied' ? (
          <FadeIn style={styles.stack}>
            <View style={styles.hero}>
              <IconTile symbol="bell.fill" color={colors.icon.red} size={64} />
              <Text variant="largeTitle" align="center" accessibilityRole="header">
                {t('permission.denied.title')}
              </Text>
              <Text variant="body" color="secondary" align="center">
                {t('permission.denied.lead')}
              </Text>
            </View>
            <SegmentedControl
              accessibilityLabel={t('permission.denied.platform')}
              value={platform}
              onChange={setPlatform}
              options={(['ios', 'android'] as const).map((p) => ({ value: p, label: t(`permission.denied.platforms.${p}`) }))}
            />
            <Card style={styles.steps}>
              {STEPS.map((s, i) => (
                <View key={s} style={styles.step}>
                  <View style={[styles.stepNo, { backgroundColor: colors.tintSoft }]}>
                    <Text variant="footnote" weight="700" color="tint">
                      {i + 1}
                    </Text>
                  </View>
                  <Text variant="subheadline" style={styles.flex}>
                    {t(`permission.denied.steps.${platform}.${s}`)}
                  </Text>
                </View>
              ))}
            </Card>
            {inboxRow}
            <View style={styles.actions}>
              <Button
                title={rechecked ? t('permission.denied.stillOff') : t('permission.denied.recheck')}
                onPress={() => void recheck()}
              />
              <Button title={t('permission.later')} variant="plain" onPress={later} />
            </View>
          </FadeIn>
        ) : (
          <FadeIn style={styles.stack}>
            <View style={styles.hero}>
              <IconTile symbol="bell.fill" color={colors.icon.gray} size={64} />
              <Text variant="largeTitle" align="center" accessibilityRole="header">
                {t('permission.unsupported.title')}
              </Text>
              <Text variant="body" color="secondary" align="center">
                {t('permission.unsupported.lead')}
              </Text>
            </View>
            {inboxRow}
            <Button title={t('permission.later')} variant="plain" onPress={later} />
          </FadeIn>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  hero: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.md },
  nowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  limit: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingHorizontal: spacing.sm },
  actions: { gap: spacing.sm },
  granted: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: 50 },
  steps: { gap: spacing.md },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  stepNo: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
