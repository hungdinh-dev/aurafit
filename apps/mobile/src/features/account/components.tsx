import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useLanguage } from '@/i18n';
import { SkeletonText, SymbolIcon, Text, radii, spacing, useTheme, type SFSymbol } from '@/ui';

import { classifyAccountError } from './errors';
import { whenParts } from './format';
import { deviceLabel, parseUserAgent, type DeviceInfo, type DeviceKind } from './userAgent';

/**
 * Caption above a custom group + optional footnote below (GroupedList look). `noteLoading`: the
 * footnote depends on data still loading – a placeholder line stands in for it.
 */
export function Section({
  title,
  note,
  noteLoading,
  children,
}: {
  title?: string;
  note?: string;
  noteLoading?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      {title ? (
        <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.caption}>
          {title}
        </Text>
      ) : null}
      {children}
      {noteLoading ? (
        <SkeletonText variant="footnote" width="70%" style={styles.caption} />
      ) : note ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Small pill label ("Đã xác minh", "Bắt buộc", "Thiết bị này") on a `surface` card.
 * accent = `tintText` on `tintSoft`; neutral = `label` on `fill` (secondary text on fill is < 4.5:1 in dark).
 */
export function Badge({ label, tone = 'neutral', symbol }: { label: string; tone?: 'neutral' | 'accent'; symbol?: SFSymbol }) {
  const { colors } = useTheme();
  const bg = tone === 'accent' ? colors.tintSoft : colors.fill;
  const fg = tone === 'accent' ? colors.tintText : colors.label;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {symbol ? <SymbolIcon name={symbol} size={11} color={fg} weight="semibold" /> : null}
      <Text variant="caption" color={fg} weight="600" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Notice card for "not available yet" / info, icon + text on the surface color. */
export function Notice({ text, symbol = 'exclamationmark.circle' }: { text: string; symbol?: SFSymbol }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: colors.surface }]} accessible accessibilityRole="text">
      <SymbolIcon name={symbol} size={18} color="secondary" />
      <Text variant="footnote" color="secondary" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

const KIND_SYMBOL: Record<DeviceKind, SFSymbol> = {
  phone: 'iphone',
  tablet: 'ipad',
  laptop: 'laptopcomputer',
  desktop: 'desktopcomputer',
  unknown: 'desktopcomputer',
};

export const deviceSymbol = (kind: DeviceKind): SFSymbol => KIND_SYMBOL[kind];

/** Device of this app instance, for "This device" when the server list is not available. */
export function currentDeviceInfo(): DeviceInfo {
  if (Platform.OS === 'web') {
    return parseUserAgent(typeof navigator === 'undefined' ? null : navigator.userAgent);
  }
  const ipad = Platform.OS === 'ios' && Platform.isPad;
  return { device: ipad ? 'iPad' : 'iPhone', browser: null, app: true, kind: ipad ? 'tablet' : 'phone' };
}

/** Translated helpers shared by the account screens. */
export function useAccountFormat() {
  const { t } = useTranslation('account');
  const [language] = useLanguage();
  return {
    language,
    /** "hôm nay 08:12" · "hôm qua 23:41" · "09/12 23:41". */
    when: (iso: string | null | undefined) => {
      if (!iso) return '—';
      const p = whenParts(iso, language);
      if (p.day === 'today') return t('sessions.today', { time: p.time });
      if (p.day === 'yesterday') return t('sessions.yesterday', { time: p.time });
      return t('sessions.dateTime', { date: p.date, time: p.time });
    },
    device: (userAgent: string | null | undefined) =>
      deviceLabel(parseUserAgent(userAgent), { app: t('device.app'), unknown: t('device.unknown') }),
    deviceOf: (info: DeviceInfo) => deviceLabel(info, { app: t('device.app'), unknown: t('device.unknown') }),
    method: (method: string | null | undefined) => {
      switch (method) {
        case 'otp':
        case 'email/signup':
          return t('method.otp');
        case 'magiclink':
          return t('method.magiclink');
        case 'oauth':
          return t('method.oauth');
        case 'password':
          return t('method.password');
        default:
          return t('method.other');
      }
    },
  };
}

/** User-facing message for a failed account action. */
export function accountErrorMessage(error: unknown, t: TFunction<'account'>): string {
  switch (classifyAccountError(error)) {
    case 'unavailable':
      return t('errors.unavailable');
    case 'network':
      return t('errors.network');
    case 'rateLimited':
      return t('errors.rateLimited');
    case 'emailExists':
      return t('errors.emailExists');
    case 'sameEmail':
      return t('errors.sameEmail');
    case 'invalidEmail':
      return t('errors.invalidEmail');
    case 'linkDisabled':
      return t('errors.linkDisabled');
    case 'identityAlreadyLinked':
      return t('errors.identityAlreadyLinked');
    case 'lastIdentity':
      return t('errors.lastIdentity');
    default:
      return t('errors.failed');
  }
}

const styles = StyleSheet.create({
  section: { gap: 6 },
  caption: { paddingHorizontal: spacing.lg },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.inner,
  },
  flex: { flex: 1 },
});
