import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AuraLogo, DevConfigWarning, GoogleButton, LanguageToggle } from '@/features/auth/components';
import { authErrorMessage } from '@/features/auth/errors';
import { useGoogleSignIn } from '@/features/auth/useGoogleSignIn';
import { InstallBanner } from '@/features/pwa/components/InstallBanner';
import { isSupabaseConfigured } from '@/lib/supabase';
import { Button, Screen, Text, spacing } from '@/ui';

/**
 * Welcome & sign-in entry (mockup: Welcome.dc.html, screen 15 – ONB-01, ONB-02).
 * Web hides Google until the project has the provider enabled; email (screen 64) is then the
 * primary action. Buttons say "Sign in": "Continue with…" read as sign-up only, and returning
 * users looked for a sign-in button that wasn't there.
 */
export default function WelcomeScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const router = useRouter();
  const google = useGoogleSignIn();

  return (
    <Screen contentStyle={styles.content} gap={spacing.xl}>
      <View className="flex-row justify-end">
        <LanguageToggle />
      </View>

      <View style={styles.hero}>
        <AuraLogo />
        <Text style={styles.brand} accessibilityRole="header">
          {t('common:appName')}
        </Text>
        <Text variant="title" align="center" style={styles.title}>
          {t('auth:welcome.title')}
        </Text>
        <Text variant="body" color="secondary" align="center">
          {t('auth:welcome.subtitle')}
        </Text>
      </View>

      <View style={styles.actions}>
        {/* Web, not installed: install before signing in (screen 37 · PWA-01). Native: nothing. */}
        <InstallBanner placement="welcome" />
        <DevConfigWarning />
        {google.available ? (
          <GoogleButton loading={google.loading} disabled={!isSupabaseConfigured} onPress={google.start} />
        ) : null}
        <Button
          title={t('auth:email')}
          variant={google.available ? 'gray' : 'filled'}
          disabled={!isSupabaseConfigured}
          onPress={() => router.push('/sign-in')}
        />
        {google.error ? (
          <Text variant="footnote" color="destructive" align="center">
            {authErrorMessage(google.error, t)}
          </Text>
        ) : null}
        {/* Same buttons for returning and new users: signing in creates the account the first time. */}
        <Text variant="footnote" color="secondary" align="center">
          {t('auth:welcome.newUser')}
        </Text>
        <Text variant="caption" color="secondary" align="center" style={styles.legal}>
          {t('auth:welcome.legal')}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'space-between' },
  hero: { alignItems: 'center', gap: 18, paddingHorizontal: spacing.xs },
  brand: { fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -0.8 },
  title: { fontSize: 24, lineHeight: 30 },
  actions: { gap: spacing.md },
  legal: { fontWeight: '400', marginTop: spacing.xs },
});
