import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { InstallGuide } from '@/features/pwa/components/InstallGuide';

/**
 * Cài app vào màn hình chính – screen 37 · PWA-01 (InstallGuide.dc.html). Public route (also before
 * sign-in): opened from the install banner on Welcome / Today, Settings → Cài app, and the link
 * copied from an in-app browser.
 */
export default function InstallScreen() {
  const { t } = useTranslation('pwa');
  return (
    <>
      <BackHeader />
      {/* Browser tab title on web. */}
      <Stack.Screen options={{ title: t('guide.screenTitle') }} />
      <InstallGuide />
    </>
  );
}
