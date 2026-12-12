import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Text, spacing } from '@/ui';

import { ACTIVITY_KCAL_ROUTE } from '../useEnergyText';

/** Source order of session estimates (HLT-08 BR-2) and, optionally, the link to FR-6. */
export function EnergyFootnote({ showLink = true }: { showLink?: boolean }) {
  const { t } = useTranslation('health');
  return (
    <View style={styles.wrap}>
      <Text variant="caption" color="secondary">
        {t('energy.order')}
      </Text>
      {showLink ? <EnergyHowLink /> : null}
    </View>
  );
}

/** "Cách tính" text button (44 pt) opening "Calo vận động được tính thế nào". */
export function EnergyHowLink() {
  const { t } = useTranslation('health');
  const router = useRouter();
  return (
    <Button
      title={t('energy.howLink')}
      variant="plain"
      size="medium"
      symbol="info.circle"
      block={false}
      accessibilityHint={t('energy.howTitle')}
      onPress={() => router.push(ACTIVITY_KCAL_ROUTE)}
      style={styles.link}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, paddingHorizontal: spacing.lg },
  link: { alignSelf: 'flex-start', paddingHorizontal: 0 },
});
