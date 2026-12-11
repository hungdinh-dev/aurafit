import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BrandMark, DevConfigWarning, LanguageToggle } from '@/features/auth/components';
import { WelcomeHero } from '@/features/onboarding/components';
import { InstallBanner } from '@/features/pwa/components/InstallBanner';
import { Button, Chip, Screen, Text, spacing } from '@/ui';

/**
 * Welcome (WelcomeSnap.dc.html, board 72 – ONB-01): what the photo log does, then "Get started"
 * → the entry survey (before any account; the plan is saved with Google / an email code at the
 * end) or "Already have an account? Sign in".
 */
export default function WelcomeScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const router = useRouter();

  return (
    <Screen contentStyle={styles.content} gap={spacing.lg}>
      <View style={styles.top}>
        <BrandMark />
        <LanguageToggle />
      </View>

      <WelcomeHero />

      <View style={styles.copy}>
        <Text variant="title" align="center" accessibilityRole="header" style={styles.title}>
          {t('auth:welcome.title')}
        </Text>
        <Text variant="body" color="secondary" align="center">
          {t('auth:welcome.subtitle')}
        </Text>
        <View style={styles.modes}>
          <Chip label={t('auth:welcome.modePhoto')} symbol="camera.fill" />
          <Chip label={t('auth:welcome.modeText')} symbol="text.bubble.fill" />
          <Chip label={t('auth:welcome.modeBarcode')} symbol="barcode.viewfinder" />
        </View>
      </View>

      <View style={styles.actions}>
        {/* Web, not installed: install first so answers and sign-in aren't lost (screen 37 · PWA-01). */}
        <InstallBanner placement="welcome" />
        <DevConfigWarning />
        <Button title={t('auth:welcome.start')} onPress={() => router.push('/survey')} />
        <Text variant="footnote" color="secondary" align="center">
          {t('auth:welcome.startHint')}
        </Text>
        <Button title={t('auth:welcome.haveAccount')} variant="plain" onPress={() => router.push('/sign-in')} />
        <Text variant="caption" color="secondary" align="center" style={styles.legal}>
          {t('auth:welcome.legal')}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  copy: { gap: spacing.md, paddingHorizontal: spacing.xs },
  title: { fontSize: 26, lineHeight: 32 },
  modes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  actions: { gap: spacing.md },
  legal: { fontWeight: '400', marginTop: spacing.xs },
});
