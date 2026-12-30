import { Stack, useFocusEffect, usePathname, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { useAuth } from '@/lib/auth';
import { SymbolIcon, Text, radii, spacing, useTheme, type SFSymbol } from '@/ui';

import { canEditConfig } from '../api';
import { adminPageGroups } from '../pages';
import { useAdminAccess } from './common';

/**
 * From this window width the admin is laid out like the web admin boards (A23 / A24): a menu on
 * the left and two columns. Narrower windows (phones, iPad portrait) keep the phone screens.
 * public/index.html widens the web app's 480 px column at the same width.
 */
export const ADMIN_WIDE_MIN = 1024;

/** Letter in the brand square of the menu (logo stand-in, not translated). */
const BRAND_MARK = 'A';

/** Menu width on wide windows. */
const SIDEBAR_WIDTH = 248;

/**
 * Wide layout for this window and account: wide enough, and an account with an admin role
 * (still loading counts, so an admin's page does not jump from phone to wide layout).
 */
export function useAdminWide(): boolean {
  const { width } = useWindowDimensions();
  const access = useAdminAccess();
  if (width < ADMIN_WIDE_MIN) return false;
  return access.state === 'loading' || access.state === 'ok';
}

// ---------------------------------------------------------------------------------------------
// Web: lift the phone-width column while a wide admin screen is in front

/** Wide admin screens currently focused (a replace can focus the next before the last blurs). */
let wideScreens = 0;

function setWideColumn(on: boolean) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (on) document.documentElement.setAttribute('data-admin-wide', '');
  else document.documentElement.removeAttribute('data-admin-wide');
}

function useWideColumn(wide: boolean) {
  useFocusEffect(
    useCallback(() => {
      if (!wide) return undefined;
      wideScreens += 1;
      setWideColumn(true);
      return () => {
        wideScreens = Math.max(0, wideScreens - 1);
        if (wideScreens === 0) setWideColumn(false);
      };
    }, [wide]),
  );
}

// ---------------------------------------------------------------------------------------------
// Frame

/**
 * Wraps every admin screen. Phone layout: the back bar. Wide layout: menu on the left, the screen
 * on the right, no back bar (the menu's "Back to the app" leaves the admin).
 */
export function AdminFrame({ children }: { children: React.ReactNode }) {
  const wide = useAdminWide();
  useWideColumn(wide);
  if (!wide) {
    return (
      <>
        <BackHeader />
        {children}
      </>
    );
  }
  return (
    <>
      {/* The screen may have shown the back bar before the window got wider. */}
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.frame}>
        <AdminSidebar />
        <View style={styles.main}>{children}</View>
      </View>
    </>
  );
}

type NavEntry = { href: Href; match: (path: string) => boolean; symbol: SFSymbol; label: string };

function AdminSidebar() {
  const { t } = useTranslation(['admin', 'adminStats', 'common']);
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const access = useAdminAccess();

  const editor = access.state === 'ok' && canEditConfig(access.role);
  const allGroups: { title: string; items: NavEntry[]; editorOnly?: boolean }[] = [
    ...adminPageGroups(access.state === 'ok' ? access.role : null).map(({ group, pages }) => ({
      title: t(`adminStats:groups.${group}`),
      items: pages.map(({ page, href, symbol }) => ({
        href,
        match: (p: string) => p === href,
        symbol,
        label: t(`adminStats:pages.${page}`),
      })),
    })),
    {
      title: t('hub.content'),
      editorOnly: true,
      items: [
        {
          href: '/admin/survey',
          match: (p) => p.startsWith('/admin/survey'),
          symbol: 'list.bullet.rectangle',
          label: t('hub.survey'),
        },
        { href: '/admin/theme', match: (p) => p === '/admin/theme', symbol: 'sparkles', label: t('hub.theme') },
        { href: '/admin/training', match: (p) => p === '/admin/training', symbol: 'dumbbell', label: t('hub.training') },
      ],
    },
    {
      title: t('hub.docs'),
      items: [{ href: '/admin/sources', match: (p) => p === '/admin/sources', symbol: 'book', label: t('hub.sources') }],
    },
  ];
  const groups = allGroups.filter((g) => editor || !g.editorOnly);

  const email = user?.email ?? '';
  const initials = (email.split('@')[0] ?? '').slice(0, 2).toUpperCase() || 'A';
  const roleLabel = access.state === 'ok' ? t(`roles.${access.role}`) : '…';

  return (
    <View
      role="navigation"
      aria-label={t('nav.label')}
      style={[styles.sidebar, { backgroundColor: colors.surface, borderRightColor: colors.separator }]}>
      <View style={styles.brand}>
        <View style={[styles.brandMark, { backgroundColor: colors.tint }]}>
          <Text variant="subheadline" weight="800" color="onTint">
            {BRAND_MARK}
          </Text>
        </View>
        <Text variant="subheadline" weight="700">
          {t('nav.brand')}
        </Text>
      </View>

      {groups.map((g) => (
        <View key={g.title} style={styles.group}>
          <Text variant="caption" color="secondary" weight="600" style={styles.groupTitle}>
            {g.title.toUpperCase()}
          </Text>
          {g.items.map((item) => (
            <NavItem
              key={item.label}
              symbol={item.symbol}
              label={item.label}
              active={item.match(pathname)}
              onPress={() => {
                if (!item.match(pathname)) router.replace(item.href);
              }}
            />
          ))}
        </View>
      ))}

      <View style={[styles.account, { backgroundColor: colors.background }]}>
        <View style={styles.accountRow}>
          <View style={[styles.avatar, { backgroundColor: colors.tintSoft }]}>
            <Text variant="footnote" weight="700" color="tint">
              {initials}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text variant="footnote" weight="600" numberOfLines={1}>
              {email}
            </Text>
            <Text variant="caption" color="secondary">
              {roleLabel}
            </Text>
          </View>
        </View>
        <NavItem symbol="chevron.left" label={t('nav.backToApp')} active={false} onPress={() => router.dismissTo('/settings')} />
      </View>
    </View>
  );
}

function NavItem({
  symbol,
  label,
  active,
  onPress,
}: {
  symbol: SFSymbol;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.navItem,
        {
          backgroundColor: active ? colors.tintSoft : pressed || hovered ? colors.fill : 'transparent',
        },
      ]}>
      <SymbolIcon name={symbol} size={16} color={active ? colors.tintText : colors.secondaryLabel} />
      <Text variant="subheadline" weight={active ? '600' : '400'} color={active ? colors.tintText : 'label'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  frame: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
  sidebar: {
    width: SIDEBAR_WIDTH,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    gap: 18,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.xs },
  brandMark: { width: 28, height: 28, borderRadius: radii.tile, alignItems: 'center', justifyContent: 'center' },
  group: { gap: 2 },
  groupTitle: { letterSpacing: 0.6, paddingHorizontal: 10, marginBottom: spacing.xs },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  account: { marginTop: 'auto', gap: spacing.sm, padding: spacing.md, borderRadius: radii.inner },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
