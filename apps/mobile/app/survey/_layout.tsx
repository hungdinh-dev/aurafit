import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/ui';

/**
 * Entry survey v2 (OnbMap.dc.html): questions → build → plan → save. Outside the auth guard on
 * purpose: reachable signed out (survey before the account), signed in without onboarding, and
 * for "redo my plan" (`/survey?mode=redo`). Screens draw their own header (SurveyFrame).
 */
export default function SurveyLayout() {
  const { t } = useTranslation('common');
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        // `title` = browser tab title on web.
        title: t('appName'),
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
