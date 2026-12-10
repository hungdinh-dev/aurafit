/**
 * Install guide – InstallGuide.dc.html / InstallGuideLight.dc.html (screen 37 · PWA-01).
 *
 * - Installed (standalone) or native iOS app → "AuraFit đã được cài".
 * - In-app browser (Zalo, Messenger, Facebook, Instagram, TikTok…) → open in Safari / Chrome, with
 *   a copy-link button (Clipboard API, legacy copy, or the link shown to copy by hand).
 * - Otherwise: benefits + iPhone / Android / Computer tabs (the user's platform first). Chrome /
 *   Edge with a captured `beforeinstallprompt` get a real "Install" button; iPhone gets the Share →
 *   Add to Home Screen steps with drawings, plus what changes after installing.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';

import { StepNumber } from '@/features/auth/components';
import { Button, Card, Screen, SegmentedControl, SymbolIcon, Text, radii, spacing, useTheme, type SFSymbol } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { IN_APP_NAMES, type BrowserInfo, type DeviceOs } from '../browser';
import { copyText, getBrowserInfo, hideInstallBanner, installGuideUrl, isStandaloneWebApp } from '../environment';
import { promptInstall, useInstallPrompt, type InstallOutcome } from '../installPrompt';

import { ChromeMenuVisual, HomeScreenVisual, InAppMenuVisual, SafariShareVisual, ShareSheetVisual } from './InstallVisuals';

export function InstallGuide() {
  if (Platform.OS !== 'web') return <InstalledState native />;
  return <WebInstallGuide />;
}

function WebInstallGuide() {
  const [browser] = useState(getBrowserInfo);
  const [standalone] = useState(isStandaloneWebApp);
  if (standalone) return <InstalledState />;
  if (browser.inApp) return <InAppGuide browser={browser} />;
  return <Guide browser={browser} />;
}

/** "Để sau": snooze the banner too, then leave (or go home when the guide was opened directly). */
function useLater() {
  const router = useRouter();
  return () => {
    hideInstallBanner();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
}

// ---------------------------------------------------------------------------------------------

function Guide({ browser }: { browser: BrowserInfo }) {
  const { t } = useTranslation('pwa');
  const later = useLater();
  const [platform, setPlatform] = useState<DeviceOs>(browser.os);
  // The real install button only makes sense on the tab of the device we are on.
  const own = platform === browser.os;

  return (
    <Screen gap={spacing.xl}>
      <Hero title={t('guide.title')} subtitle={t('guide.subtitle')} />
      <Benefits />
      <SegmentedControl
        accessibilityLabel={t('guide.platformLabel')}
        value={platform}
        onChange={setPlatform}
        options={(['ios', 'android', 'desktop'] as const).map((p) => ({ value: p, label: t(`guide.platforms.${p}`) }))}
      />
      {platform === 'ios' ? <IosSteps browser={own ? browser : null} /> : null}
      {platform === 'android' ? <AndroidSteps own={own} /> : null}
      {platform === 'desktop' ? <DesktopSteps own={own} /> : null}
      <Button title={t('guide.later')} variant="plain" onPress={later} />
    </Screen>
  );
}

function Hero({ title, subtitle, symbol }: { title: string; subtitle: string; symbol?: SFSymbol }) {
  const { colors } = useTheme();
  return (
    <View style={styles.hero}>
      {symbol ? (
        <View aria-hidden style={[styles.heroTile, { backgroundColor: colors.tintSoft }]}>
          <SymbolIcon name={symbol} size={34} color={colors.tintText} />
        </View>
      ) : (
        <Image source={{ uri: '/icons/icon-192.png' }} style={styles.heroIcon} aria-hidden />
      )}
      <Text variant="title" align="center" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body" color="secondary" align="center">
        {subtitle}
      </Text>
    </View>
  );
}

function Benefits() {
  const { t } = useTranslation('pwa');
  const { colors } = useTheme();
  const items: [SFSymbol, string][] = [
    ['arrow.up.left.and.arrow.down.right', t('guide.benefitFullscreen')],
    ['bell.fill', t('guide.benefitReminders')],
    ['wifi.slash', t('guide.benefitOffline')],
  ];
  return (
    <Card padding={0} role="list" aria-label={t('guide.benefitsLabel')}>
      {items.map(([symbol, label], i) => (
        <View
          key={symbol}
          role="listitem"
          style={[styles.benefit, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
          <View aria-hidden style={[styles.benefitIcon, { backgroundColor: colors.tintSoft }]}>
            <SymbolIcon name={symbol} size={16} color={colors.tintText} />
          </View>
          <Text variant="subheadline" style={styles.flex}>
            {label}
          </Text>
        </View>
      ))}
    </Card>
  );
}

/** One numbered step: the title is a heading read as "Bước 1: …". */
function Step({ n, title, body, children }: { n: number; title: string; body: string; children?: React.ReactNode }) {
  const { t } = useTranslation('pwa');
  return (
    <View style={styles.step}>
      <View style={styles.stepHead}>
        <StepNumber n={n} />
        <View style={styles.flex}>
          <Text variant="headline" accessibilityRole="header" accessibilityLabel={t('guide.stepLabel', { n, title })}>
            {title}
          </Text>
          <Text variant="subheadline" color="secondary">
            {body}
          </Text>
        </View>
      </View>
      {children}
    </View>
  );
}

function Note({ children, symbol = 'info.circle' }: { children: React.ReactNode; symbol?: SFSymbol }) {
  const { colors } = useTheme();
  return (
    <View style={styles.note}>
      <SymbolIcon name={symbol} size={17} color={colors.secondaryLabel} />
      <View style={styles.flex}>{children}</View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// iPhone
// ---------------------------------------------------------------------------------------------

function IosSteps({ browser }: { browser: BrowserInfo | null }) {
  const { t } = useTranslation('pwa');
  const { colors } = useTheme();
  const [signInOpen, setSignInOpen] = useState(false);
  const notSafari = browser?.iosBrowser != null && browser.iosBrowser !== 'safari';
  const bold = { bold: <Text variant="subheadline" weight="600" /> };

  return (
    <View style={styles.section} aria-label={t('guide.stepsLabel')} role="group">
      {notSafari ? (
        <Card level="nested">
          <Note>
            <Text variant="subheadline">{t('guide.ios.otherBrowser')}</Text>
          </Note>
        </Card>
      ) : null}
      <Card style={styles.card}>
        <Step n={1} title={t('guide.ios.step1Title')} body={t('guide.ios.step1Body')}>
          <SafariShareVisual />
        </Step>
      </Card>
      <Card style={styles.card}>
        <Step n={2} title={t('guide.ios.step2Title')} body={t('guide.ios.step2Body')}>
          <ShareSheetVisual />
        </Step>
      </Card>
      <Card style={styles.card}>
        <Step n={3} title={t('guide.ios.step3Title')} body={t('guide.ios.step3Body')}>
          <HomeScreenVisual />
        </Step>
      </Card>

      <Card style={styles.card}>
        <View style={styles.noteTitle}>
          <SymbolIcon name="info.circle" size={17} color={colors.tintText} />
          <Text variant="headline" accessibilityRole="header">
            {t('guide.ios.notesTitle')}
          </Text>
        </View>
        <Bullet>
          <Text variant="subheadline">
            <Trans t={t} i18nKey="guide.ios.noteSignIn" components={bold} />
          </Text>
        </Bullet>
        <Bullet>
          <Text variant="subheadline">
            <Trans t={t} i18nKey="guide.ios.noteNotifications" components={bold} />
          </Text>
        </Bullet>
      </Card>

      <Disclosure title={t('guide.ios.signInToggle')} expanded={signInOpen} onToggle={() => setSignInOpen((v) => !v)} />
      {signInOpen ? (
        <Card style={styles.card}>
          <Text variant="headline" accessibilityRole="header">
            {t('guide.ios.signInTitle')}
          </Text>
          {[t('guide.ios.signInStep1'), t('guide.ios.signInStep2'), t('guide.ios.signInStep3')].map((text, i) => (
            <View key={text} style={styles.numbered}>
              <StepNumber n={i + 1} />
              <Text variant="subheadline" style={styles.flex}>
                {text}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.bullet}>
      <View aria-hidden style={[styles.dot, { backgroundColor: colors.tint }]} />
      <View style={styles.flex}>{children}</View>
    </View>
  );
}

/** Tinted pill button that shows / hides a section (`aria-expanded`). */
function Disclosure({ title, expanded, onToggle }: { title: string; expanded: boolean; onToggle: () => void }) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <Pressable
      accessibilityRole="button"
      aria-expanded={expanded}
      onPress={onToggle}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        styles.disclosure,
        { backgroundColor: colors.tintSoft, opacity: pressed ? 0.7 : 1 },
        ring.style,
      ]}>
      <Text variant="headline" color="tint" align="center" style={styles.flex}>
        {title}
      </Text>
      <SymbolIcon name={expanded ? 'chevron.up' : 'chevron.down'} size={14} color={colors.tintText} weight="semibold" />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------------------------
// Android / Computer: the browser's own install dialog when we have it, manual steps otherwise
// ---------------------------------------------------------------------------------------------

function useInstallButton() {
  const prompt = useInstallPrompt();
  const [state, setState] = useState<'idle' | 'waiting' | InstallOutcome>('idle');
  const install = async () => {
    setState('waiting');
    setState(await promptInstall());
  };
  return { canPrompt: prompt.canPrompt || state === 'waiting', installed: prompt.installed, state, install };
}

function InstallResult({ state }: { state: 'idle' | 'waiting' | InstallOutcome }) {
  const { t } = useTranslation('pwa');
  if (state !== 'accepted' && state !== 'dismissed') return null;
  return (
    <Text variant="subheadline" color={state === 'accepted' ? 'success' : 'secondary'} accessibilityLiveRegion="polite">
      {state === 'accepted' ? t('guide.accepted') : t('guide.dismissed')}
    </Text>
  );
}

function AndroidSteps({ own }: { own: boolean }) {
  const { t } = useTranslation('pwa');
  const button = useInstallButton();
  const showButton = own && (button.canPrompt || button.state === 'accepted' || button.state === 'dismissed');

  return (
    <View style={styles.section}>
      {showButton ? (
        <Card style={styles.card}>
          {button.state !== 'accepted' ? (
            <Button
              title={button.state === 'waiting' ? t('guide.android.installWaiting') : t('guide.android.install')}
              symbol="plus.app"
              disabled={button.state === 'waiting' || !button.canPrompt}
              onPress={() => void button.install()}
            />
          ) : null}
          <InstallResult state={button.state} />
          <Text variant="subheadline" color="secondary">
            {t('guide.android.installHint')}
          </Text>
        </Card>
      ) : null}
      {showButton ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('guide.android.manualCaption')}
        </Text>
      ) : null}
      <Card style={styles.card}>
        <Step n={1} title={t('guide.android.step1Title')} body={t('guide.android.step1Body')} />
        <Step n={2} title={t('guide.android.step2Title')} body={t('guide.android.step2Body')}>
          <ChromeMenuVisual />
        </Step>
      </Card>
      <Card level="nested">
        <Note>
          <Text variant="subheadline">{t('guide.android.note')}</Text>
        </Note>
      </Card>
    </View>
  );
}

function DesktopSteps({ own }: { own: boolean }) {
  const { t } = useTranslation('pwa');
  const button = useInstallButton();
  const showButton = own && (button.canPrompt || button.state === 'accepted' || button.state === 'dismissed');

  return (
    <View style={styles.section}>
      {showButton ? (
        <Card style={styles.card}>
          {button.state !== 'accepted' ? (
            <Button
              title={button.state === 'waiting' ? t('guide.desktop.installWaiting') : t('guide.desktop.install')}
              symbol="plus.app"
              disabled={button.state === 'waiting' || !button.canPrompt}
              onPress={() => void button.install()}
            />
          ) : null}
          <InstallResult state={button.state} />
          <Text variant="subheadline" color="secondary">
            {t('guide.desktop.installHint')}
          </Text>
        </Card>
      ) : null}
      <Text variant="footnote" color="secondary" style={styles.caption}>
        {t('guide.desktop.manualCaption')}
      </Text>
      <Card style={styles.card}>
        <Step n={1} title={t('guide.desktop.chromeTitle')} body={t('guide.desktop.chromeBody')} />
        <Step n={2} title={t('guide.desktop.safariTitle')} body={t('guide.desktop.safariBody')} />
      </Card>
      <Card level="nested">
        <Note>
          <Text variant="subheadline">{t('guide.desktop.note')}</Text>
        </Note>
      </Card>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// In-app browsers
// ---------------------------------------------------------------------------------------------

function InAppGuide({ browser }: { browser: BrowserInfo }) {
  const { t } = useTranslation('pwa');
  const later = useLater();
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const url = installGuideUrl();
  const browserName = browser.os === 'android' ? t('browsers.chrome') : t('browsers.safari');
  const app = browser.inApp == null || browser.inApp === 'webview' ? t('inAppApps.other') : IN_APP_NAMES[browser.inApp];
  const bold = { bold: <Text variant="subheadline" weight="600" /> };

  return (
    <Screen gap={spacing.xl}>
      <Hero
        symbol="safari"
        title={t('inApp.title', { browser: browserName })}
        subtitle={t('inApp.body', { app })}
      />
      <Card style={styles.card} role="list" aria-label={t('guide.stepsLabel')}>
        {(['inApp.step1', 'inApp.step2'] as const).map((key, i) => (
          <View key={key} role="listitem" style={styles.numbered}>
            <StepNumber n={i + 1} />
            <Text variant="subheadline" style={styles.flex}>
              <Trans t={t} i18nKey={key} components={bold} />
            </Text>
          </View>
        ))}
        <InAppMenuVisual />
      </Card>

      <View style={styles.section}>
        <Button
          title={copy === 'copied' ? t('inApp.copied') : t('inApp.copy')}
          symbol={copy === 'copied' ? 'checkmark' : 'doc.on.doc'}
          onPress={() => void copyText(url).then((ok) => setCopy(ok ? 'copied' : 'failed'))}
        />
        <View accessibilityLiveRegion="polite">
          {copy === 'failed' ? (
            <Text variant="footnote" color="secondary" align="center">
              {t('inApp.copyFailed')}
            </Text>
          ) : null}
        </View>
        <Card level="nested" style={styles.linkBox}>
          <Text variant="subheadline" selectable accessibilityLabel={`${t('inApp.linkLabel')}: ${url}`}>
            {url}
          </Text>
        </Card>
        <Button title={t('inApp.continueHere')} variant="plain" onPress={later} />
      </View>
      <Text variant="footnote" color="secondary" style={styles.caption}>
        {t('inApp.caption', { browser: browserName })}
      </Text>
    </Screen>
  );
}

// ---------------------------------------------------------------------------------------------

function InstalledState({ native = false }: { native?: boolean }) {
  const { t } = useTranslation('pwa');
  return (
    <Screen gap={spacing.xl}>
      <Hero
        symbol="checkmark.circle.fill"
        title={t('guide.installed.title')}
        subtitle={native ? t('guide.installed.nativeBody') : t('guide.installed.body')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  hero: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm },
  heroIcon: { width: 72, height: 72, borderRadius: 16, marginBottom: spacing.sm },
  heroTile: {
    width: 72,
    height: 72,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.lg },
  benefitIcon: { width: 30, height: 30, borderRadius: radii.tile, alignItems: 'center', justifyContent: 'center' },
  section: { gap: spacing.md },
  card: { gap: spacing.lg },
  step: { gap: spacing.md },
  stepHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  noteTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  numbered: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  disclosure: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  caption: { paddingHorizontal: spacing.lg },
  linkBox: { paddingVertical: spacing.md },
});
