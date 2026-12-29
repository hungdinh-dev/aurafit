import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { ARTICLES, TOPICS, articleBySlug, articlesOf, picksForGoal, searchArticles } from '@/features/handbook/content';
import { ArticleRow, TopicCard, pick, useLang } from '@/features/handbook/components';
import { useSavedArticles } from '@/features/handbook/saved';
import { useCurrentGoal } from '@/features/nutrition/api';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useAuth } from '@/lib/auth';
import { GroupedList, ListRow, Screen, Text, TextField, spacing } from '@/ui';

/**
 * Cẩm nang (KNW-01, canvas K1), opened from Tôi since Kế hoạch has the tab (PRG-07). Topic cards
 * (exercise library, sports nutrition, foods & calories, basics), search, articles for the user's goal,
 * saved articles, tools.
 */
export default function HandbookScreen() {
  const { t } = useTranslation(['handbook', 'common']);
  const lang = useLang();
  const { user } = useAuth();
  const goal = useCurrentGoal();
  const { saved, isSaved } = useSavedArticles();
  const [query, setQuery] = useState('');
  const results = query.trim() ? searchArticles(query, lang) : null;
  const picks = picksForGoal(goal.data?.goal_type);
  const savedArticles = saved.map((s) => articleBySlug(s)).filter((a) => a !== undefined);
  useDocumentTitle(`${t('title')} · ${t('common:appName')}`);

  return (
    <>
      <BackHeader />
      <Screen title={t('title')}>
        <Text variant="subheadline" color="secondary">
          {t('lead')}
        </Text>

        <TextField
          value={query}
          onChangeText={setQuery}
          placeholder={t('searchPlaceholder')}
          accessibilityLabel={t('searchA11y')}
          returnKeyType="search"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />

        {results ? (
          <GroupedList
            header={t('results', { count: results.length })}
            footer={results.length === 0 ? t('noResults') : undefined}>
            {results.map((a) => (
              <ArticleRow key={a.slug} article={a} saved={isSaved(a.slug)} />
            ))}
          </GroupedList>
        ) : (
          <>
            <View style={styles.topics}>
              {TOPICS.map((topic) => (
                <TopicCard
                  key={topic.id}
                  topic={topic}
                  meta={pick(topic.meta, lang).replace('{{count}}', String(articlesOf(topic.id).length))}
                  onPress={() => router.push(topic.href ?? (`/handbook/${topic.id}` as Href))}
                />
              ))}
            </View>

            <GroupedList header={user ? t('forYou') : t('startHere')} footer={user ? t('forYouFooter') : undefined}>
              {picks.map((a) => (
                <ArticleRow key={a.slug} article={a} saved={isSaved(a.slug)} />
              ))}
            </GroupedList>

            {savedArticles.length > 0 ? (
              <GroupedList header={t('saved')}>
                {savedArticles.map((a) => (
                  <ArticleRow key={a.slug} article={a} saved />
                ))}
              </GroupedList>
            ) : null}

            <GroupedList>
              <ListRow
                icon="calendar"
                title={t('mealPlan')}
                subtitle={t('mealPlanSub')}
                chevron
                onPress={() => router.push('/meal-plan' as Href)}
              />
              <ListRow
                icon="fork.knife"
                title={t('recipes')}
                subtitle={t('recipesSub')}
                chevron
                onPress={() => router.push('/recipes' as Href)}
              />
              <ListRow
                icon="plus.forwardslash.minus"
                title={t('tools')}
                subtitle={t('toolsSub')}
                chevron
                onPress={() => router.push('/tools')}
              />
            </GroupedList>

            <Text variant="footnote" color="secondary">
              {t('disclaimer', { count: ARTICLES.length })}
            </Text>
          </>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  topics: { gap: spacing.md },
});
