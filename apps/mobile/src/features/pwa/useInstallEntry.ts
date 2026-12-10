import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { isStandaloneWebApp } from './environment';
import { useInstallPrompt } from './installPrompt';

export type InstallEntry = {
  title: string;
  /** "Đã cài" when running as the installed app. */
  value?: string;
  open: () => void;
};

/**
 * Settings → "Cài app" row (screen 37). Null on iOS native (nothing to install). Usage:
 * `{install ? <ListRow title={install.title} value={install.value} onPress={install.open} /> : null}`
 */
export function useInstallEntry(): InstallEntry | null {
  const { t } = useTranslation('pwa');
  const router = useRouter();
  const prompt = useInstallPrompt();
  const [standalone] = useState(isStandaloneWebApp);
  if (Platform.OS !== 'web') return null;
  return {
    title: t('settingsRow.title'),
    value: standalone || prompt.installed ? t('settingsRow.installed') : undefined,
    open: () => router.push('/install'),
  };
}
