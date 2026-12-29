import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Button, Card, FadeIn, SkeletonGroup, SkeletonText, Text, spacing } from '@/ui';

import { useWeeklyReview } from '../hooks';
import { reviewLineText } from '../tdeeReview';

/** Weekly review of the calorie target on `/health/log` (HLT-03): what is in use and the last review. */
export function WeeklyReviewCard() {
  const { t } = useTranslation(['health', 'common']);
  const { t: tPlan } = useTranslation('plan');
  const f = useFormat();
  const router = useRouter();
  const { current, view, loading, failed, retry } = useWeeklyReview();
  return (
    <Card style={styles.stack}>
      <Text variant="footnote" color="secondary">
        {t('health:log.tdeeTitle')}
      </Text>
      {current?.tdee_kcal ? (
        <FadeIn>
          <Text variant="headline">{t('health:log.tdeeCurrent', { tdee: f.num(current.tdee_kcal), kcal: f.num(current.kcal) })}</Text>
        </FadeIn>
      ) : null}
      {loading ? (
        <SkeletonGroup style={styles.stack}>
          {current ? null : <SkeletonText variant="headline" width="80%" />}
          <SkeletonText lines={2} variant="subheadline" />
        </SkeletonGroup>
      ) : (
        <FadeIn style={styles.stack}>
          {failed ? (
            <>
              <Text variant="subheadline" color="destructive" accessibilityLiveRegion="polite">
                {t('health:log.tdeeError')}
              </Text>
              <Button title={t('common:actions.retry')} variant="gray" size="medium" onPress={retry} />
            </>
          ) : view.kind === 'proposal' ? (
            <>
              <Text variant="subheadline">{t('health:log.tdeeProposal')}</Text>
              <Button title={t('health:log.tdeeProposalAction')} variant="tinted" size="medium" onPress={() => router.dismissTo('/plan')} />
            </>
          ) : (
            <Text variant="subheadline" color="secondary">
              {reviewLineText(view, tPlan, f)}
            </Text>
          )}
        </FadeIn>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
});
