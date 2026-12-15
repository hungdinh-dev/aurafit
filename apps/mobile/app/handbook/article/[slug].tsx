import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { articleBySlug, topicById } from '@/features/handbook/content';
import { PersonalBox, RoundButton, pick, useLang } from '@/features/handbook/components';
import { useSavedArticles } from '@/features/handbook/saved';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { Card, GroupedList, ListRow, Screen, Text, haptics, spacing, useTheme } from '@/ui';

const canShare = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && typeof navigator.share === 'function');

/** A Cẩm nang article (KNW-02 + "Với bạn" KNW-03, canvas K3): summary, personal numbers, body, sources. */
export default function HandbookArticleScreen() {
  const { t } = useTranslation(['handbook', 'common']);
  const lang = useLang();
  const { colors } = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const article = articleBySlug(slug);
  const { isSaved, toggle } = useSavedArticles();
  useDocumentTitle(`${article ? pick(article.title, lang) : t('handbook:title')} · ${t('common:appName')}`);

  if (!article) return <Redirect href={'/handbook' as Href} />;
  const title = pick(article.title, lang);
  const topic = topicById(article.topic);
  const saved = isSaved(article.slug);
  const [year, month] = article.updated.split('-');

  const share = async () => {
    const url = Platform.OS === 'web' && typeof location !== 'undefined' ? location.href : undefined;
    try {
      await Share.share(url ? { title, message: title, url } : { message: title });
    } catch {
      // Dismissed or not supported: nothing to do.
    }
  };

  return (
    <>
      <BackHeader />
      <Screen>
        <View style={styles.actions}>
          <RoundButton
            symbol={saved ? 'star.fill' : 'star'}
            label={saved ? t('handbook:unsave') : t('handbook:save')}
            active={saved}
            onPress={() => {
              haptics.selection();
              toggle(article.slug);
            }}
          />
          {canShare ? <RoundButton symbol="square.and.arrow.up" label={t('handbook:share')} onPress={share} /> : null}
        </View>

        <View style={styles.head}>
          <Text variant="footnote" weight="600" color={colors.data.protein}>
            {topic ? `${pick(topic.title, lang)} · ` : ''}
            {t(`handbook:categories.${article.category}`)}
          </Text>
          <Text variant="largeTitle" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="footnote" color="secondary">
            {t('handbook:articleMeta', {
              minutes: article.minutes,
              month,
              year,
              count: article.sources.length,
            })}
          </Text>
        </View>

        <Card style={styles.summary}>
          <Text variant="headline" accessibilityRole="header">
            {t('handbook:summary')}
          </Text>
          {article.summary.map((s, i) => (
            <View key={i} style={styles.bullet}>
              <Text variant="subheadline" color="secondary" aria-hidden>
                •
              </Text>
              <Text variant="subheadline" style={styles.flex}>
                {pick(s, lang)}
              </Text>
            </View>
          ))}
        </Card>

        {article.personal ? <PersonalBox kind={article.personal} /> : null}

        {article.sections.map((section, i) => (
          <View key={i} style={styles.section}>
            <Text variant="title" accessibilityRole="header">
              {pick(section.heading, lang)}
            </Text>
            {section.body.map((p, j) => (
              <Text key={j} variant="body" style={styles.paragraph}>
                {pick(p, lang)}
              </Text>
            ))}
            {i === 0 && article.foods ? (
              <GroupedList header={t('handbook:foodsHeader')} footer={t('handbook:foodsFooter')}>
                {article.foods.map((food) => (
                  <ListRow
                    key={food.name.vi}
                    title={pick(food.name, lang)}
                    subtitle={pick(food.grams, lang)}
                    value={t('handbook:proteinGrams', { grams: food.protein })}
                  />
                ))}
              </GroupedList>
            ) : null}
          </View>
        ))}

        <View style={styles.section}>
          <Text variant="headline" accessibilityRole="header">
            {t('handbook:sources')}
          </Text>
          {article.sources.map((s, i) => (
            <Text key={i} variant="footnote" color="secondary">
              {t('handbook:sourceItem', { n: i + 1, text: s })}
            </Text>
          ))}
        </View>

        {article.related.length ? (
          <GroupedList header={t('handbook:related')}>
            {article.related
              .map((r) => articleBySlug(r))
              .filter((a) => a !== undefined)
              .map((a) => (
                <ListRow
                  key={a.slug}
                  title={pick(a.title, lang)}
                  chevron
                  onPress={() => router.push(`/handbook/article/${a.slug}` as Href)}
                />
              ))}
          </GroupedList>
        ) : null}

        <Text variant="footnote" color="tertiary">
          {t('handbook:medical')}
        </Text>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  head: { gap: spacing.xs },
  summary: { gap: spacing.sm, padding: spacing.lg },
  bullet: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  paragraph: { lineHeight: 25 },
});
