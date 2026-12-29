/** The Plan tab before there is a plan to show (board P6): no goal yet, loading, could not load. */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Button, Card, LineIcon, Skeleton, SkeletonGroup, SymbolIcon, Text, radii, spacing } from '@/ui';

/** `hasDraft`: a guest who answered the whole survey on this device but has no account yet. */
export function PlanNone({ hasDraft }: { hasDraft: boolean }) {
  const { t } = useTranslation('plan');
  const router = useRouter();
  return (
    <Card style={{ marginTop: spacing.sm, paddingTop: 28, paddingHorizontal: 20, paddingBottom: 20 }}>
      <LineIcon name="flag" size={32} color="tint" />
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {t('tab.none.title')}
      </Text>
      <Text variant="subheadline" color="secondary" style={styles.body}>
        {t(hasDraft ? 'tab.none.draftBody' : 'tab.none.body')}
      </Text>
      <Button
        title={t(hasDraft ? 'tab.none.draftCta' : 'tab.none.cta')}
        onPress={() => router.push(hasDraft ? '/survey/plan' : '/survey')}
        style={styles.button}
      />
    </Card>
  );
}

export function PlanSkeleton() {
  return (
    <SkeletonGroup style={styles.skeleton}>
      <Skeleton height={252} radius={radii.group} />
      <Skeleton width={120} height={26} radius={10} style={styles.skeletonTitle} />
      <Skeleton height={262} radius={radii.group} />
    </SkeletonGroup>
  );
}

export function PlanError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation(['plan', 'common']);
  return (
    <Card role="alert" style={{ marginTop: spacing.sm, alignItems: 'center', paddingTop: 32, paddingHorizontal: 24, paddingBottom: 24 }}>
      <SymbolIcon name="wifi.slash" size={32} color="secondary" />
      <Text variant="headline" align="center" style={styles.title}>
        {t('tab.error.title')}
      </Text>
      <Text variant="subheadline" color="secondary" align="center" style={styles.body}>
        {t('tab.error.body')}
      </Text>
      <Button title={t('common:actions.retry')} variant="gray" onPress={onRetry} style={styles.button} />
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 14 },
  body: { marginTop: 6 },
  button: { marginTop: 20 },
  skeleton: { gap: spacing.lg },
  skeletonTitle: { marginTop: spacing.sm },
});
