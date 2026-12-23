import { Redirect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { asMealSlot } from '@/features/nutrition/analysis';
import { useMeal } from '@/features/nutrition/api';
import { MealTotalsCardSkeleton } from '@/features/nutrition/components/MealTotalsCard';
import { useAuth } from '@/lib/auth';
import { Button, Screen, SkeletonGroup, Text } from '@/ui';

/**
 * Old address of one logged entry. Since NUT-25 a slot is one page, so it forwards to the slot the
 * entry is in; kept so earlier links still open the right meal.
 */
export default function MealLinkScreen() {
  const { t } = useTranslation(['nutrition', 'common']);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const meal = useMeal(id);

  if (meal.data) {
    return <Redirect href={{ pathname: '/diary/slot', params: { date: meal.data.local_date, slot: asMealSlot(meal.data.meal_slot) } }} />;
  }
  return (
    <View style={styles.fill}>
      <BackHeader />
      <Screen>
        {user && meal.isLoading ? (
          <SkeletonGroup>
            <MealTotalsCardSkeleton />
          </SkeletonGroup>
        ) : (
          <>
            <Text variant="body" color="secondary">
              {t(!user ? 'nutrition:detail.signIn' : meal.isError ? 'nutrition:detail.loadError' : 'nutrition:detail.notFound')}
            </Text>
            {user && meal.isError ? (
              <Button title={t('common:actions.retry')} variant="gray" size="medium" onPress={() => void meal.refetch()} />
            ) : null}
          </>
        )}
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
