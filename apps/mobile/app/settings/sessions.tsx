import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';

import {
  useMySessions,
  useRevokeSession,
  useSignInHistory,
  useSignOutOtherDevices,
  type HistoryRow,
  type SessionRow,
} from '@/features/account/api';
import {
  Badge,
  Notice,
  Section,
  accountErrorMessage,
  currentDeviceInfo,
  deviceSymbol,
  useAccountFormat,
} from '@/features/account/components';
import { isMissingBackend } from '@/features/account/errors';
import { parseUserAgent } from '@/features/account/userAgent';
import { isStandaloneWebApp } from '@/features/auth/platform';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { useAuth } from '@/lib/auth';
import {
  Button,
  Card,
  FadeIn,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  SkeletonRows,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

type Tab = 'devices' | 'history';

const HISTORY_DAYS = 30;

/** Phiên đăng nhập & lịch sử – Sessions.dc.html (screen 56 · ACC-02). */
export default function SessionsScreen() {
  const { t } = useTranslation(['account', 'common']);
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'history' ? 'history' : 'devices');
  const { user } = useAuth();
  const sessions = useMySessions();
  const history = useSignInHistory(HISTORY_DAYS);
  const signOutOthers = useSignOutOtherDevices();

  const others = (sessions.data ?? []).filter((s) => !s.is_current);

  const fail = (error: unknown) => {
    haptics.error();
    void dialog.notify({ title: accountErrorMessage(error, t) });
  };

  const fmt = useAccountFormat();
  const confirmSignOutOthers = async () => {
    const names = [...new Set(others.map((s) => fmt.device(s.user_agent)))];
    const ok = await dialog.confirm({
      title: t('signOut.othersTitle'),
      message:
        names.length > 0 && names.length <= 3
          ? t('signOut.othersNamedBody', { names: names.join(', ') })
          : t('signOut.othersBody'),
      confirmLabel: t('signOut.confirm'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    signOutOthers.mutate(undefined, {
      onSuccess: () => {
        haptics.success();
        void dialog.notify({ title: t('signOut.othersDone') });
      },
      onError: fail,
    });
  };

  const refreshing = tab === 'devices' ? sessions.isRefetching : history.isRefetching;
  const refresh = () => void (tab === 'devices' ? sessions.refetch() : history.refetch());

  return (
    <>
      <BackHeader />
      <Screen
        title={t('sessions.title')}
        scrollProps={user ? { refreshControl: <RefreshControl refreshing={refreshing} onRefresh={refresh} /> } : undefined}>
        <SegmentedControl
          accessibilityLabel={t('sessions.tabs')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'devices', label: t('sessions.devices') },
            { value: 'history', label: t('sessions.history') },
          ]}
        />
        {!user ? <Notice text={t('previewNote')} symbol="person.crop.circle.fill" /> : null}
        {user && tab === 'devices' ? (
          <DevicesTab
            rows={sessions.data}
            // First fetch only (signed in ⇒ the query is enabled; refetches keep the list).
            loading={sessions.isLoading}
            unavailable={sessions.isError}
            unavailableText={isMissingBackend(sessions.error) ? t('sessions.devicesUnavailable') : t('errors.network')}
            others={others}
            signingOutOthers={signOutOthers.isPending}
            onSignOutOthers={() => void confirmSignOutOthers()}
            onError={fail}
          />
        ) : null}
        {user && tab === 'history' ? (
          <HistoryTab
            rows={history.data}
            loading={history.isLoading}
            unavailableText={
              history.isError
                ? isMissingBackend(history.error)
                  ? t('sessions.historyUnavailable')
                  : t('errors.network')
                : null
            }
            signingOutOthers={signOutOthers.isPending}
            onSignOutOthers={() => void confirmSignOutOthers()}
          />
        ) : null}
      </Screen>
    </>
  );
}

function DevicesTab({
  rows,
  loading,
  unavailable,
  unavailableText,
  others,
  signingOutOthers,
  onSignOutOthers,
  onError,
}: {
  rows: SessionRow[] | undefined;
  loading: boolean;
  unavailable: boolean;
  unavailableText: string;
  others: SessionRow[];
  signingOutOthers: boolean;
  onSignOutOthers: () => void;
  onError: (error: unknown) => void;
}) {
  const { t } = useTranslation(['account', 'common']);
  const { colors } = useTheme();
  const fmt = useAccountFormat();
  const revoke = useRevokeSession();
  const current = rows?.find((s) => s.is_current);
  const info = current?.user_agent ? parseUserAgent(current.user_agent) : currentDeviceInfo();
  const installed = isStandaloneWebApp();

  const confirmRevoke = async (row: SessionRow) => {
    const device = fmt.device(row.user_agent);
    const ok = await dialog.confirm({
      title: t('sessions.signOutDeviceTitle', { device }),
      message: t('sessions.signOutDeviceBody'),
      confirmLabel: t('signOut.confirm'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    revoke.mutate(row.id, {
      onSuccess: () => {
        haptics.success();
        void dialog.notify({ title: t('sessions.signedOutDevice', { device }) });
      },
      onError,
    });
  };

  const currentDetail = [t('sessions.active'), current?.ip_masked, installed ? t('sessions.installed') : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      {unavailable ? <Notice text={unavailableText} /> : null}

      <Section title={t('sessions.thisDevice')}>
        <Card style={styles.current}>
          <View style={[styles.deviceTile, { backgroundColor: colors.tintSoft }]}>
            <SymbolIcon name={deviceSymbol(info.kind)} size={24} color={colors.tintText} />
          </View>
          <View style={styles.flex}>
            <Text variant="headline">{fmt.deviceOf(info)}</Text>
            <Text variant="footnote" color="secondary">
              {currentDetail}
            </Text>
          </View>
          <Badge label={t('sessions.thisDevice')} tone="accent" />
        </Card>
      </Section>

      {unavailable ? null : loading ? (
        <SkeletonRows rows={2} icon subtitle value header />
      ) : (
        <FadeIn>
          <GroupedList header={t('sessions.otherDevices')} footer={others.length === 0 ? t('sessions.noOthers') : undefined}>
            {others.map((row) => {
              const device = fmt.device(row.user_agent);
              const detail = [t('sessions.lastActive', { when: fmt.when(row.last_active_at ?? row.created_at) }), row.ip_masked]
                .filter(Boolean)
                .join(' · ');
              return (
                <ListRow
                  key={row.id}
                  icon={deviceSymbol(parseUserAgent(row.user_agent).kind)}
                  iconColor={colors.icon.gray}
                  title={device}
                  subtitle={detail}
                  trailing={
                    <Button
                      title={t('sessions.signOutDevice')}
                      variant="gray"
                      size="small"
                      loading={revoke.isPending && revoke.variables === row.id}
                      accessibilityLabel={t('sessions.signOutDeviceA11y', { device })}
                      onPress={() => void confirmRevoke(row)}
                    />
                  }
                />
              );
            })}
          </GroupedList>
        </FadeIn>
      )}

      {unavailable || others.length > 0 ? (
        <Button
          title={t('signOut.others')}
          variant="tinted"
          destructive
          block
          symbol="rectangle.portrait.and.arrow.right"
          loading={signingOutOthers}
          onPress={onSignOutOthers}
        />
      ) : null}

      <Text variant="footnote" color="secondary" style={styles.note}>
        {t('sessions.devicesNote')}
      </Text>
    </>
  );
}

function HistoryTab({
  rows,
  loading,
  unavailableText,
  signingOutOthers,
  onSignOutOthers,
}: {
  rows: HistoryRow[] | undefined;
  loading: boolean;
  unavailableText: string | null;
  signingOutOthers: boolean;
  onSignOutOthers: () => void;
}) {
  const { t } = useTranslation('account');
  const { colors } = useTheme();
  const fmt = useAccountFormat();

  let list: React.ReactNode;
  if (unavailableText) list = <Notice text={unavailableText} />;
  else if (loading || !rows) {
    list = <SkeletonRows rows={4} icon subtitle value header />;
  } else {
    list = (
      <FadeIn>
        <GroupedList
          header={t('sessions.historyCount', { count: rows.length })}
          footer={rows.length === 0 ? t('sessions.historyEmpty') : undefined}>
          {rows.map((row) => {
            const status = row.is_current
              ? t('sessions.thisDevice')
              : row.is_active
                ? t('sessions.stillSignedIn')
                : t('sessions.signedOut');
            const detail = [fmt.when(row.signed_in_at), fmt.method(row.method), row.ip_masked].filter(Boolean).join(' · ');
            return (
              <ListRow
                key={row.id}
                icon={deviceSymbol(parseUserAgent(row.user_agent).kind)}
                iconColor={row.is_current ? colors.icon.green : colors.icon.gray}
                title={fmt.device(row.user_agent)}
                subtitle={detail}
                value={status}
              />
            );
          })}
        </GroupedList>
      </FadeIn>
    );
  }

  const steps = [
    { title: t('sessions.protectSignOut'), detail: t('sessions.protectSignOutDetail'), action: true },
    { title: t('sessions.protectGoogle'), detail: t('sessions.protectGoogleDetail'), action: false },
    { title: t('methods.passkey'), detail: t('sessions.protectLater'), action: false },
  ];

  return (
    <>
      {list}
      <Section title={t('sessions.notMe')} note={t('sessions.historyNote')}>
        <Card style={styles.steps}>
          <Text variant="headline" accessibilityRole="header">
            {t('sessions.protectTitle')}
          </Text>
          {steps.map((step, i) => (
            <View key={step.title} style={styles.step}>
              <View
                style={[styles.stepNumber, { backgroundColor: colors.fill }]}
                accessible
                accessibilityLabel={t('sessions.stepA11y', { n: i + 1 })}>
                <Text variant="footnote" weight="700">
                  {String(i + 1)}
                </Text>
              </View>
              <View style={styles.flex}>
                <Text variant="subheadline" weight="600">
                  {step.title}
                </Text>
                <Text variant="footnote" color="secondary">
                  {step.detail}
                </Text>
              </View>
              {step.action ? (
                <Button
                  title={t('sessions.doNow')}
                  variant="tinted"
                  size="small"
                  loading={signingOutOthers}
                  accessibilityLabel={t('sessions.protectSignOut')}
                  onPress={onSignOutOthers}
                />
              ) : null}
            </View>
          ))}
        </Card>
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  current: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  deviceTile: {
    width: 44,
    height: 44,
    borderRadius: radii.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { paddingHorizontal: spacing.lg },
  steps: { gap: spacing.lg },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
