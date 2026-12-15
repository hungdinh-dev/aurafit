import { nutrition } from '@aurafit/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { IconToggle } from '@/features/mealplan/components';
import { useSavedRecipes } from '@/features/mealplan/savedRecipes';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useLanguage } from '@/i18n';
import { Button, Card, Chip, GlassButton, Screen, SymbolIcon, Text, TextField, spacing, useTheme } from '@/ui';

type Filter = 'fast' | 'protein' | 'vegetarian' | 'batch' | 'soup';
const FILTERS: readonly Filter[] = ['fast', 'protein', 'vegetarian', 'batch', 'soup'];

type Row = {
  recipe: nutrition.Recipe;
  per: nutrition.Nutrients;
  tags: nutrition.FoodTag[];
  minutes: number;
  search: string;
};

const ROWS: Row[] = nutrition.RECIPES.map((recipe) => ({
  recipe,
  per: nutrition.recipeNutrition(recipe),
  tags: nutrition.recipeTags(recipe),
  minutes: nutrition.recipeTotalMin(recipe),
  search: nutrition.foldText(
    [recipe.name, recipe.nameEn, ...recipe.ingredients.flatMap((i) => {
      const ing = nutrition.recipeIngredientById(i.id);
      return ing ? [ing.name, ing.nameEn] : [];
    })].join(' '),
  ),
}));

/** ≥ 30 % of the energy from protein ("Nhiều đạm"). */
const isHighProtein = (r: Row) => r.per.kcal > 0 && (r.per.protein_g * 4) / r.per.kcal >= 0.3;

function matches(r: Row, f: Filter): boolean {
  switch (f) {
    case 'fast':
      return r.minutes < 20;
    case 'protein':
      return isHighProtein(r);
    case 'vegetarian':
      return !r.tags.includes('meat') && !r.tags.includes('fish');
    case 'batch':
      return r.recipe.keepsDays >= 2;
    case 'soup':
      return r.recipe.role === 'soup';
  }
}

/** Công thức – Recipes design (screen 50 · PLN-04). Static starter recipes, nutrition computed from ingredients. */
export default function RecipesScreen() {
  const { t } = useTranslation(['mealplan', 'common']);
  const [lang] = useLanguage();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filter[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const saved = useSavedRecipes((s) => s.ids);
  const toggleSaved = useSavedRecipes((s) => s.toggle);
  useDocumentTitle(`${t('recipes.title')} · ${t('common:appName')}`);

  const q = nutrition.foldText(query);
  const list = useMemo(
    () =>
      ROWS.filter((r) => filters.every((f) => matches(r, f)))
        .filter((r) => !savedOnly || saved.includes(r.recipe.id))
        .filter((r) => !q || r.search.includes(q))
        // Most protein per kcal first (fits a fat-loss / muscle target best).
        .sort((a, b) => b.per.protein_g / Math.max(1, b.per.kcal) - a.per.protein_g / Math.max(1, a.per.kcal)),
    [filters, savedOnly, saved, q],
  );
  const filtered = filters.length > 0 || !!q || savedOnly;

  return (
    <>
      <BackHeader />
      <Screen
        title={t('recipes.title')}
        headerRight={
          <GlassButton
            symbol={savedOnly ? 'star.fill' : 'star'}
            accessibilityLabel={t('recipes.savedOnly')}
            color={savedOnly ? colors.tintText : undefined}
            onPress={() => setSavedOnly((v) => !v)}
          />
        }>
        <Text variant="subheadline" color="secondary">
          {t('recipes.lead')}
        </Text>
        <TextField
          accessibilityLabel={t('recipes.search')}
          placeholder={t('recipes.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
        <View style={styles.chips} accessibilityLabel={t('recipes.filtersA11y')}>
          {FILTERS.map((f) => (
            <Chip
              key={f}
              label={t(`recipes.filters.${f}`)}
              selected={filters.includes(f)}
              symbol={filters.includes(f) ? 'checkmark' : undefined}
              onPress={() => setFilters((fs) => (fs.includes(f) ? fs.filter((x) => x !== f) : [...fs, f]))}
            />
          ))}
        </View>
        <View style={styles.countRow}>
          <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite">
            {filtered ? t('recipes.countFiltered', { shown: list.length, count: ROWS.length }) : t('recipes.count', { count: ROWS.length })}
          </Text>
          <Text variant="footnote" color="secondary">
            {t('recipes.sort')}
          </Text>
        </View>

        {list.length === 0 ? (
          <Card style={styles.empty}>
            <SymbolIcon name="magnifyingglass" size={28} color={colors.tertiaryLabel} />
            <Text variant="headline" align="center">
              {t('recipes.emptyTitle')}
            </Text>
            <Text variant="subheadline" color="secondary" align="center">
              {t('recipes.emptyBody')}
            </Text>
            <Button
              title={t('recipes.clear')}
              variant="gray"
              onPress={() => {
                setQuery('');
                setFilters([]);
                setSavedOnly(false);
              }}
            />
          </Card>
        ) : (
          <Card padding={0}>
            {list.map((r, i) => {
              const name = lang === 'en' ? r.recipe.nameEn : r.recipe.name;
              const isSaved = saved.includes(r.recipe.id);
              const badge = !r.tags.includes('meat') && !r.tags.includes('fish')
                ? t('recipes.badgeVegetarian')
                : r.recipe.keepsDays >= 2
                  ? t('recipes.badgeBatch', { count: r.recipe.keepsDays })
                  : null;
              return (
                <View key={r.recipe.id} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }]}>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={t('recipes.rowA11y', { name, kcal: r.per.kcal, minutes: r.minutes, protein: Math.round(r.per.protein_g) })}
                    onPress={() => router.push({ pathname: '/recipes/[id]', params: { id: r.recipe.id } })}
                    style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.6 }]}>
                    <View style={[styles.thumb, { backgroundColor: colors.surfaceNested }]}>
                      <SymbolIcon name={r.recipe.role === 'soup' ? 'drop.fill' : r.recipe.role === 'veg' ? 'leaf.fill' : 'fork.knife'} size={22} color={colors.secondaryLabel} />
                    </View>
                    <View style={styles.flex}>
                      <Text variant="subheadline" weight="600">
                        {name}
                      </Text>
                      <Text variant="subheadline">
                        {t('recipes.kcalPerServing', { kcal: r.per.kcal })}
                      </Text>
                      <Text variant="caption" color="secondary">
                        {t('recipes.meta', { minutes: r.minutes, protein: Math.round(r.per.protein_g) })}
                      </Text>
                      {badge ? (
                        <Text variant="caption" color="tint">
                          {badge}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                  <IconToggle
                    symbol={isSaved ? 'star.fill' : 'star'}
                    selected={isSaved}
                    color={isSaved ? colors.tintText : undefined}
                    label={t(isSaved ? 'recipes.unsaveA11y' : 'recipes.saveA11y', { name })}
                    onPress={() => toggleSaved(r.recipe.id)}
                  />
                </View>
              );
            })}
          </Card>
        )}
        <Text variant="caption" color="secondary">
          {t('recipes.footnote')}
        </Text>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  countRow: { flexDirection: 'row', justifyContent: 'space-between' },
  empty: { alignItems: 'center', gap: spacing.md, padding: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.xs },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  thumb: { width: 56, height: 56, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
