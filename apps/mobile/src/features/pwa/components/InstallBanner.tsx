import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { Button, Card, Text, radii, spacing } from '@/ui';

import { IN_APP_NAMES, shouldShowInstallBanner } from '../browser';
import { getBrowserInfo, hideInstallBanner, installBannerHiddenAt, isStandaloneWebApp } from '../environment';
import { promptInstall, useInstallPrompt } from '../installPrompt';

import { IconButton } from './BannerParts';

export type InstallBannerProps = {
  /** `welcome`: before sign-in (no Settings to point to yet). `today`: signed in. */
  placement: 'welcome' | 'today';
};

/**
 * "Cài app vào màn hình chính" (InstallGuide.dc.html, banner state · screen 37 · PWA-01). Web only,
 * hidden in the installed app, for 7 days after "hide", and on desktop browsers that cannot
 * install. Chrome / Edge with a captured install prompt get a direct "Cài app" button; others open
 * the install guide (/install); in-app browsers (Zalo, Messenger…) are told to open Safari / Chrome.
 */
export function InstallBanner(props: InstallBannerProps) {
  return Platform.OS === 'web' ? <WebInstallBanner {...props} /> : null;
}

function WebInstallBanner({ placement }: InstallBannerProps) {
  const { t } = useTranslation('pwa');
  const router = useRouter();
  const prompt = useInstallPrompt();
  const [browser] = useState(getBrowserInfo);
  const [hiddenAt, setHiddenAt] = useState(installBannerHiddenAt);
  const [now] = useState(() => Date.now());
  const [justHidden, setJustHidden] = useState(false);

  const visible = shouldShowInstallBanner({
    web: true,
    standalone: isStandaloneWebApp() || prompt.installed,
    browser,
    canPrompt: prompt.canPrompt,
    dismissedAt: hiddenAt,
    now,
  });
  if (!visible && !justHidden) return null;

  const hide = () => {
    const at = Date.now();
    hideInstallBanner(at);
    setHiddenAt(at);
    setJustHidden(true);
  };

  const inApp = browser.inApp;
  const browserName = browser.os === 'android' ? t('browsers.chrome') : t('browsers.safari');
  const appName = inApp == null ? '' : inApp === 'webview' ? t('inAppApps.other') : IN_APP_NAMES[inApp];
  const direct = !inApp && prompt.canPrompt;

  let title = t('banner.title');
  let body = browser.os === 'desktop' ? t('banner.bodyDesktop') : t('banner.body');
  if (inApp) {
    title = t('banner.inAppTitle', { browser: browserName });
    body = t('banner.inAppBody', { app: appName });
  }

  return (
    // Persistent wrapper: swapping the card for the "hidden" note is announced (aria-live).
    <View aria-live="polite">
      {justHidden ? (
        <Text variant="footnote" color="secondary" style={styles.hiddenNote}>
          {placement === 'today' ? t('banner.hidden') : t('banner.hiddenSignedOut')}
        </Text>
      ) : (
        <Card style={styles.card} role="region" aria-label={t('banner.label')}>
          <Image source={{ uri: '/icons/icon-192.png' }} style={styles.icon} aria-hidden />
          <View style={styles.texts}>
            <Text variant="headline">{title}</Text>
            <Text variant="subheadline" color="secondary">
              {body}
            </Text>
            <Button
              title={inApp ? t('banner.howToOpen') : direct ? t('banner.install') : t('banner.howTo')}
              variant="tinted"
              size="small"
              symbol={direct ? 'plus.app' : undefined}
              style={styles.action}
              onPress={() => {
                if (!direct) {
                  router.push('/install');
                  return;
                }
                void promptInstall().then((outcome) => {
                  if (outcome === 'unavailable') router.push('/install');
                });
              }}
            />
          </View>
          <View style={styles.close}>
            <IconButton symbol="xmark" label={t('banner.hide')} onPress={hide} secondary />
          </View>
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingRight: spacing.sm },
  icon: { width: 44, height: 44, borderRadius: radii.tile + 2 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  action: { marginTop: spacing.sm },
  close: { marginTop: spacing.xs },
  hiddenNote: { paddingHorizontal: spacing.lg },
});
