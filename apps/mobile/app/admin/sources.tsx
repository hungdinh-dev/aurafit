import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AccessState, Notice, adminContentStyle, useAdminAccess } from '@/features/admin/components/common';
import { AdminFrame, useAdminWide } from '@/features/admin/components/frame';
import { MethodGroupCard, StatusPill } from '@/features/admin/components/methodology';
import { AdminWidePage } from '@/features/admin/components/wide';
import { METHOD_GROUPS, methodCounts, type MethodStatus } from '@/features/admin/methodology';
import type { Lang } from '@/features/appConfig/survey';
import { useLanguage } from '@/i18n';
import { Chip, Screen, Text, spacing } from '@/ui';

type Filter = 'all' | MethodStatus;

/**
 * Công thức & nguồn dữ liệu – how every number the app shows is computed and where every piece
 * of data comes from, with references and the code that implements it. Read-only, every admin
 * role. The content lives in features/admin/methodology.ts and takes its numbers from the same
 * constants the app uses, so it cannot drift from the code.
 */
export default function AdminSourcesScreen() {
  const { t } = useTranslation(['admin', 'common']);
  const [language] = useLanguage();
  const lang: Lang = language;
  const wide = useAdminWide();
  const access = useAdminAccess();
  const [filter, setFilter] = useState<Filter>('all');
  const title = t('sources.title');

  if (access.state !== 'ok') {
    return (
      <AdminFrame>
        <AccessState access={access} title={title} />
      </AdminFrame>
    );
  }

  const counts = methodCounts();
  const groups = METHOD_GROUPS.map((g) => ({
    ...g,
    items: filter === 'all' ? g.items : g.items.filter((i) => i.status === filter),
  })).filter((g) => g.items.length > 0);

  const filters: Filter[] = ['all', 'sourced', 'rule', 'missing'];
  const intro = (
    <>
      <Notice text={t('sources.intro')} symbol="book" />
      <View style={styles.legend}>
        {(['sourced', 'rule', 'missing'] as const).map((s) => (
          <View key={s} style={styles.legendRow}>
            <StatusPill status={s} />
            <Text variant="footnote" color="secondary" style={styles.flex}>
              {t(`sources.statusHelp.${s}`)}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {filters.map((f) => (
          <Chip
            key={f}
            label={t(`sources.filter.${f}`, { count: f === 'all' ? counts.total : counts[f] })}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </View>
    </>
  );

  const cards = groups.map((g) => <MethodGroupCard key={g.id} group={g} lang={lang} />);

  if (wide) {
    return (
      <AdminFrame>
        <AdminWidePage crumb={`${t('hub.docs')} / ${title}`} title={title}>
          {intro}
          <View style={styles.wideCards}>{cards}</View>
        </AdminWidePage>
      </AdminFrame>
    );
  }

  return (
    <AdminFrame>
      <Screen title={title} contentStyle={adminContentStyle}>
        {intro}
        {cards}
      </Screen>
    </AdminFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  legend: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  wideCards: { gap: spacing.lg, maxWidth: 1080 },
});
