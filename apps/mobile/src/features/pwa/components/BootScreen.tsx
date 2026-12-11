import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Text, spacing, useTheme } from '@/ui';

/** After this long without the app, offer a reload (same delay as the static one in public/index.html). */
const RETRY_AFTER_MS = 12_000;

/**
 * Web only: what the root layout draws while it waits for the session and language (the first
 * React render replaces the static placeholder of public/index.html, so without this the page
 * was blank). Same look as that placeholder: name, spinner, and a reload link if it takes long.
 * Native keeps the splash screen up instead and renders nothing.
 */
export function BootScreen() {
  const { t } = useTranslation('common');
  const { colors } = useTheme();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const timer = setTimeout(() => setSlow(true), RETRY_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  if (Platform.OS !== 'web') return null;
  return (
    <View style={styles.root} accessibilityRole="progressbar" accessibilityLabel={t('loading')}>
      <Text variant="title" weight="700">
        {t('appName')}
      </Text>
      <ActivityIndicator color={colors.tint} />
      {slow ? (
        <Pressable accessibilityRole="button" onPress={() => window.location.reload()} hitSlop={8}>
          <Text color="tint">{t('reloadSlow')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
});
