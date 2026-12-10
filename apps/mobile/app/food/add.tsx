import { nutrition, time } from '@aurafit/core';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { localNowMin, localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { MEAL_SLOTS, asMealSlot, slotForTime, type MealSlot } from '@/features/nutrition/analysis';
import { useIsOnline } from '@/features/pwa/useIsOnline';
import {
  useLogSavedFood,
  useRecentMeals,
  useRepeatMeal,
  useSavedFoods,
  type MealWithItems,
  type SavedFood,
} from '@/features/nutrition/api';
import { suggestionName, useSuggestion } from '@/features/nutrition/components/WhatToEat';
import { ListSkeleton, Reveal, useWasLoading } from '@/features/nutrition/components/loading';
import { pickMealPhoto, useMealDraft } from '@/features/nutrition/draft';
import { useDayNutrition } from '@/features/nutrition/useDayNutrition';
import { useAuth } from '@/lib/auth';
import {
  GlassButton,
  GroupedList,
  ListRow,
  SegmentedControl,
  SheetContent,
  SkeletonGroup,
  SymbolIcon,
  Text,
  TextField,
  dialog,
  haptics,
  spacing,
  useTheme,
  MIN_TOUCH,
  type SFSymbol,
} from '@/ui';

/** Thêm món (sheet – NUT-02/04/05/06/07/10). */
export default function AddFoodSheet() {
  const { t } = useTranslation(['nutrition', 'common', 'today', 'pwa']);
  // Photos and AI analysis need a connection; My foods / recent / barcode entry still work offline.
  const online = useIsOnline();
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const { user } = useAuth();
  const [slot, setSlot] = useState<MealSlot>(() => slotForTime(localNowMin()));
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  /** Row whose log / repeat is being saved – it shows a spinner. */
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const today = localToday();
  const saved = useSavedFoods();
  const recent = useRecentMeals();
  const day = useDayNutrition(today);
  const logSaved = useLogSavedFood();
  const repeat = useRepeatMeal();
  const setPendingPhoto = useMealDraft((s) => s.setPendingPhoto);
  const { best } = useSuggestion({ remaining: day.remaining, foods: saved.data, slot });
  // Suggestion, repeat row, My foods and Recent are built from these: one skeleton, one fade.
  const loading = saved.isLoading || recent.isLoading || day.isLoading;
  const fade = useWasLoading(loading);

  const q = query.trim().toLowerCase();
  const foods = useMemo(
    () => (saved.data ?? []).filter((food) => !q || food.name.toLowerCase().includes(q)),
    [saved.data, q],
  );
  const recentMeals = useMemo(
    () =>
      (recent.data ?? []).filter(
        (m) => m.meal_items.length > 0 && (!q || m.meal_items.some((i) => i.name.toLowerCase().includes(q))),
      ),
    [recent.data, q],
  );
  const lastSameSlot = (recent.data ?? []).find((m) => m.meal_slot === slot && m.local_date !== today);

  const done = (mealSlot: MealSlot) => {
    haptics.success();
    setMessage(t('nutrition:add.logged', { meal: t(`nutrition:mealsLower.${mealSlot}`) }));
    router.back();
  };
  const fail = () => {
    haptics.error();
    setMessage(t('common:errors.generic'));
  };

  const logFood = (key: string, food: SavedFood, portion: number) => {
    setPendingKey(key);
    logSaved.mutate(
      { food, portion, slot },
      { onSuccess: () => done(slot), onError: fail, onSettled: () => setPendingKey(null) },
    );
  };

  // iOS: action sheet · Android: alert with the first 2 portions · web: drawn sheet (dialog.web.tsx).
  const choosePortion = async (key: string, food: SavedFood) => {
    const portion = await dialog.choose({
      title: t('nutrition:add.portionTitle', { name: food.name }),
      options: nutrition.PORTION_MULTIPLIERS.map((p) => ({ label: `×${f.num(p, 1)}`, value: p })),
      cancelLabel: t('common:actions.cancel'),
    });
    if (portion != null) logFood(key, food, portion);
  };

  const repeatMeal = (key: string, meal: MealWithItems) => {
    setPendingKey(key);
    repeat.mutate(
      { meal, slot },
      { onSuccess: () => done(slot), onError: fail, onSettled: () => setPendingKey(null) },
    );
  };

  const takePhoto = async (from: 'camera' | 'library') => {
    const res = await pickMealPhoto(from);
    if (!res) return;
    if ('error' in res) {
      setMessage(t('nutrition:add.cameraPermission'));
      return;
    }
    setPendingPhoto({ uri: res.uri, slot });
    router.replace('/food/confirm');
  };

  const mealKcal = (m: MealWithItems) => m.meal_items.reduce((s, i) => s + i.kcal, 0);
  const whenLabel = (m: MealWithItems) =>
    m.local_date === time.addDays(today, -1) ? t('nutrition:add.yesterday') : t('nutrition:add.earlier');

  const busy = logSaved.isPending || repeat.isPending;
  const addIcon = (key: string) =>
    pendingKey === key ? (
      <ActivityIndicator color={colors.tint} />
    ) : (
      <SymbolIcon name="plus.circle.fill" size={26} color="tint" />
    );

  return (
    <SheetContent
      title={t('nutrition:add.title')}
      headerRight={
        <GlassButton symbol="xmark" size={36} accessibilityLabel={t('common:actions.close')} onPress={() => router.back()} />
      }>
      <SegmentedControl
        accessibilityLabel={t('nutrition:add.slot')}
        value={slot}
        onChange={(v) => setSlot(asMealSlot(v))}
        options={MEAL_SLOTS.map((s) => ({ value: s, label: t(`nutrition:slotsShort.${s}`), accessibilityLabel: t(`nutrition:meals.${s}`) }))}
      />

      <View style={styles.actions}>
        <ActionTile symbol="camera.fill" label={t('nutrition:add.photo')} prominent disabled={!online} onPress={() => void takePhoto('camera')} />
        <ActionTile symbol="photo.on.rectangle" label={t('nutrition:add.library')} disabled={!online} onPress={() => void takePhoto('library')} />
        <ActionTile symbol="text.bubble.fill" label={t('nutrition:add.describe')} disabled={!online} onPress={() => router.replace({ pathname: '/food/text', params: { slot } })} />
        <ActionTile symbol="barcode.viewfinder" label={t('nutrition:add.barcode')} onPress={() => router.replace({ pathname: '/food/barcode', params: { slot } })} />
      </View>

      {!online ? (
        <Text variant="footnote" color="secondary">
          {t('pwa:offline.needsNetwork')}
        </Text>
      ) : null}

      {!user ? (
        <Text variant="footnote" color="secondary">
          {t('nutrition:add.previewOnly')}
        </Text>
      ) : null}
      {message ? (
        <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}

      <TextField
        value={query}
        onChangeText={setQuery}
        placeholder={t('nutrition:add.search')}
        accessibilityLabel={t('nutrition:add.search')}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />

      {loading ? (
        <SkeletonGroup style={styles.stack}>
          <ListSkeleton header={t('nutrition:add.myFoods')} rows={4} subtitle />
          <ListSkeleton header={t('nutrition:add.recent')} rows={3} subtitle value />
        </SkeletonGroup>
      ) : (
        <Reveal fade={fade} style={styles.stack}>
          {best && !q ? (
            <GroupedList header={t('today:whatToEat')}>
              <ListRow
                icon="sparkles"
                iconColor={colors.icon.mint}
                title={suggestionName(best, saved.data ?? [], (p) => `×${f.num(p, 1)}`)}
                subtitle={t('today:suggest.summary', { kcal: f.num(best.totals.kcal), protein: f.num(best.totals.protein_g) })}
                disabled={busy}
                onPress={() => {
                  const first = best.parts[0];
                  const food = (saved.data ?? []).find((x) => x.id === first?.foodId);
                  if (food && first && best.parts.length === 1) logFood('suggestion', food, first.portion);
                  else if (food) void choosePortion('suggestion', food);
                }}
                trailing={addIcon('suggestion')}
              />
            </GroupedList>
          ) : null}

          {lastSameSlot && !q ? (
            <GroupedList>
              <ListRow
                icon="arrow.clockwise"
                iconColor={colors.icon.gray}
                title={t('nutrition:add.repeat', {
                  meal: t(`nutrition:mealsLower.${asMealSlot(lastSameSlot.meal_slot)}`),
                  when: whenLabel(lastSameSlot),
                  kcal: f.num(mealKcal(lastSameSlot)),
                })}
                accessibilityHint={t('nutrition:add.repeatA11y')}
                disabled={busy}
                onPress={() => repeatMeal('repeat', lastSameSlot)}
                trailing={addIcon('repeat')}
              />
            </GroupedList>
          ) : null}

          <GroupedList header={t('nutrition:add.myFoods')} footer={foods.length === 0 ? (q ? t('nutrition:add.noResults') : t('nutrition:add.libraryEmpty')) : undefined}>
            {foods.slice(0, 12).map((food) => (
              <ListRow
                key={food.id}
                title={food.name}
                subtitle={
                  food.kind === 'combo'
                    ? t('nutrition:add.comboMeta', { kcal: f.num(food.kcal), count: food.saved_food_items.length })
                    : t('nutrition:add.foodMeta', { kcal: f.num(food.kcal), protein: f.num(food.protein_g) })
                }
                accessibilityLabel={t('nutrition:add.logA11y', { name: food.name })}
                disabled={busy}
                onPress={() => void choosePortion(`food:${food.id}`, food)}
                trailing={addIcon(`food:${food.id}`)}
              />
            ))}
            {user ? (
              <ListRow
                title={t('nutrition:add.seeAll')}
                accessibilityLabel={t('nutrition:add.seeAllA11y')}
                onPress={() => router.replace({ pathname: '/food/my-foods', params: { slot } })}
              />
            ) : null}
          </GroupedList>

          {recentMeals.length > 0 ? (
            <GroupedList header={t('nutrition:add.recent')}>
              {recentMeals.slice(0, 6).map((m) => (
                <ListRow
                  key={m.id}
                  title={m.meal_items.map((i) => i.name).join(', ')}
                  subtitle={`${t(`nutrition:meals.${asMealSlot(m.meal_slot)}`)} · ${f.dayMonth(m.local_date)}`}
                  value={t('nutrition:kcalValue', { kcal: f.num(mealKcal(m)) })}
                  accessibilityHint={t('nutrition:add.repeatA11y')}
                  disabled={busy}
                  onPress={() => repeatMeal(`meal:${m.id}`, m)}
                  trailing={pendingKey === `meal:${m.id}` ? <ActivityIndicator color={colors.tint} /> : undefined}
                />
              ))}
            </GroupedList>
          ) : null}
        </Reveal>
      )}
    </SheetContent>
  );
}

function ActionTile({
  symbol,
  label,
  onPress,
  prominent,
  disabled = false,
}: {
  symbol: SFSymbol;
  label: string;
  onPress: () => void;
  prominent?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      style={({ pressed }) => [styles.tile, { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}>
      <View style={[styles.tileIcon, { backgroundColor: prominent ? colors.tint : colors.surfaceNested }]}>
        <SymbolIcon name={symbol} size={22} color={prominent ? colors.onTint : colors.label} weight="semibold" />
      </View>
      <Text variant="caption" align="center" numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // SheetContent's gap between children.
  stack: { gap: spacing.lg },
  actions:{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  tile: { flex: 1, alignItems: 'center', gap: spacing.xs + 2, minHeight: MIN_TOUCH },
  tileIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
