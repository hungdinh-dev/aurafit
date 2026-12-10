import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/ui';

export default function AuthLayout() {
  const { t } = useTranslation(['auth', 'common']);
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}>
      {/* `title` = browser tab title on web. */}
      <Stack.Screen name="welcome" options={{ title: t('common:appName') }} />
      {/* The sign-in screen draws its own header (back button changes meaning per step). */}
      <Stack.Screen name="sign-in" options={{ title: `${t('auth:signIn.title')} · ${t('common:appName')}` }} />
    </Stack>
  );
}
