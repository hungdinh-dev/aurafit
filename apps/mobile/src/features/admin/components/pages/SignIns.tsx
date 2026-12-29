import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { SkeletonRows, Text } from '@/ui';

import { useAdminSignIns, type AdminRange, type AdminSignIn } from '../../insights';
import { signInDevice, signInMethodLabel } from '../../people';
import { parseAdminRole } from '../../roles';
import { Pill, useAdminFormat } from '../common';
import { AdminDataPage, DataSection, DataTable, DayBars, RangeControl, StatTiles, useAdminPageOpen } from '../data';

/** Sign-in history of all accounts (ADM-06): successful sign-ins only. */
export function SignIns() {
  const { t } = useTranslation(['adminPeople', 'adminStats', 'admin']);
  const fmt = useAdminFormat();
  const open = useAdminPageOpen('signIns');
  const [days, setDays] = useState<AdminRange>(30);
  const q = useAdminSignIns(days, open);

  const first = q.data?.pages[0];
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const noData = t('adminStats:page.noData');

  const device = (r: AdminSignIn) => signInDevice(r.user_agent, { app: t('signIns.appDevice'), unknown: noData });
  const method = (r: AdminSignIn) => signInMethodLabel(r.method, { email: t('signIns.emailMethod'), unknown: noData });
  const adminRole = (r: AdminSignIn) => {
    if (!r.admin_role) return null;
    const role = parseAdminRole(r.admin_role);
    return <Pill tone="neutral" label={role ? t(`admin:roles.${role}`) : r.admin_role} />;
  };
  const newDevice = (r: AdminSignIn) => (r.new_device ? <Pill tone="warning" label={t('signIns.newDevice')} /> : null);

  return (
    <AdminDataPage
      page="signIns"
      group={t('adminStats:groups.security')}
      title={t('adminStats:pages.signIns')}
      query={q}
      updatedAt={first?.generated_at}
      controls={<RangeControl value={days} onChange={setDays} />}>
      {() =>
        !first || q.isPlaceholderData ? (
          <SkeletonRows rows={5} subtitle />
        ) : (
          <>
            <StatTiles
              tiles={[
                { label: t('signIns.totals.signIns'), value: fmt.number(first.totals.sign_ins) },
                { label: t('signIns.totals.last24h'), value: fmt.number(first.totals.last_24h) },
                { label: t('signIns.totals.users'), value: fmt.number(first.totals.users) },
                { label: t('signIns.totals.newDevices'), value: fmt.number(first.totals.new_devices) },
              ]}
            />
            <DataSection title={t('signIns.byDay')}>
              <DayBars
                days={first.by_day.map((d) => ({ date: d.date, value: d.sign_ins }))}
                accessibilityLabel={t('signIns.byDayA11y', { total: fmt.number(first.totals.sign_ins) })}
                empty={t('signIns.byDayEmpty')}
              />
            </DataSection>
            <DataTable
              title={t('signIns.listTitle')}
              note={t('signIns.note')}
              rows={rows}
              rowKey={(r) => `${r.at}-${r.user_code}`}
              columns={[
                { key: 'time', label: t('signIns.time'), width: 130, render: (r) => fmt.dateTime(r.at) },
                {
                  key: 'user',
                  label: t('signIns.user'),
                  flex: 1.2,
                  render: (r) => (
                    <View style={styles.cell}>
                      <Text variant="footnote" weight="600">
                        {r.user_code}
                      </Text>
                      <Text variant="caption" color="secondary">
                        {r.email_masked ?? noData}
                      </Text>
                      {adminRole(r)}
                    </View>
                  ),
                },
                { key: 'device', label: t('signIns.device'), flex: 1, render: device },
                { key: 'method', label: t('signIns.method'), width: 90, render: method },
                { key: 'ip', label: t('signIns.ip'), width: 120, render: (r) => r.ip_masked ?? noData },
                { key: 'flag', label: t('signIns.flag'), width: 120, render: newDevice },
              ]}
              phone={(r) => ({
                title: `${r.user_code} · ${device(r)}`,
                subtitle: `${fmt.dateTime(r.at)} · ${method(r)}\n${r.email_masked ?? noData} · ${r.ip_masked ?? noData}`,
                trailing:
                  r.admin_role || r.new_device ? (
                    <View style={styles.pills}>
                      {newDevice(r)}
                      {adminRole(r)}
                    </View>
                  ) : undefined,
              })}
              empty={t('signIns.empty')}
              more={{ hasMore: q.hasNextPage, loading: q.isFetchingNextPage, onPress: () => void q.fetchNextPage() }}
            />
          </>
        )
      }
    </AdminDataPage>
  );
}

const styles = StyleSheet.create({
  cell: { gap: 2 },
  pills: { alignItems: 'flex-end', gap: 4 },
});
