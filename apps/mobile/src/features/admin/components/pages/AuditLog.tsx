import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { SkeletonRows, Text } from '@/ui';

import { AUDIT_GROUPS, useAdminAudit, type AdminAuditRow, type AuditGroup } from '../../insights';
import { auditActionKey, auditDetail, auditTarget, type AuditWords } from '../../people';
import { parseAdminRole } from '../../roles';
import { useAdminFormat } from '../common';
import { AdminDataPage, DataTable, useAdminPageOpen } from '../data';
import { FilterBar } from './FeedbackInbox';

/** What admins did (ADM-07), written by the server. */
export function AuditLog() {
  const { t } = useTranslation(['adminPeople', 'adminStats', 'admin']);
  const fmt = useAdminFormat();
  const open = useAdminPageOpen('audit');
  const [group, setGroup] = useState<AuditGroup | null>(null);
  const q = useAdminAudit(group, open);

  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const total = q.data?.pages[0]?.total;
  const noData = t('adminStats:page.noData');

  const role = (r: AdminAuditRow) => {
    const known = parseAdminRole(r.role);
    return known ? t(`admin:roles.${known}`) : (r.role ?? noData);
  };
  const action = (r: AdminAuditRow) => {
    const key = auditActionKey(r.action);
    return key ? t(`audit.actions.${key}`) : r.action;
  };
  const target = (r: AdminAuditRow) => {
    const found = auditTarget(r.action, r.target);
    if (!found) return '—';
    return 'config' in found ? t(`audit.targets.${found.config}`) : found.text;
  };
  const who = (r: AdminAuditRow) => `${fmt.dateTime(r.at)} · ${r.actor ?? noData} (${role(r)})`;
  const words: AuditWords = (key, value) => {
    if (key === 'version') return t('audit.detailText.version', { value });
    if (key === 'from') return t('audit.detailText.from', { value });
    if (key === 'note') return t('audit.detailText.note', { value });
    if (key === 'found') return t(value === 'true' ? 'audit.detailText.found' : 'audit.detailText.notFound');
    if (key === 'note_changed') return value === 'true' ? t('audit.detailText.noteChanged') : '';
    if (key === 'by' && (value === 'email' || value === 'username' || value === 'id')) {
      return t(`audit.detailText.by.${value}`);
    }
    if (key === 'status' && (value === 'new' || value === 'in_progress' || value === 'done')) {
      return t(`feedback.filters.${value}`);
    }
    return undefined;
  };
  const detail = (r: AdminAuditRow) => auditDetail(r.detail, words);
  const about = (r: AdminAuditRow) => [target(r), detail(r)].filter((v) => v && v !== '—').join(' · ');

  return (
    <AdminDataPage
      page="audit"
      group={t('adminStats:groups.security')}
      title={t('adminStats:pages.audit')}
      query={q}
      controls={
        <FilterBar
          chips
          label={t('audit.filterLabel')}
          value={group ?? 'all'}
          onChange={(v) => setGroup(v === 'all' ? null : v)}
          options={(['all', ...AUDIT_GROUPS] as const).map((g) => ({ value: g, label: t(`audit.filters.${g}`) }))}
        />
      }>
      {() =>
        q.isPlaceholderData ? (
          <SkeletonRows rows={5} subtitle />
        ) : (
          <DataTable
            title={t('audit.listTitle')}
            detail={total === undefined ? undefined : fmt.number(total)}
            note={t('audit.note')}
            rows={rows}
            rowKey={(r) => String(r.id)}
            columns={[
              { key: 'time', label: t('audit.time'), width: 130, render: (r) => fmt.dateTime(r.at) },
              {
                key: 'who',
                label: t('audit.who'),
                flex: 0.8,
                render: (r) => (
                  <View>
                    <Text variant="footnote" weight="600">
                      {r.actor ?? noData}
                    </Text>
                    <Text variant="caption" color="secondary">
                      {role(r)}
                    </Text>
                  </View>
                ),
              },
              { key: 'action', label: t('audit.action'), flex: 1, render: action },
              { key: 'target', label: t('audit.target'), flex: 0.6, render: target },
              { key: 'detail', label: t('audit.detail'), flex: 1.2, render: (r) => detail(r) || '—' },
            ]}
            phone={(r) => ({ title: action(r), subtitle: [who(r), about(r)].filter(Boolean).join('\n') })}
            empty={t('audit.empty')}
            more={{ hasMore: q.hasNextPage, loading: q.isFetchingNextPage, onPress: () => void q.fetchNextPage() }}
          />
        )
      }
    </AdminDataPage>
  );
}
