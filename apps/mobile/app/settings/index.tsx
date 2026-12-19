import { health, time } from '@aurafit/core';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, View } from 'react-native';

import { useAdminRole } from '@/features/admin/api';
import { ThemedSwitch } from '@/features/appearance/components';
import { useAppearance } from '@/features/appearance/store';
import {
  StrictnessLockedError,
  useCoachSettings,
  usePendingCoachSettings,
  useUpdateCoachSettings,
  type CoachSettingsPatch,
} from '@/features/coach/api';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { STRICTNESS_LEVELS, VOICES, asStrictness, asVoice } from '@/features/coach/insights';
import { localNowMin, localToday, timeToMin } from '@/features/coach/lib/clock';
import { ActivityBonusSettingRow } from '@/features/energy/components/ActivityBonusSettingRow';
import { ACTIVITY_KCAL_ROUTE } from '@/features/energy/useEnergyText';
import { useWaterToday, useWeighIns } from '@/features/health/api';
import { cancelWaterReminders, remindersAvailable, scheduleWaterReminders } from '@/features/health/reminders';
import { appleHealthSource } from '@/features/health/sources';
import { useUnreadNotificationCount } from '@/features/notifications/api';
import { NOTIFICATIONS_ROUTE } from '@/features/notifications/routes';
import { useMyProfile } from '@/features/profile/api';
import { useActiveRest } from '@/features/rest/api';
import { useUpdateProfile } from '@/features/settings/api';
import { usePrefs, type Prefs } from '@/features/settings/prefs';
import { applyUpdate, checkForUpdateNow, currentBuild } from '@/features/pwa/serviceWorker';
import { useInstallEntry } from '@/features/pwa/useInstallEntry';
import { LANGUAGES, useLanguage } from '@/i18n';
import { useAuth, useSignOut } from '@/lib/auth';
import {
  FadeIn,
  GroupedList,
  ListRow,
  MIN_TOUCH,
  Screen,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonRows,
  SkeletonText,
  Stepper,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const STEP = 30;
const fmt = (min: number) => time.formatTimeOfDay(min);

// First-load placeholders sized like the controls they stand in for (no jump when data arrives).
/** Stepper with a value: 44 + 12 + 64 + 12 + 44. */
const STEPPER_WIDTH = 176;
/** Two 64-pt segments + the 2-pt track padding. */
const CHARACTER_WIDTH = 132;
const SEGMENTED_HEIGHT = 36;
const stepperSkeleton = <Skeleton width={STEPPER_WIDTH} height={MIN_TOUCH} radius={radii.pill} />;
const switchSkeleton = <Skeleton width={51} height={31} radius={radii.pill} />;

/** Cài đặt (ONB-02, ONB-04, NUT-12, HLT-01, COA-07; entry rows for NTF-01/02 and COA-09/10). */
export default function SettingsScreen() {
  const { t } = useTranslation(['settings', 'coach', 'common', 'health', 'account', 'tools', 'help', 'admin']);
  const router = useRouter();
  const { colors } = useTheme();
  const themePreference = useAppearance((a) => a.theme);
  const { user, devPreview } = useAuth();
  const [language, setLanguage] = useLanguage();
  const profile = useMyProfile();
  const updateProfile = useUpdateProfile();
  const settings = useCoachSettings();
  const update = useUpdateCoachSettings();
  const signOut = useSignOut();
  const install = useInstallEntry();
  const build = Platform.OS === 'web' ? currentBuild() : null;
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const prefs = usePrefs();
  const today = localToday();
  const water = useWaterToday(today);
  const weighIns = useWeighIns(30);
  // Admin role of this account (null for normal users): shows the "Quản trị" group. The server
  // checks the role again on every admin call.
  const adminRole = useAdminRole().data;
  // NTF-01 / COA-09 entry rows: unread count and "resting" state as the row values.
  const unreadNotifications = useUnreadNotificationCount();
  const resting = useActiveRest().period !== null;

  // While changes are saving, show them already (the controls would otherwise sit still until the refetch).
  const pendingPatch = usePendingCoachSettings();
  const s = settings.data && pendingPatch ? { ...settings.data, ...pendingPatch } : settings.data;
  const coachLoading = settings.isLoading;
  const canEdit = !!user && !!s;
  const strictness = asStrictness(s?.strictness);
  const voice = asVoice(s?.voice);
  const quietStart = timeToMin(s?.quiet_start, 22 * 60 + 30);
  const quietEnd = timeToMin(s?.quiet_end, 6 * 60 + 30);
  const workStart = s?.work_start ? timeToMin(s.work_start, 9 * 60) : null;
  const workEnd = s?.work_end ? timeToMin(s.work_end, 17 * 60 + 30) : null;

  const patch = (p: CoachSettingsPatch) =>
    update.mutate(p, {
      onError: (e) => {
        haptics.error();
        void dialog.notify({
          title: e instanceof StrictnessLockedError ? t('coach:strictnessLocked') : t('settings:saveError'),
        });
      },
    });

  /** `unavailable`: the feature doesn't exist on this platform – drawn off/greyed, stored value kept. */
  const switchRow = (key: keyof Prefs, title: string, onChange?: (v: boolean) => void, unavailable = false) => (
    <ListRow
      key={key}
      title={title}
      trailing={
        <ThemedSwitch
          value={prefs[key]}
          unavailable={unavailable}
          accessibilityLabel={title}
          onValueChange={(v) => {
            prefs.set(key, v);
            onChange?.(v);
          }}
        />
      }
    />
  );

  const onWaterReminders = (enabled: boolean) => {
    if (!enabled) {
      void cancelWaterReminders();
      return;
    }
    const weight = weighIns.data?.at(-1)?.weightKg;
    if (!weight) return;
    void scheduleWaterReminders({
      enabled,
      nowMin: localNowMin(),
      consumedMl: water.data ?? 0,
      targetMl: health.waterTargetMl({ weightKg: weight }),
      strictness,
      quietStartMin: quietStart,
      quietEndMin: quietEnd,
      title: t('health:reminders.waterTitle'),
      body: t('health:reminders.waterBody'),
    }).catch(() => {});
  };

  const timeStepper = (label: string, value: number, onChange: (v: number) => void) =>
    coachLoading ? (
      stepperSkeleton
    ) : (
      <FadeIn>
        <Stepper
          value={value}
          onChange={(v) => onChange(((v % 1440) + 1440) % 1440)}
          step={STEP}
          format={fmt}
          accessibilityLabel={label}
          decrementLabel={t('settings:earlier')}
          incrementLabel={t('settings:later')}
        />
      </FadeIn>
    );
  /** Spinner on the work-hours row whose change is saving. */
  const workHoursSaving = !!pendingPatch && 'work_start' in pendingPatch;
  const characterSaving = updateProfile.isPending;
  const character = characterSaving ? updateProfile.variables.character : profile.data?.character;

  // Account row value (Settings.dc.html): how the user signs in.
  const signInMethod = user
    ? user.identities?.some((i) => i.provider === 'google') || user.app_metadata.providers?.includes('google')
      ? t('account:methods.google')
      : t('account:email.label')
    : devPreview
      ? t('settings:devPreview')
      : undefined;

  /** "Kiểm tra cập nhật" (web): the update banner only shows once the app notices a deploy. */
  const onCheckUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    const result = await checkForUpdateNow();
    setCheckingUpdate(false);
    if (result === 'latest') {
      void dialog.notify({
        title: t('settings:appUpdate.latestTitle'),
        message: t('settings:appUpdate.latestBody', { build: (build ?? '').slice(0, 7) }),
      });
    } else if (result === 'offline') {
      void dialog.notify({ title: t('settings:appUpdate.offlineTitle'), message: t('settings:appUpdate.offlineBody') });
    } else {
      const available = result === 'available';
      const ok = await dialog.confirm({
        title: t(available ? 'settings:appUpdate.availableTitle' : 'settings:appUpdate.unknownTitle'),
        message: t(available ? 'settings:appUpdate.availableBody' : 'settings:appUpdate.unknownBody'),
        confirmLabel: t('settings:appUpdate.reload'),
        cancelLabel: t('settings:appUpdate.later'),
      });
      if (ok) applyUpdate();
    }
  };

  const confirmSignOut = async () => {
    const ok = await dialog.confirm({
      title: t('settings:signOutTitle'),
      message: t('settings:signOutBody'),
      confirmLabel: t('settings:signOut'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    // This device only (Account.dc.html); "sign out everywhere" lives in Settings → Account.
    if (ok) signOut.mutate('local');
  };

  return (
    <>
      <BackHeader />
      <Screen title={t('settings:title')}>
        <GroupedList header={t('settings:account')}>
          <ListRow
            title={t('settings:accountSecurity')}
            value={signInMethod}
            onPress={() => router.push('/settings/account')}
          />
          <ListRow
            title={t('settings:language')}
            trailing={
              <SegmentedControl
                accessibilityLabel={t('settings:language')}
                segmentWidth={56}
                value={language}
                onChange={(l) => void setLanguage(l)}
                options={LANGUAGES.map((l) => ({
                  value: l,
                  label: t(`common:language.${l}Short`),
                  accessibilityLabel: t(`common:language.${l}`),
                }))}
              />
            }
          />
          <ListRow
            title={t('settings:character')}
            trailing={
              profile.isLoading ? (
                <Skeleton width={CHARACTER_WIDTH} height={SEGMENTED_HEIGHT} radius={10} />
              ) : (
                <FadeIn style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  {characterSaving ? <ActivityIndicator color={colors.secondaryLabel} /> : null}
                  <SegmentedControl
                    accessibilityLabel={t('settings:character')}
                    segmentWidth={64}
                    value={character === 'mira' ? 'mira' : 'kai'}
                    onChange={(c) => {
                      if (user) updateProfile.mutate({ character: c, character_name: c === 'mira' ? 'Mira' : 'Kai' });
                    }}
                    options={[
                      { value: 'kai', label: 'Kai' },
                      { value: 'mira', label: 'Mira' },
                    ]}
                  />
                </FadeIn>
              )
            }
          />
          <ListRow
            title={t('settings:appearance.title')}
            value={t(`settings:appearance.themes.${themePreference}`)}
            onPress={() => router.push('/settings/appearance')}
          />
        </GroupedList>

        {!canEdit && !coachLoading ? (
          <Text variant="footnote" color="secondary">
            {t('settings:previewNote')}
          </Text>
        ) : null}

        <View style={{ gap: 6 }}>
          <Text variant="footnote" color="secondary" style={{ paddingHorizontal: spacing.lg }}>
            {t('settings:groups.coach')}
          </Text>
          {coachLoading ? (
            <SkeletonGroup style={{ gap: 6 }}>
              <Skeleton height={SEGMENTED_HEIGHT} radius={10} />
              <Skeleton height={SEGMENTED_HEIGHT} radius={10} />
            </SkeletonGroup>
          ) : (
            <FadeIn style={{ gap: 6 }}>
              <SegmentedControl
                accessibilityLabel={t('settings:strictness')}
                value={strictness}
                onChange={(v) => canEdit && patch({ strictness: v })}
                options={STRICTNESS_LEVELS.map((l) => ({ value: l, label: t(`coach:strictness.${l}`) }))}
              />
              <SegmentedControl
                accessibilityLabel={t('settings:voice')}
                value={voice}
                onChange={(v) => canEdit && patch({ voice: v })}
                options={VOICES.map((v) => ({ value: v, label: t(`coach:voices.${v}`) }))}
              />
            </FadeIn>
          )}
        </View>

        <GroupedList footer={t('settings:coachNote')}>
          <ListRow
            title={t('settings:freeDays')}
            trailing={
              coachLoading ? (
                stepperSkeleton
              ) : (
                <FadeIn>
                  <Stepper
                    value={s?.free_days_per_week ?? 1}
                    onChange={(v) => canEdit && patch({ free_days_per_week: v })}
                    min={0}
                    max={3}
                    format={(v) => String(v)}
                    accessibilityLabel={t('settings:freeDays')}
                    decrementLabel={t('common:actions.decrease')}
                    incrementLabel={t('common:actions.increase')}
                  />
                </FadeIn>
              )
            }
          />
          <ListRow
            title={t('settings:freeDayMode')}
            trailing={
              coachLoading ? (
                switchSkeleton
              ) : (
                <FadeIn>
                  <ThemedSwitch
                    value={s?.free_day_mode !== 'no_compensate'}
                    disabled={!canEdit}
                    accessibilityLabel={t('settings:freeDayMode')}
                    onValueChange={(v) => patch({ free_day_mode: v ? 'compensate' : 'no_compensate' })}
                  />
                </FadeIn>
              )
            }
          />
          {/* COA-09 / COA-10 (RestMode.dc.html). */}
          <ListRow
            icon="moon.fill"
            iconColor={colors.icon.indigo}
            title={t('settings:entries.rest')}
            subtitle={resting ? undefined : t('settings:entries.restSub')}
            value={resting ? t('settings:entries.resting') : undefined}
            onPress={() => router.push('/settings/rest-mode')}
          />
        </GroupedList>

        <GroupedList header={t('settings:quietHours')} footer={t('settings:remindersNote')}>
          <ListRow
            title={t('settings:quietStart')}
            trailing={timeStepper(t('settings:quietStart'), quietStart, (v) => canEdit && patch({ quiet_start: fmt(v) }))}
          />
          <ListRow
            title={t('settings:quietEnd')}
            trailing={timeStepper(t('settings:quietEnd'), quietEnd, (v) => canEdit && patch({ quiet_end: fmt(v) }))}
          />
        </GroupedList>

        {coachLoading ? (
          // One row or three: unknown until the settings arrive.
          <View style={{ gap: 6 }}>
            <Text variant="footnote" color="secondary" accessibilityRole="header" style={{ paddingHorizontal: spacing.lg }}>
              {t('settings:workHours')}
            </Text>
            <SkeletonRows rows={1} value />
          </View>
        ) : (
          <FadeIn>
            <GroupedList header={t('settings:workHours')}>
              {workStart != null && workEnd != null ? (
                <>
                  <ListRow
                    title={t('settings:workStart')}
                    trailing={timeStepper(t('settings:workStart'), workStart, (v) => canEdit && patch({ work_start: fmt(v) }))}
                  />
                  <ListRow
                    title={t('settings:workEnd')}
                    trailing={timeStepper(t('settings:workEnd'), workEnd, (v) => canEdit && patch({ work_end: fmt(v) }))}
                  />
                  <ListRow
                    title={t('settings:clearWorkHours')}
                    destructive
                    disabled={!canEdit || workHoursSaving}
                    trailing={workHoursSaving ? <ActivityIndicator color={colors.secondaryLabel} /> : undefined}
                    onPress={() => patch({ work_start: null, work_end: null })}
                  />
                </>
              ) : (
                <ListRow
                  title={t('settings:setWorkHours')}
                  value={workHoursSaving ? undefined : t('settings:notSet')}
                  disabled={!canEdit || workHoursSaving}
                  trailing={workHoursSaving ? <ActivityIndicator color={colors.secondaryLabel} /> : undefined}
                  onPress={() => patch({ work_start: '09:00', work_end: '17:30' })}
                />
              )}
            </GroupedList>
          </FadeIn>
        )}

        <GroupedList header={t('settings:groups.nutrition')}>
          {switchRow('showFiber', t('settings:showFiber'))}
          {switchRow('showSodium', t('settings:showSodium'))}
          <ActivityBonusSettingRow />
          <ListRow
            icon="info.circle"
            title={t('health:energy.howTitle')}
            subtitle={t('health:energy.howSubtitle')}
            onPress={() => router.push(ACTIVITY_KCAL_ROUTE)}
          />
          <ListRow
            title={t('settings:photoQuota')}
            value={coachLoading ? undefined : s ? String(s.photo_quota_per_day) : '—'}
            trailing={coachLoading ? <SkeletonText variant="subheadline" width={24} /> : undefined}
          />
          <ListRow
            icon="plus.forwardslash.minus"
            iconColor={colors.icon.blue}
            title={t('tools:entry.title')}
            subtitle={t('tools:entry.subtitle')}
            onPress={() => router.push('/tools/tdee')}
          />
          {/* Entry survey again (redo mode): saves a new goal + targets, keeps history. */}
          <ListRow
            icon="arrow.clockwise"
            iconColor={colors.icon.mint}
            title={t('settings:redoPlan')}
            subtitle={t('settings:redoPlanSubtitle')}
            onPress={() => router.push('/survey?mode=redo')}
          />
        </GroupedList>

        <GroupedList
          header={t('settings:groups.reminders')}
          footer={remindersAvailable ? t('settings:remindersNote') : t('settings:remindersWeb')}>
          {/* NTF-01 / NTF-02: in-app inbox and its settings. */}
          <ListRow
            icon="bell.fill"
            iconColor={colors.icon.orange}
            title={t('settings:entries.notifications')}
            subtitle={t('settings:entries.notificationsSub')}
            value={unreadNotifications > 0 ? String(unreadNotifications) : undefined}
            onPress={() => router.push(NOTIFICATIONS_ROUTE)}
          />
          {/* Device-scheduled reminders exist in the native build only. On the web every type is chosen
              in the notification settings (push / inbox / off), so no dead switches here. */}
          {remindersAvailable ? switchRow('waterReminders', t('settings:waterReminders'), onWaterReminders) : null}
          {remindersAvailable ? switchRow('weighReminders', t('settings:weighReminders')) : null}
          {remindersAvailable ? switchRow('mealReminders', t('settings:mealReminders')) : null}
        </GroupedList>

        {adminRole ? (
          <GroupedList header={t('settings:groups.admin')}>
            <ListRow
              icon="lock.shield.fill"
              iconColor={colors.icon.indigo}
              title={t('settings:adminEntry')}
              value={t(`admin:roles.${adminRole}`)}
              onPress={() => router.push('/admin')}
            />
          </GroupedList>
        ) : null}

        <GroupedList header={t('settings:groups.privacy')}>
          {/* HealthKit does not exist in browsers. */}
          {Platform.OS === 'web' ? null : (
            <ListRow
              icon="heart.fill"
              iconColor={colors.icon.pink}
              title={t('settings:appleHealth')}
              value={appleHealthSource.isAvailable() ? t('health:apple.connected') : t('health:apple.notConnected')}
              onPress={() => router.push('/health/apple-health')}
            />
          )}
          <ListRow
            icon="scalemass.fill"
            iconColor={colors.icon.teal}
            title={t('settings:health')}
            onPress={() => router.push('/health/log')}
          />
          <ListRow
            icon="hand.raised.fill"
            iconColor={colors.icon.indigo}
            title={t('settings:privacyData')}
            value={t('settings:privacyDataValue')}
            onPress={() => router.push('/settings/privacy')}
          />
          {/* Web only (null on iOS): install as an app, screen 37. */}
          {Platform.OS === 'web' ? (
            <ListRow
              icon="arrow.clockwise"
              iconColor={colors.icon.blue}
              title={t('settings:appUpdate.title')}
              value={checkingUpdate ? t('settings:appUpdate.checking') : build ? t('settings:appUpdate.build', { build: build.slice(0, 7) }) : undefined}
              onPress={() => void onCheckUpdate()}
            />
          ) : null}
          {install ? <ListRow icon="plus.app" iconColor={colors.icon.green} title={install.title} value={install.value} onPress={install.open} /> : null}
          <ListRow
            icon="questionmark.circle.fill"
            iconColor={colors.icon.teal}
            title={t('help:entry.title')}
            subtitle={t('help:entry.subtitle')}
            onPress={() => router.push('/help')}
          />
          <ListRow title={t('settings:signOut')} destructive onPress={() => void confirmSignOut()} />
        </GroupedList>
      </Screen>
    </>
  );
}
