import { useRoute, type Href } from 'expo-router';
import { HeaderBackButton, useNavigationState } from 'expo-router/react-navigation';
import { useTranslation } from 'react-i18next';
import type { ColorValue } from 'react-native';

import { useGoBack } from '@/lib/useGoBack';

/**
 * Back button for a pushed screen that is the first of its stack: opened by a reload, a link or a
 * notification. The navigator draws its own button only when there is a previous screen, so without
 * this the bar was empty and the screen had no way out (the tab bar is not shown on pushed screens).
 */
export function useFirstScreenBack(parent?: Href) {
  const { t } = useTranslation('common');
  const route = useRoute();
  const isFirst = useNavigationState((s) => s.routes[0]?.key === route.key);
  const goBack = useGoBack(parent);
  if (!isFirst) return null;
  return {
    headerLeft: ({ tintColor }: { tintColor?: ColorValue }) => (
      <HeaderBackButton displayMode="minimal" tintColor={tintColor} accessibilityLabel={t('actions.back')} onPress={goBack} />
    ),
  };
}
