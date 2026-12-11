import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AccessState, Notice, adminContentStyle, useAdminAccess } from '@/features/admin/components/common';
import { AdminFrame, useAdminWide } from '@/features/admin/components/frame';
import { GroupTabs, MethodSection, StatusTiles, type GroupTab } from '@/features/admin/components/methodology';
import { AdminWidePage } from '@/features/admin/components/wide';
import { METHOD_GROUPS, type MethodItem, type MethodStatus } from '@/features/admin/methodology';
import { pickText, type Lang } from '@/features/appConfig/survey';
import { useLanguage } from '@/i18n';
import { Screen } from '@/ui';

const ALL = 'all';

const countBy = (items: MethodItem[]): Record<MethodStatus, number> => ({
  sourced: items.filter((i) => i.status === 'sourced').length,
  rule: items.filter((i) => i.status === 'rule').length,
  missing: items.filter((i) => i.status === 'missing').length,
});

/**
 * Công thức & nguồn dữ liệu – how every number the app shows is computed and where every piece
 * of data comes from, with references and the code that implements it. Read-only, every admin
 * role. The content lives in features/admin/methodology.ts and takes its numbers from the same
 * constants the app uses, so it cannot drift from the code.
 *
 * One group per tab (or all of them), three status tiles that count and filter, and the items
 * as cards in 1–3 columns depending on the width.
 */
export default function AdminSourcesScreen() {
  const { t } = useTranslation(['admin', 'common']);
  const [language] = useLanguage();
  const lang: Lang = language;
  const wide = useAdminWide();
  const access = useAdminAccess();
  const [groupId, setGroupId] = useState<string>(METHOD_GROUPS[0]?.id ?? ALL);
  const [status, setStatus] = useState<MethodStatus | null>(null);
  const title = t('sources.title');

  if (access.state !== 'ok') {
    return (
      <AdminFrame>
        <AccessState access={access} title={title} />
      </AdminFrame>
    );
  }

  const match = (i: MethodItem) => status === null || i.status === status;
  const inScope = groupId === ALL ? METHOD_GROUPS : METHOD_GROUPS.filter((g) => g.id === groupId);
  const tiles = countBy(inScope.flatMap((g) => g.items));
  const tabs: GroupTab[] = [
    {
      id: ALL,
      label: t('sources.all'),
      count: METHOD_GROUPS.flatMap((g) => g.items).filter(match).length,
    },
    ...METHOD_GROUPS.map((g) => ({
      id: g.id,
      label: pickText(g.short, lang),
      count: g.items.filter(match).length,
    })),
  ];
  const groupOf: Record<string, string> = {};
  for (const g of METHOD_GROUPS) for (const i of g.items) groupOf[i.id] = pickText(g.short, lang);
  // "All" + a status: one grid across groups (a section per group would hold 1–2 cards each).
  const sections =
    groupId === ALL && status !== null
      ? [
          {
            id: status,
            title: t(`sources.status.${status}`),
            note: undefined,
            items: METHOD_GROUPS.flatMap((g) => g.items).filter(match),
            mixed: true,
          },
        ]
      : inScope
          .map((g) => ({
            id: g.id,
            title: pickText(g.title, lang),
            note: g.note ? pickText(g.note, lang) : undefined,
            items: g.items.filter(match),
            mixed: false,
          }))
          .filter((g) => g.items.length > 0 || groupId !== ALL);

  const body = (
    <>
      <Notice text={t('sources.intro')} symbol="book" />
      <StatusTiles counts={tiles} selected={status} onSelect={setStatus} compact={!wide} />
      <GroupTabs tabs={tabs} selected={groupId} onSelect={setGroupId} />
      {sections.map((g) =>
        g.items.length === 0 ? (
          <Notice key={g.id} text={t('sources.empty')} />
        ) : (
          <MethodSection
            key={g.id}
            title={g.title}
            note={g.note}
            items={g.items}
            lang={lang}
            groupOf={g.mixed ? groupOf : undefined}
          />
        ),
      )}
    </>
  );

  if (wide) {
    return (
      <AdminFrame>
        <AdminWidePage crumb={`${t('hub.docs')} / ${title}`} title={title}>
          <View style={styles.wide}>{body}</View>
        </AdminWidePage>
      </AdminFrame>
    );
  }

  return (
    <AdminFrame>
      <Screen title={title} contentStyle={adminContentStyle}>
        {body}
      </Screen>
    </AdminFrame>
  );
}

const styles = StyleSheet.create({
  wide: { gap: 20, maxWidth: 1400 },
});
