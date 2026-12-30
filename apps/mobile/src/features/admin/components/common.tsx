import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import {
  Button,
  GroupedList,
  ListRow,
  Screen,
  SkeletonRows,
  SymbolIcon,
  Text,
  composite,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

import { adminErrorKey, useAdminRole, type AdminRole, type ConfigHistoryEntry } from '../api';

/** Admin screens are phone-first; on a wide window (iPad, desktop browser) the column stops here. */
export const ADMIN_MAX_WIDTH = 720;
export const adminContentStyle: ViewStyle = { width: '100%', maxWidth: ADMIN_MAX_WIDTH, alignSelf: 'center' };

// ---------------------------------------------------------------------------------------------
// Formatting

export function useAdminFormat() {
  const [language] = useLanguage();
  const locale = language === 'vi' ? 'vi-VN' : 'en-US';
  const date = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
  const valid = (iso: string) => !Number.isNaN(new Date(iso).getTime());
  return {
    language,
    /** "11/12/2026" */
    date: (iso: string) => (valid(iso) ? date.format(new Date(iso)) : '—'),
    /** "11/12/2026 14:20" (vi-VN alone would put the time first). */
    dateTime: (iso: string) => (valid(iso) ? `${date.format(new Date(iso))} ${time.format(new Date(iso))}` : '—'),
    number: (n: number) => new Intl.NumberFormat(locale).format(n),
  };
}

// ---------------------------------------------------------------------------------------------
// Small pieces

export type PillTone = 'accent' | 'neutral' | 'warning' | 'danger';

/** Status pill ("Nháp v4", "Đang chạy", "Có khoá") – text always carries the meaning. */
export function Pill({ label, tone = 'neutral', symbol }: { label: string; tone?: PillTone; symbol?: SFSymbol }) {
  const { colors } = useTheme();
  const palette: Record<PillTone, { bg: string; fg: string }> = {
    accent: { bg: colors.tintSoft, fg: colors.tintText },
    neutral: { bg: colors.fill, fg: colors.label },
    // Soft tints sit on the card colour, so the text keeps ≥ 4.5:1 (see AuthNotice).
    warning: { bg: composite(colors.warningSoft, colors.surface), fg: colors.label },
    danger: { bg: composite(colors.destructiveSoft, colors.surface), fg: colors.destructive },
  };
  const { bg, fg } = palette[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {symbol ? <SymbolIcon name={symbol} size={11} color={tone === 'warning' ? colors.warning : fg} weight="semibold" /> : null}
      <Text variant="caption" color={fg} weight="600" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Caption + content + footnote, like a GroupedList section around custom content. */
export function AdminSection({
  title,
  note,
  right,
  children,
  style,
}: {
  title?: string;
  note?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.section, style]}>
      {title || right ? (
        <View style={styles.sectionHeader}>
          {title ? (
            <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.flex}>
              {title}
            </Text>
          ) : (
            <View style={styles.flex} />
          )}
          {right}
        </View>
      ) : null}
      {children}
      {note ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/** Icon + text on the card colour. `warning` / `danger` add a tinted edge and an alert role. */
export function Notice({
  text,
  title,
  tone = 'info',
  symbol,
}: {
  text: string;
  title?: string;
  tone?: 'info' | 'warning' | 'danger';
  symbol?: SFSymbol;
}) {
  const { colors } = useTheme();
  const icon: SFSymbol =
    symbol ?? (tone === 'info' ? 'info.circle' : tone === 'warning' ? 'exclamationmark.triangle.fill' : 'exclamationmark.circle');
  const iconColor = tone === 'info' ? colors.secondaryLabel : tone === 'warning' ? colors.warning : colors.destructive;
  const bg =
    tone === 'warning'
      ? composite(colors.warningSoft, colors.surface)
      : tone === 'danger'
        ? composite(colors.destructiveSoft, colors.surface)
        : colors.surface;
  return (
    <View
      accessible
      accessibilityRole={tone === 'info' ? 'text' : 'alert'}
      style={[styles.notice, { backgroundColor: bg }]}>
      <SymbolIcon name={icon} size={18} color={iconColor} />
      <View style={styles.noticeText}>
        {title ? (
          <Text variant="subheadline" weight="600" color={tone === 'danger' ? 'destructive' : 'label'}>
            {title}
          </Text>
        ) : null}
        <Text variant="footnote" color={tone === 'info' ? 'secondary' : 'label'}>
          {text}
        </Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Access: role loading / no role / error

export type AdminAccess =
  | { state: 'loading' }
  | { state: 'error'; error: unknown; retry: () => void }
  | { state: 'none' }
  | { state: 'ok'; role: AdminRole };

/** Role of the signed-in account for the admin screens (the server checks it again on every call). */
export function useAdminAccess(): AdminAccess {
  const { user } = useAuth();
  const role = useAdminRole();
  if (!user) return { state: 'none' };
  if (role.isLoading) return { state: 'loading' };
  if (role.isError && role.data === undefined) return { state: 'error', error: role.error, retry: () => void role.refetch() };
  return role.data ? { state: 'ok', role: role.data } : { state: 'none' };
}

/** Full-screen state for anything but `ok`: skeleton, "no permission" or a load error with retry. */
export function AccessState({ access, title }: { access: Exclude<AdminAccess, { state: 'ok' }>; title: string }) {
  const { t } = useTranslation(['admin', 'common']);
  const router = useRouter();
  if (access.state === 'loading') {
    return (
      <Screen title={title} contentStyle={adminContentStyle}>
        <SkeletonRows rows={3} subtitle />
      </Screen>
    );
  }
  if (access.state === 'error') {
    return (
      <Screen title={title} contentStyle={adminContentStyle}>
        <Notice tone="danger" title={t('admin:loadError')} text={t(adminErrorKey(access.error))} />
        <Button title={t('common:actions.retry')} variant="gray" onPress={access.retry} />
      </Screen>
    );
  }
  return <NoAccess onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}

/** Direct URL access without an admin role (or a role without screens yet). */
export function NoAccess({ onBack, body }: { onBack: () => void; body?: string }) {
  const { t } = useTranslation(['admin', 'common']);
  const { colors } = useTheme();
  return (
    <Screen contentStyle={[adminContentStyle, styles.noAccess]}>
      <View style={[styles.noAccessIcon, { backgroundColor: colors.surface }]}>
        <SymbolIcon name="lock.shield.fill" size={30} color="secondary" />
      </View>
      <View style={styles.noAccessText}>
        <Text variant="title" align="center" accessibilityRole="header">
          {t('admin:noAccess.title')}
        </Text>
        <Text variant="body" color="secondary" align="center">
          {body ?? t('admin:noAccess.body')}
        </Text>
      </View>
      <Button title={t('common:actions.back')} variant="gray" onPress={onBack} />
    </Screen>
  );
}

// ---------------------------------------------------------------------------------------------
// Status + history (survey and theme)

/** "Đang chạy v3 · từ 11/12/2026" + draft pill + unsaved count. */
export function LiveStatus({
  live,
  draft,
  unsavedCount,
  unsavedLabel,
  extra,
}: {
  live: { version: number; publishedAt: string } | null;
  draft?: { baseVersion: number; updatedAt: string; updatedByMe: boolean } | null;
  unsavedCount?: number;
  /** Words of the unsaved pill, when "not saved" is not the right one. */
  unsavedLabel?: string;
  extra?: string;
}) {
  const { t } = useTranslation('admin');
  const fmt = useAdminFormat();
  const nextVersion = (live?.version ?? 0) + 1;
  const outdated = draft && live && draft.baseVersion < live.version ? { base: draft.baseVersion, live: live.version } : null;
  return (
    <View style={styles.status}>
      <View style={styles.statusRow}>
        <Pill
          tone="accent"
          symbol="checkmark.circle.fill"
          label={live ? t('status.live', { version: live.version, date: fmt.date(live.publishedAt) }) : t('status.noLive')}
        />
        {draft ? <Pill tone="warning" label={t('status.draft', { version: nextVersion })} /> : null}
        {unsavedCount ? <Pill tone="neutral" label={unsavedLabel ?? t('status.unsaved', { count: unsavedCount })} /> : null}
      </View>
      {draft ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {draft.updatedByMe
            ? t('status.draftSaved', { time: fmt.dateTime(draft.updatedAt) })
            : t('status.draftByOther', { time: fmt.dateTime(draft.updatedAt) })}
        </Text>
      ) : null}
      {outdated ? <Notice tone="warning" text={t('status.draftOutdated', outdated)} /> : null}
      {extra ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {extra}
        </Text>
      ) : null}
    </View>
  );
}

/** Published versions, newest first; "Quay lại bản này" on older ones (owner / admin). */
export function HistoryList({
  history,
  canRollback,
  busyVersion,
  onRollback,
}: {
  history: ConfigHistoryEntry[];
  canRollback: boolean;
  /** Version being rolled back to (spinner on its row). */
  busyVersion: number | null;
  onRollback: (entry: ConfigHistoryEntry) => void;
}) {
  const { t } = useTranslation('admin');
  const fmt = useAdminFormat();
  const { colors } = useTheme();
  if (history.length === 0) {
    return (
      <GroupedList header={t('history.title')}>
        <ListRow title={t('history.empty')} />
      </GroupedList>
    );
  }
  const liveVersion = history[0]?.version;
  return (
    <GroupedList header={t('history.title')} footer={canRollback ? t('history.footer') : undefined}>
      {history.map((h) => {
        const what = h.rolledBackFrom != null ? t('history.rolledBack', { version: h.rolledBackFrom }) : h.note;
        const isLive = h.version === liveVersion;
        return (
          <ListRow
            key={h.version}
            title={t('history.row', { version: h.version, date: fmt.dateTime(h.publishedAt) })}
            subtitle={[h.by, what].filter(Boolean).join(' · ')}
            trailing={
              isLive ? (
                <Pill tone="accent" label={t('history.live')} />
              ) : busyVersion === h.version ? (
                <ActivityIndicator color={colors.secondaryLabel} />
              ) : canRollback ? (
                <Button
                  title={t('history.rollback')}
                  variant="gray"
                  size="small"
                  disabled={busyVersion !== null}
                  accessibilityLabel={t('history.rollbackA11y', { version: h.version })}
                  onPress={() => onRollback(h)}
                />
              ) : undefined
            }
          />
        );
      })}
    </GroupedList>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    minHeight: 22,
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  section: { gap: 6 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  caption: { paddingHorizontal: spacing.lg },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.inner,
  },
  noticeText: { flex: 1, gap: 2 },
  noAccess: { flexGrow: 1, justifyContent: 'center', alignItems: 'stretch', gap: spacing.xl },
  noAccessIcon: {
    width: 64,
    height: 64,
    borderRadius: radii.inner,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  noAccessText: { gap: spacing.sm },
  status: { gap: spacing.sm },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
