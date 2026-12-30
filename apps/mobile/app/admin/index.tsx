import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { canEditConfig, useAdminConfig, type ConfigKey } from '@/features/admin/api';
import { AccessState, adminContentStyle, useAdminAccess } from '@/features/admin/components/common';
import { AdminFrame, useAdminWide } from '@/features/admin/components/frame';
import { adminPageGroups } from '@/features/admin/pages';
import { canOpenPage } from '@/features/admin/roles';
import { GroupedList, ListRow, Screen, useTheme } from '@/ui';

/**
 * Quản trị – the admin hub inside the app (Settings → Quản trị, only for accounts with a role).
 * On a wide window the menu on the left lists the same pages, so this route opens the first one.
 * Direct URL access without a role shows "no permission"; the server checks every call anyway.
 */
export default function AdminHubScreen() {
  const { t } = useTranslation(['admin', 'adminStats', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const access = useAdminAccess();
  const wide = useAdminWide();
  const editor = access.state === 'ok' && canEditConfig(access.role);
  const survey = useAdminConfig('survey', editor);
  const theme = useAdminConfig('theme', editor);
  const training = useAdminConfig('training', editor);

  const versionValue = (key: ConfigKey) => {
    const q = { survey, theme, training }[key];
    if (!q.data) return undefined;
    const live = q.data.live ? t('hub.version', { version: q.data.live.version }) : t('hub.builtIn');
    return q.data.draft ? `${live} · ${t('hub.draft')}` : live;
  };

  if (wide && access.state === 'ok') {
    if (canOpenPage(access.role, 'overview')) return <Redirect href="/admin/overview" />;
    if (editor) return <Redirect href="/admin/survey" />;
  }

  let content: React.ReactNode;
  if (access.state !== 'ok') {
    content = <AccessState access={access} title={t('title')} />;
  } else {
    content = (
      <Screen title={t('title')} contentStyle={adminContentStyle}>
        <GroupedList header={t('hub.account')} footer={t('hub.roleFooter')}>
          <ListRow
            icon="lock.shield.fill"
            iconColor={colors.icon.indigo}
            title={t('hub.role')}
            value={t(`roles.${access.role}`)}
          />
        </GroupedList>
        {adminPageGroups(access.role).map(({ group, pages }) => (
          <GroupedList key={group} header={t(`adminStats:groups.${group}`)}>
            {pages.map(({ page, href, symbol }) => (
              <ListRow
                key={page}
                icon={symbol}
                title={t(`adminStats:pages.${page}`)}
                subtitle={t(`adminStats:hub.${page}`)}
                onPress={() => router.push(href)}
              />
            ))}
          </GroupedList>
        ))}
        {editor ? (
          <GroupedList header={t('hub.content')}>
            <ListRow
              icon="list.bullet.rectangle"
              iconColor={colors.icon.blue}
              title={t('hub.survey')}
              subtitle={t('hub.surveySubtitle')}
              value={versionValue('survey')}
              onPress={() => router.push('/admin/survey')}
            />
            <ListRow
              icon="sparkles"
              iconColor={colors.icon.mint}
              title={t('hub.theme')}
              subtitle={t('hub.themeSubtitle')}
              value={versionValue('theme')}
              onPress={() => router.push('/admin/theme')}
            />
            <ListRow
              icon="dumbbell"
              iconColor={colors.icon.green}
              title={t('hub.training')}
              subtitle={t('hub.trainingSubtitle')}
              value={versionValue('training')}
              onPress={() => router.push('/admin/training')}
            />
          </GroupedList>
        ) : null}
        <GroupedList header={t('hub.docs')} footer={t('hub.sourcesFooter')}>
          <ListRow
            icon="book"
            iconColor={colors.icon.orange}
            title={t('hub.sources')}
            subtitle={t('hub.sourcesSubtitle')}
            onPress={() => router.push('/admin/sources')}
          />
        </GroupedList>
      </Screen>
    );
  }

  return <AdminFrame>{content}</AdminFrame>;
}
