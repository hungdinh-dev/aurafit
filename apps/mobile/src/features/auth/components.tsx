import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { setDevPreview } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';
import {
  Button,
  Card,
  MIN_TOUCH,
  SegmentedControl,
  SymbolIcon,
  Text,
  composite,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';
import { useLanguage, type Language } from '@/i18n';

import { AuthIcon, decorativeSvgProps, type AuthIconName } from './icons';

/** Brand mark from Welcome.dc.html: mint aura glow, ring and core. */
export function AuraLogo({ size = 168 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 168 168" {...decorativeSvgProps}>
      <Defs>
        <RadialGradient id="aura" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={colors.tint} stopOpacity={0.55} />
          <Stop offset="70%" stopColor={colors.tint} stopOpacity={0.08} />
          <Stop offset="100%" stopColor={colors.tint} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={84} cy={84} r={84} fill="url(#aura)" />
      <Circle cx={84} cy={84} r={46} fill="none" stroke={colors.tint} strokeWidth={6} />
      <Circle cx={84} cy={84} r={26} fill={colors.tint} />
    </Svg>
  );
}

/** VI / EN toggle (Welcome.dc.html). Switches the whole app instantly and persists the choice. */
export function LanguageToggle() {
  const { t } = useTranslation('common');
  const [language, setLanguage] = useLanguage();
  return (
    <SegmentedControl<Language>
      accessibilityLabel={t('language.label')}
      segmentWidth={48}
      value={language}
      onChange={(value) => void setLanguage(value)}
      options={[
        { value: 'vi', label: t('language.viShort'), accessibilityLabel: t('language.vi') },
        { value: 'en', label: t('language.enShort'), accessibilityLabel: t('language.en') },
      ]}
    />
  );
}

/** Dev-only notice when EXPO_PUBLIC_SUPABASE_* are missing, with a way to browse the app anyway. */
export function DevConfigWarning() {
  const { t } = useTranslation('common');
  if (!__DEV__ || isSupabaseConfigured) return null;
  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <SymbolIcon name="exclamationmark.triangle.fill" size={18} color="warning" />
        <Text variant="headline">{t('dev.supabaseMissingTitle')}</Text>
      </View>
      <Text variant="footnote" color="secondary">
        {t('dev.supabaseMissingBody')}
      </Text>
      <Button
        title={t('dev.previewWithoutAccount')}
        variant="tinted"
        size="medium"
        block
        onPress={() => setDevPreview(true)}
      />
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Sign-in building blocks (LoginOtp.dc.html – screen 64)

/** Small brand lock-up for the sign-in header: ring + core + "AuraFit". */
export function BrandMark() {
  const { t } = useTranslation('common');
  const { colors } = useTheme();
  return (
    <View style={styles.brand}>
      <Svg width={26} height={26} viewBox="0 0 168 168" {...decorativeSvgProps}>
        <Circle cx={84} cy={84} r={62} fill="none" stroke={colors.tint} strokeWidth={14} />
        <Circle cx={84} cy={84} r={32} fill={colors.tint} />
      </Svg>
      <Text variant="headline" weight="700">
        {t('appName')}
      </Text>
    </View>
  );
}

/**
 * Header row of the sign-in screens: back button · brand · balancing spacer. The back button is a
 * bare line icon with a 44-pt hit area (UI-01 FR-4: no glass on a plain background).
 */
export function AuthHeader({ onBack, backLabel }: { onBack: () => void; backLabel: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        onPress={() => {
          haptics.light();
          onBack();
        }}
        style={({ pressed }) => [styles.round, { opacity: pressed ? 0.5 : 1 }]}>
        <AuthIcon name="chevronLeft" color={colors.label} size={24} strokeWidth={1.8} />
      </Pressable>
      <BrandMark />
      <View style={styles.round} />
    </View>
  );
}

/** Hero icon size (was a 28-pt glyph on a 56-pt tile). */
const HERO_ICON = 44;

const GOOGLE_LETTER = 'G';

/** Monochrome "G" badge of the mockups (web; iOS keeps the SF Symbol). */
export function GoogleMark({ color }: { color: string }) {
  return (
    <View aria-hidden style={[styles.googleMark, { borderColor: color }]}>
      <Text variant="caption" color={color} style={styles.googleLetter}>
        {GOOGLE_LETTER}
      </Text>
    </View>
  );
}

/** "Continue with Google" (inverted pill). `title` overrides the default "Sign in with Google". */
export function GoogleButton({
  onPress,
  loading,
  disabled,
  title,
}: {
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  const { t } = useTranslation('auth');
  const { colors } = useTheme();
  const web = Platform.OS === 'web';
  return (
    <Button
      title={title ?? t('google')}
      variant="inverted"
      symbol={web ? undefined : 'g.circle.fill'}
      leading={web ? <GoogleMark color={colors.background} /> : undefined}
      loading={loading}
      disabled={disabled}
      onPress={onPress}
    />
  );
}

/** "──── or ────" between Google and the email form. */
export function OrDivider({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View aria-hidden style={styles.divider}>
      <View style={[styles.rule, { backgroundColor: colors.separator }]} />
      <Text variant="footnote" color="secondary">
        {label}
      </Text>
      <View style={[styles.rule, { backgroundColor: colors.separator }]} />
    </View>
  );
}

/**
 * Inline alert: wrong code (danger) / expired code (warning). Announced by screen readers.
 * The soft tint (`--danger-soft` / `--warning-soft`) sits on the card colour, not the page: the red
 * title then stays ≥ 4.5:1 in light mode (4.7 vs 4.2 over the grey page).
 */
export function AuthNotice({ tone, title, body }: { tone: 'danger' | 'warning'; title: string; body: string }) {
  const { colors } = useTheme();
  const accent = tone === 'danger' ? colors.destructive : colors.warning;
  const soft = tone === 'danger' ? colors.destructiveSoft : colors.warningSoft;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: composite(soft, colors.surface) }]}>
      <AuthIcon name={tone === 'danger' ? 'alert' : 'clock'} color={accent} size={20} strokeWidth={2.2} />
      <View style={styles.noticeText}>
        <Text variant="subheadline" weight="600" color={tone === 'danger' ? 'destructive' : 'label'}>
          {title}
        </Text>
        <Text variant="footnote">{body}</Text>
      </View>
    </View>
  );
}

/**
 * Large line icon heading a message (not-invited / install-first / callback error). No tile behind
 * it (UI-01 "Icon sạch"); `tinted` draws it in the accent.
 */
export function IconTile({ name, tinted = false }: { name: AuthIconName; tinted?: boolean }) {
  const { colors } = useTheme();
  return (
    <View aria-hidden style={styles.heroIcon}>
      <AuthIcon name={name} color={tinted ? colors.tintText : colors.label} size={HERO_ICON} strokeWidth={1.8} />
    </View>
  );
}

/** Numbered step badge (install-first card). */
export function StepNumber({ n }: { n: number }) {
  const { colors } = useTheme();
  return (
    <View aria-hidden style={[styles.step, { backgroundColor: colors.tintSoft }]}>
      <Text variant="subheadline" weight="700" color="tint">
        {n}
      </Text>
    </View>
  );
}

export type InfoItem = { key: string; leading: React.ReactNode; text: string };

/** Card of short rows separated by hairlines (install steps, beta tips). */
export function InfoList({ items, accessibilityLabel }: { items: InfoItem[]; accessibilityLabel?: string }) {
  const { colors } = useTheme();
  return (
    <Card padding={0} accessibilityLabel={accessibilityLabel}>
      {items.map((item, i) => (
        <View
          key={item.key}
          style={[
            styles.infoRow,
            i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null,
          ]}>
          {item.leading}
          <Text variant="subheadline" style={styles.infoText}>
            {item.text}
          </Text>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: MIN_TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleMark: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleLetter: { fontSize: 12, lineHeight: 14, fontWeight: '800' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: spacing.md,
    paddingHorizontal: 14,
    borderRadius: radii.inner,
  },
  noticeText: { flex: 1, gap: 2 },
  heroIcon: { width: HERO_ICON, height: HERO_ICON },
  step: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  infoText: { flex: 1 },
});
