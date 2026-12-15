import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { articlesOf, topicById, type Category } from '@/features/handbook/content';
import { ArticleRow, Gradient, pick, useLang } from '@/features/handbook/components';
import { useSavedArticles } from '@/features/handbook/saved';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { Chip, GroupedList, Screen, SymbolIcon, Text, spacing } from '@/ui';

/** A Cẩm nang topic (KNW-02, canvas K2): banner, filter by category, its articles. */
export default function HandbookTopicScreen() {
  const { t } = useTranslation(['handbook', 'common']);
  const lang = useLang();
  const { topic: id } = useLocalSearchParams<{ topic: string }>();
  const topic = topicById(id);
  const { isSaved } = useSavedArticles();
  const [category, setCategory] = useState<Category | null>(null);
  useDocumentTitle(`${topic ? pick(topic.title, lang) : t('handbook:title')} · ${t('common:appName')}`);

  if (!topic || topic.href) return <Redirect href={'/handbook' as Href} />;
  const all = articlesOf(topic.id);
  const categories = [...new Set(all.map((a) => a.category))];
  const list = category ? all.filter((a) => a.category === category) : all;

  return (
    <>
      <BackHeader />
      <Screen title={pick(topic.title, lang)}>
        <View style={styles.banner}>
          <Gradient colors={topic.gradient} />
          <View style={styles.bannerArt} aria-hidden>
            <SymbolIcon name={topic.icon} size={96} color="rgba(255,255,255,0.22)" />
          </View>
          <Text variant="subheadline" color="#FFFFFF" style={styles.bannerText}>
            {pick(topic.description, lang)}
          </Text>
        </View>

        {categories.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label={t('handbook:all')} selected={category === null} onPress={() => setCategory(null)} />
            {categories.map((c) => (
              <Chip
                key={c}
                label={t(`handbook:categories.${c}`)}
                selected={category === c}
                onPress={() => setCategory(c)}
              />
            ))}
          </ScrollView>
        ) : null}

        <GroupedList header={t('handbook:count', { count: list.length })} footer={t('handbook:sourcesNote')}>
          {list.map((a) => (
            <ArticleRow key={a.slug} article={a} saved={isSaved(a.slug)} />
          ))}
        </GroupedList>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    minHeight: 120,
    borderRadius: 22,
    overflow: 'hidden',
    padding: spacing.lg,
    justifyContent: 'flex-end',
  },
  bannerArt: {
    position: 'absolute',
    right: spacing.lg,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  bannerText: { maxWidth: '78%' },
  chips: { gap: spacing.sm, paddingVertical: 2 },
});
