import { NativeTabs } from 'expo-router/native-tabs';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { CaptureButton } from '@/features/capture/CaptureButton';
import { CheckinSheet } from '@/features/checkin/components/CheckinSheet';
import { useTheme } from '@/ui';

/**
 * Native tab bar (UITabBarController): iOS 26 draws Liquid Glass and minimizes it on scroll.
 * Hôm nay · Kế hoạch · Tập · Tiến độ · Tôi + the floating capture button (opens /food/add as a sheet).
 * Selected tab (UI-01 FR-3): filled SF Symbol in mint + bold label; no Material indicator pill on
 * Android. (iOS 26 draws its own system selection, which apps cannot remove.)
 */
export default function TabsLayout() {
  const { t } = useTranslation('common');
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <NativeTabs
        tintColor={colors.tint}
        minimizeBehavior="onScrollDown"
        labelStyle={{ selected: { fontWeight: '700' } }}
        disableIndicator>
        <NativeTabs.Trigger name="today">
          <NativeTabs.Trigger.Label>{t('tabs.today')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="plan">
          <NativeTabs.Trigger.Label>{t('tabs.plan')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'flag', selected: 'flag.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="train">
          <NativeTabs.Trigger.Label>{t('tabs.train')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'dumbbell', selected: 'dumbbell.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="progress">
          <NativeTabs.Trigger.Label>{t('tabs.progress')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="chart.xyaxis.line" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="me">
          <NativeTabs.Trigger.Label>{t('tabs.me')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} />
        </NativeTabs.Trigger>
      </NativeTabs>
      <CaptureButton />
      <CheckinSheet />
    </View>
  );
}
