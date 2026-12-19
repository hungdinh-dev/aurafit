import { time } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import {
  useMarkAllNotificationsRead,
  useNotifications,
  useSetNotificationRead,
  type AppNotification,
} from '@/features/notifications/api';
import { NotificationRow } from '@/features/notifications/components';
import { isPushActive } from '@/features/notifications/push';
import { categoryOf, KIND_ICON, NOTIFICATION_CATEGORIES, safeLink, type NotificationCategory } from '@/features/notifications/kinds';
import { useNotificationText } from '@/features/notifications/text';
import { useReminderSync } from '@/features/notifications/useReminderSync';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import {
  Button,
  Chip,
  FadeIn,
  GlassButton,
  GroupedList,
  Screen,
  SkeletonRows,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  spacing,
  useTheme,
} from '@/ui';

type Filter = 'all' | NotificationCategory;
type DayGroup = 'today' | 'yesterday' | 'earlier';
const DAY_GROUPS: DayGroup[] = ['today', 'yesterday', 'earlier'];

/** Hộp thư thông báo (NTF-01, Notifications.dc.html). The footnote about push only shows while this device has push off. */
export default function NotificationsScreen() {
  const { t } = useTranslation(['notifications', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const fmt = useFormat();
  const { user } = useAuth();
  const list = useNotifications();
  const setRead = useSetNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const text = useNotificationText();
  const [filter, setFilter] = useState<Filter>('all');
  useReminderSync();

  const all = list.data ?? [];
  const unreadOf = (f: Filter) => all.filter((n) => n.read_at === null && (f === 'all' || categoryOf(n.kind) === f)).length;
  const unread = unreadOf('all');
  const shown = all.filter((n) => filter === 'all' || categoryOf(n.kind) === filter);

  const today = localToday();
  const yesterday = time.addDays(today, -1);
  const tz = deviceTimeZone();
  const dayOf = (n: AppNotification) => time.localDate(new Date(n.created_at), tz);
  const groupOf = (n: AppNotification): DayGroup => {
    const d = dayOf(n);
    return d === today ? 'today' : d === yesterday ? 'yesterday' : 'earlier';
  };
  const timeOf = (n: AppNotification) => (groupOf(n) === 'earlier' ? fmt.dayMonth(dayOf(n)) : fmt.clock(n.created_at));

  const onError = () => {
    haptics.error();
    void dialog.notify({ title: t('centre.saveError') });
  };
  const toggle = (n: AppNotification) => setRead.mutate({ id: n.id, read: n.read_at === null }, { onError });
  const open = (n: AppNotification, link: string) => {
    if (n.read_at === null) setRead.mutate({ id: n.id, read: true });
    router.push(link as Href);
  };

  const filterLabel = (f: Filter) => t(`centre.filters.${f}`);

  return (
    <>
      <BackHeader />
      <Screen
        title={t('centre.title')}
        headerRight={
          <View style={styles.headerButtons}>
            {all.length > 0 ? (
              <GlassButton
                symbol="checkmark"
                accessibilityLabel={t('centre.markAll')}
                onPress={() => (unread > 0 ? markAll.mutate(undefined, { onError }) : undefined)}
              />
            ) : null}
            <GlassButton
              symbol="gearshape.fill"
              accessibilityLabel={t('centre.settings')}
              onPress={() => router.push('/notifications/settings')}
            />
          </View>
        }>
        {!user ? (
          <Text variant="subheadline" color="secondary">
            {t('centre.signedOut')}
          </Text>
        ) : list.isLoading ? (
          <SkeletonRows rows={4} />
        ) : list.isError ? (
          <View style={styles.center}>
            <Text variant="subheadline" color="secondary">
              {t('centre.loadError')}
            </Text>
            <Button title={t('centre.retry')} variant="gray" onPress={() => void list.refetch()} />
          </View>
        ) : all.length === 0 ? (
          <FadeIn style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.fill }]}>
              <SymbolIcon name="bell.fill" size={44} color="tertiary" />
            </View>
            <Text variant="title" align="center" accessibilityRole="header">
              {t('centre.emptyTitle')}
            </Text>
            <Text variant="body" color="secondary" align="center">
              {t('centre.emptyBody')}
            </Text>
            <Button title={t('centre.emptyChoose')} onPress={() => router.push('/notifications/settings')} />
            <Button title={t('centre.emptyToday')} variant="plain" onPress={() => router.navigate('/today')} />
          </FadeIn>
        ) : (
          <FadeIn style={{ gap: spacing.lg }}>
            <Text variant="subheadline" color="secondary" accessibilityLiveRegion="polite" accessibilityRole="text">
              {unread > 0 ? t('centre.unread', { count: unread }) : t('centre.allRead')}
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              accessibilityLabel={t('centre.filtersLabel')}
              contentContainerStyle={styles.chips}
              style={styles.chipsScroll}>
              {(['all', ...NOTIFICATION_CATEGORIES] as Filter[]).map((f) => {
                const c = unreadOf(f);
                const label = filterLabel(f);
                return (
                  <Chip
                    key={f}
                    label={c > 0 ? `${label} · ${c}` : label}
                    selected={filter === f}
                    onPress={() => setFilter(f)}
                  />
                );
              })}
            </ScrollView>

            {shown.length === 0 ? (
              <Text variant="subheadline" color="secondary">
                {t('centre.emptyFiltered')}
              </Text>
            ) : (
              DAY_GROUPS.map((g) => {
                const items = shown.filter((n) => groupOf(n) === g);
                if (items.length === 0) return null;
                return (
                  <GroupedList key={g} header={t(`centre.groups.${g}`)}>
                    {items.map((n) => {
                      const tx = text(n);
                      const isUnread = n.read_at === null;
                      const link = safeLink(n.link);
                      const a11y = [
                        isUnread ? t('centre.unreadState') : t('centre.readState'),
                        filterLabel(categoryOf(n.kind)),
                        tx.title,
                        tx.body,
                        timeOf(n),
                        isUnread ? t('centre.toggleToRead') : t('centre.toggleToUnread'),
                      ].join('. ');
                      return (
                        <NotificationRow
                          key={n.id}
                          icon={KIND_ICON[n.kind].symbol}
                          kind={n.kind}
                          title={tx.title}
                          body={tx.body}
                          time={timeOf(n)}
                          unread={isUnread}
                          accessibilityLabel={a11y}
                          onToggleRead={() => toggle(n)}
                          action={link ? { label: tx.action, onPress: () => open(n, link) } : null}
                        />
                      );
                    })}
                  </GroupedList>
                );
              })
            )}

            <Text variant="footnote" color="secondary" align="center">
              {t('centre.footnote')}
            </Text>
            {isPushActive() ? null : (
              <Text variant="footnote" color="secondary" align="center">
                {t('centre.inAppOnly')}
              </Text>
            )}
          </FadeIn>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  headerButtons: { flexDirection: 'row', gap: spacing.xs },
  center: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl },
  empty: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxxl, paddingHorizontal: spacing.lg },
  emptyIcon: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  chipsScroll: { marginHorizontal: -spacing.gutter },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.gutter },
});
