import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, SkeletonRows, Text, TextField, spacing } from '@/ui';

import { USER_FILTERS, useAdminUsers, type AdminUserRow, type UserFilter } from '../../insights';
import { dayAtNoon, providerLabel } from '../../people';
import { parseAdminRole } from '../../roles';
import { Pill, useAdminFormat } from '../common';
import { AdminDataPage, DataTable, useAdminPageOpen } from '../data';
import { FilterBar } from './FeedbackInbox';

/** Accounts (ADM-03, list only): exact search, filters, no row action and no health data. */
export function UsersList() {
  const { t } = useTranslation(['adminPeople', 'adminStats', 'admin']);
  const fmt = useAdminFormat();
  const open = useAdminPageOpen('users');
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const q = useAdminUsers(query, filter, open);

  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const counts = q.data?.pages[0]?.counts;
  const total = q.data?.pages[0]?.total;
  const noData = t('adminStats:page.noData');

  // Only on submit, never while typing: each search is written to the audit log.
  const search = () => {
    const next = text.trim();
    if (!next) return;
    setFilter('all');
    if (next === query && filter === 'all') void q.refetch();
    else setQuery(next);
  };
  const clear = () => {
    setText('');
    setQuery('');
  };

  const name = (u: AdminUserRow) => (u.username ? `@${u.username}` : t('users.noUsername'));
  const lastActive = (u: AdminUserRow) => (u.last_active_on ? fmt.date(dayAtNoon(u.last_active_on)) : t('users.never'));
  const status = (u: AdminUserRow) => {
    const role = parseAdminRole(u.admin_role);
    return (
      <View style={styles.pills}>
        <Pill
          tone={u.status === 'banned' ? 'danger' : u.status === 'deleting' ? 'warning' : 'accent'}
          label={
            u.status !== 'deleting'
              ? t(`users.statuses.${u.status}`)
              : u.deletes_at
                ? t('users.statuses.deleting', { date: fmt.date(u.deletes_at) })
                : t('users.statuses.deletingNoDate')
          }
        />
        {u.admin_role ? <Pill tone="neutral" label={role ? t(`admin:roles.${role}`) : u.admin_role} /> : null}
      </View>
    );
  };

  return (
    <AdminDataPage
      page="users"
      group={t('adminStats:groups.people')}
      title={t('adminStats:pages.users')}
      query={q}
      controls={
        <View style={styles.controls}>
          <View style={styles.searchBlock}>
            <View style={styles.searchRow}>
              <View style={styles.flex}>
                <TextField
                  accessibilityLabel={t('users.searchLabel')}
                  placeholder={t('users.searchPlaceholder')}
                  value={text}
                  onChangeText={setText}
                  onSubmitEditing={search}
                  returnKeyType="search"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                />
              </View>
              <Button
                title={t('users.search')}
                variant="gray"
                size="medium"
                disabled={!text.trim()}
                loading={!!query && q.isFetching}
                onPress={search}
                style={styles.searchButton}
              />
            </View>
            <Text variant="footnote" color="secondary">
              {t('users.searchHelp')}
            </Text>
            {query ? <Button title={t('users.clear')} variant="plain" size="medium" onPress={clear} /> : null}
          </View>
          <FilterBar
            label={t('users.filterLabel')}
            value={filter}
            onChange={(next) => {
              clear();
              setFilter(next);
            }}
            options={USER_FILTERS.map((f) => ({
              value: f,
              label: counts ? `${t(`users.filters.${f}`)} (${fmt.number(counts[f])})` : t(`users.filters.${f}`),
            }))}
          />
        </View>
      }>
      {() =>
        q.isPlaceholderData ? (
          <SkeletonRows rows={5} subtitle />
        ) : (
          <DataTable
            title={t('users.listTitle')}
            detail={total === undefined ? undefined : fmt.number(total)}
            note={t('users.note')}
            rows={rows}
            rowKey={(u) => u.id}
            columns={[
              {
                key: 'user',
                label: t('users.user'),
                flex: 1,
                render: (u) => (
                  <View>
                    <Text variant="footnote" weight="600">
                      {u.code}
                    </Text>
                    <Text variant="caption" color="secondary" numberOfLines={1}>
                      {name(u)}
                    </Text>
                  </View>
                ),
              },
              {
                key: 'email',
                under: 'user',
                label: t('users.email'),
                flex: 1.2,
                render: (u) => u.email_masked ?? noData,
              },
              {
                key: 'provider',
                label: t('users.provider'),
                width: 96,
                render: (u) => u.providers.map((p) => providerLabel(p, t('users.emailProvider'))).join(', ') || noData,
              },
              { key: 'joined', label: t('users.joined'), width: 104, render: (u) => fmt.date(u.created_at) },
              { key: 'active', label: t('users.lastActive'), width: 104, render: lastActive },
              { key: 'ai', label: t('users.aiCalls'), width: 72, align: 'right', render: (u) => fmt.number(u.ai_calls_30d) },
              { key: 'status', label: t('users.status'), flex: 1.2, render: status },
            ]}
            phone={(u) => ({
              title: `${u.code} · ${name(u)}`,
              subtitle: `${u.email_masked ?? noData}\n${t('users.lastActiveValue', { date: lastActive(u) })}`,
              trailing: status(u),
            })}
            empty={query ? t('users.notFound') : t('users.empty')}
            more={{ hasMore: q.hasNextPage, loading: q.isFetchingNextPage, onPress: () => void q.fetchNextPage() }}
          />
        )
      }
    </AdminDataPage>
  );
}

const styles = StyleSheet.create({
  controls: { gap: spacing.md },
  searchBlock: { gap: spacing.sm, width: '100%', maxWidth: 560 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  input: { width: '100%' },
  searchButton: { minHeight: 52 },
  pills: { alignItems: 'flex-start', gap: 4 },
});
