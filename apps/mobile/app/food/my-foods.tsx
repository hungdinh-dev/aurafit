import { nutrition, time } from '@aurafit/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localNowMin, localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { asMealSlot } from '@/features/nutrition/analysis';
import {
  useAddToMeal,
  useDeleteMeal,
  useDeleteSavedFood,
  useRecentMealsSince,
  useRepeatMeal,
  useRestoreSavedFood,
  useSaveMealAsFood,
  useSavedFoods,
  useUndoAdd,
  type MealWithItems,
  type SavedFood,
} from '@/features/nutrition/api';
import { FoodRow, FoodRowSkeleton } from '@/features/nutrition/components/FoodRow';
import { FoodThumb } from '@/features/nutrition/components/FoodThumb';
import { UndoToast } from '@/features/nutrition/components/UndoToast';
import { useItemLabels } from '@/features/nutrition/components/itemLabels';
import { Reveal, SCREEN_GAP, useWasLoading } from '@/features/nutrition/components/loading';
import { builtinFoodIdOf, editStateFromRow, itemPatch } from '@/features/nutrition/itemEdit';
import { defaultLogSlot } from '@/features/nutrition/logDate';
import {
  findSavedByName,
  lastMealInSlot,
  partFromItem,
  partsFromSavedFood,
  rankSavedFoods,
  recentItems,
  type AddPart,
  type RecentItem,
} from '@/features/nutrition/mealOps';
import { foldText, formatAmount } from '@/features/nutrition/portion';
import { useUndoToast } from '@/features/nutrition/undo';
import { useLogDate, useLogDayLabel } from '@/features/nutrition/useLogDate';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import {
  Button,
  Card,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  SkeletonGroup,
  SymbolIcon,
  Text,
  TextField,
  dialog,
  haptics,
  spacing,
  useTheme,
} from '@/ui';

type Tab = 'mine' | 'recent' | 'combo';
const TABS: readonly Tab[] = ['mine', 'recent', 'combo'];
const isCombo = (f: SavedFood) => f.kind === 'combo' && f.saved_food_items.length > 0;

type MoreAction = { kind: 'add'; portion: number } | { kind: 'edit' } | { kind: 'remove' } | { kind: 'save' };

/**
 * Món của tôi & gần đây (screen 63 – NUT-05/06): saved foods ranked for the meal, recent items and
 * combos; "+" logs one portion to the open meal (or a new one), "…" for other portions, edit and
 * remove. Every add / remove can be undone from the toast.
 */
export default function MyFoodsScreen() {
  const { t } = useTranslation(['nutrition', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const labels = useItemLabels();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ slot?: string; mealId?: string; date?: string }>();
  // Past day from "Ghi bù" (null = today): the meal the first add creates goes on that day.
  const logDate = useLogDate(params.date);
  const dayLabel = useLogDayLabel(logDate);
  const slot = defaultLogSlot(params.slot, logDate, localNowMin());
  const mealName = t(`nutrition:mealsLower.${slot}`);
  const today = localToday();
  const logDay = logDate ?? today;
  const tz = deviceTimeZone();

  const [tab, setTab] = useState<Tab>('mine');
  const [query, setQuery] = useState('');
  // The first add creates the meal when none is open; later adds go into the same meal.
  const [mealId, setMealId] = useState<string | null>(params.mealId ?? null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const saved = useSavedFoods();
  const recent = useRecentMealsSince();
  const add = useAddToMeal();
  const undoAdd = useUndoAdd();
  const repeat = useRepeatMeal();
  const removeMeal = useDeleteMeal();
  const removeFood = useDeleteSavedFood();
  const restoreFood = useRestoreSavedFood();
  const saveFood = useSaveMealAsFood();
  const show = useUndoToast((s) => s.show);

  const q = foldText(query.trim());
  const matches = (name: string) => !q || foldText(name).includes(q);
  const foods = useMemo(() => rankSavedFoods(saved.data ?? [], slot), [saved.data, slot]);
  const items = foods.filter((food) => !isCombo(food) && matches(food.name));
  const combos = foods.filter((food) => isCombo(food) && matches(food.name));
  const recents = useMemo(() => recentItems(recent.data ?? []), [recent.data]).filter((r) => matches(r.item.name));
  // A past day repeats a meal from before it, never a later one.
  const lastMeal =
    !params.mealId && !q
      ? lastMealInSlot(
          (recent.data ?? []).filter((m) => !logDate || m.local_date < logDate),
          slot,
          logDay,
        )
      : null;
  const busy = add.isPending || repeat.isPending;

  // --- actions ----------------------------------------------------------------------------------
  const addParts = (key: string, name: string, parts: AddPart[], source: 'library' | 'recent', food?: SavedFood) => {
    setPendingKey(key);
    add.mutate(
      { mealId, slot, source, parts, food: food ?? null, date: logDate },
      {
        onSuccess: (res) => {
          setMealId(res.mealId);
          haptics.success();
          const kcal = parts.reduce((s, p) => s + p.kcal, 0);
          show({
            message: t('nutrition:myFoods.added', { name, meal: mealName, kcal: f.num(kcal) }),
            onUndo: async () => {
              await undoAdd.mutateAsync(res);
              if (res.createdMeal) setMealId(params.mealId ?? null);
            },
          });
        },
        onError: () => haptics.error(),
        onSettled: () => setPendingKey(null),
      },
    );
  };

  const servingText = (p: number) => `${formatAmount(p, 'serving', labels.decimal)} ${labels.unitLabel('serving', p)}`;

  const addFood = (food: SavedFood, portion = 1) => {
    const parts = partsFromSavedFood(food, portion).map((part) =>
      isCombo(food) ? part : { ...part, portion_text: servingText(portion) },
    );
    addParts(`food:${food.id}`, food.name, parts, 'library', food);
  };

  /** An earlier item, `portion` times (portion text rewritten, e.g. "1½ đĩa (≈ 570 g)"). */
  const recentPart = (item: RecentItem['item'], portion: number): AddPart => {
    if (portion === 1) return partFromItem(item);
    const state = editStateFromRow(item);
    const patch = itemPatch(
      { ...state, factor: state.factor * portion },
      { unitLabel: labels.unitLabel, decimal: labels.decimal },
    );
    return {
      ...partFromItem(item),
      ...nutrition.toNutrients(patch),
      portion_text: patch.portion_text,
      quantity: patch.quantity,
    };
  };
  const addRecent = (r: RecentItem, portion = 1) =>
    addParts(`recent:${r.item.id}`, r.item.name, [recentPart(r.item, portion)], 'recent');

  const removeSaved = async (food: SavedFood) => {
    const ok = await dialog.confirm({
      title: t('nutrition:edit.deleteSavedTitle', { name: food.name }),
      message: t('nutrition:edit.deleteBody'),
      confirmLabel: isCombo(food) ? t('nutrition:myFoods.removeCombo') : t('nutrition:myFoods.remove'),
      cancelLabel: t('nutrition:detail.deleteKeep'),
      destructive: true,
    });
    if (!ok) return;
    removeFood.mutate(food.id, {
      onSuccess: () => {
        haptics.warning();
        show({
          message: t('nutrition:myFoods.removed', { name: food.name }),
          onUndo: () => restoreFood.mutateAsync(food),
        });
      },
      onError: () => haptics.error(),
    });
  };

  const saveRecent = (r: RecentItem) => {
    const source = (recent.data ?? []).find((m) => m.id === r.meal.id);
    if (!source) return;
    const meal: MealWithItems = { ...source, meal_items: [r.item] };
    saveFood.mutate(
      { meal, name: r.item.name },
      {
        onSuccess: () => {
          haptics.success();
          show({ message: t('nutrition:myFoods.savedToMine', { name: r.item.name }) });
        },
        onError: () => haptics.error(),
      },
    );
  };

  const portionOptions = () =>
    [0.5, 1.5, 2].map((p) => ({
      label: t('nutrition:myFoods.addPortion', { p: formatAmount(p, 'serving', labels.decimal) }),
      value: { kind: 'add', portion: p } as MoreAction,
    }));

  const moreForFood = async (food: SavedFood) => {
    const choice = await dialog.choose<MoreAction>({
      title: food.name,
      options: [
        ...portionOptions(),
        { label: t('nutrition:myFoods.edit'), value: { kind: 'edit' } },
        {
          label: isCombo(food) ? t('nutrition:myFoods.removeCombo') : t('nutrition:myFoods.remove'),
          value: { kind: 'remove' },
          destructive: true,
        },
      ],
      cancelLabel: t('common:actions.cancel'),
    });
    if (!choice) return;
    if (choice.kind === 'add') addFood(food, choice.portion);
    else if (choice.kind === 'edit')
      router.push({ pathname: '/food/edit-item', params: { mode: 'saved', foodId: food.id } });
    else if (choice.kind === 'remove') void removeSaved(food);
  };

  const moreForRecent = async (r: RecentItem, isSaved: boolean) => {
    const choice = await dialog.choose<MoreAction>({
      title: r.item.name,
      options: [
        ...portionOptions(),
        ...(isSaved ? [] : [{ label: t('nutrition:myFoods.saveToMine'), value: { kind: 'save' } as MoreAction }]),
      ],
      cancelLabel: t('common:actions.cancel'),
    });
    if (!choice) return;
    if (choice.kind === 'add') addRecent(r, choice.portion);
    else if (choice.kind === 'save') saveRecent(r);
  };

  const repeatLast = (meal: MealWithItems) =>
    repeat.mutate(
      { meal, slot, date: logDate },
      {
        onSuccess: (newId) => {
          haptics.success();
          show({ message: t('nutrition:detail.toastRepeated'), onUndo: () => removeMeal.mutateAsync(newId) });
        },
        onError: () => haptics.error(),
      },
    );

  // --- labels -----------------------------------------------------------------------------------
  const whenOf = (localDate: string) =>
    localDate === today
      ? t('nutrition:myFoods.today')
      : localDate === time.addDays(today, -1)
        ? t('nutrition:myFoods.yesterday')
        : f.dayMonth(localDate);
  const foodSubtitle = (food: SavedFood) =>
    [
      food.use_count > 0 ? t('nutrition:myFoods.uses', { count: food.use_count }) : null,
      food.usual_slot
        ? t('nutrition:myFoods.usualSlot', { meal: t(`nutrition:mealsLower.${asMealSlot(food.usual_slot)}`) })
        : null,
    ]
      .filter(Boolean)
      .join(' · ');
  const foodMeta = (food: SavedFood) =>
    isCombo(food)
      ? t('nutrition:myFoods.kcalOnly', { kcal: f.num(food.kcal) })
      : t('nutrition:myFoods.meta', { portion: servingText(1), kcal: f.num(food.kcal) });

  // First load of what the tab is built from (Recent also marks saved items; Mine / Recent show
  // the "repeat last meal" row from recent meals), so the list, tags and that row arrive together.
  const loading = saved.isLoading || (tab !== 'combo' && recent.isLoading);
  const fade = useWasLoading(loading);
  const failed = tab === 'recent' ? recent.isError : saved.isError;
  const count = tab === 'mine' ? items.length : tab === 'combo' ? combos.length : recents.length;
  const listHeader =
    tab === 'mine'
      ? t('nutrition:myFoods.header.mine', { meal: mealName })
      : tab === 'combo'
        ? t('nutrition:myFoods.header.combo')
        : t('nutrition:myFoods.header.recent');
  /** Row-level pending state for the "…" actions (remove, save to My foods). */
  const removing = (food: SavedFood) => removeFood.isPending && removeFood.variables === food.id;
  const savingRecent = (r: RecentItem) =>
    saveFood.isPending && saveFood.variables?.meal.meal_items[0]?.id === r.item.id;

  return (
    <View style={styles.fill}>
      <BackHeader />
      <Screen
        title={t('nutrition:myFoods.title')}
        eyebrow={
          params.mealId
            ? t('nutrition:myFoods.addingToMeal', { meal: mealName })
            : t('nutrition:myFoods.addingTo', { meal: mealName })
        }
        bottomInset={spacing.xxxl + spacing.xl}
        scrollProps={{ keyboardShouldPersistTaps: 'handled' }}>
        {dayLabel && !params.mealId ? (
          <Text variant="footnote" color="secondary">
            {dayLabel}
          </Text>
        ) : null}
        {!user ? (
          <Text variant="body" color="secondary">
            {t('nutrition:myFoods.signIn')}
          </Text>
        ) : (
          <>
            <SegmentedControl
              accessibilityLabel={t('nutrition:myFoods.tabsA11y')}
              value={tab}
              onChange={(v) => setTab(TABS.find((x) => x === v) ?? 'mine')}
              options={TABS.map((x) => ({ value: x, label: t(`nutrition:myFoods.tabs.${x}`) }))}
            />
            <TextField
              value={query}
              onChangeText={setQuery}
              placeholder={t(`nutrition:myFoods.search.${tab}`)}
              accessibilityLabel={t(`nutrition:myFoods.search.${tab}`)}
              returnKeyType="search"
              clearButtonMode="while-editing"
              autoCorrect={false}
            />

            {loading ? (
              <SkeletonGroup>
                <GroupedList header={listHeader} footer={t(`nutrition:myFoods.hint.${tab}`)}>
                  {[0, 1, 2, 3, 4].map((i) => (
                    <FoodRowSkeleton key={i} index={i} />
                  ))}
                </GroupedList>
              </SkeletonGroup>
            ) : (
              <Reveal fade={fade} style={styles.stack}>
                {lastMeal && tab !== 'combo' ? (
                  <GroupedList>
                    <ListRow
                      icon="arrow.clockwise"
                      iconColor={colors.icon.teal}
                      title={t('nutrition:myFoods.repeatTitle', {
                        meal: mealName,
                        when:
                          lastMeal.local_date === time.addDays(today, -1)
                            ? t('nutrition:add.yesterday')
                            : t('nutrition:add.earlier'),
                      })}
                      subtitle={`${lastMeal.meal_items.map((i) => i.name).join(', ')} · ${t('nutrition:kcalValue', {
                        kcal: f.num(lastMeal.meal_items.reduce((s, i) => s + i.kcal, 0)),
                      })}`}
                      accessibilityHint={t('nutrition:add.repeatA11y')}
                      disabled={busy}
                      onPress={() => repeatLast(lastMeal)}
                      trailing={
                        repeat.isPending ? (
                          <ActivityIndicator color={colors.tint} />
                        ) : (
                          <SymbolIcon name="plus.circle.fill" size={26} color="tint" />
                        )
                      }
                    />
                  </GroupedList>
                ) : null}

                {failed ? (
                  <Card style={styles.center}>
                    <Text variant="subheadline" align="center">
                      {t('nutrition:myFoods.loadError')}
                    </Text>
                    <Button
                      title={t('common:actions.retry')}
                      variant="gray"
                      size="medium"
                      onPress={() => void (tab === 'recent' ? recent.refetch() : saved.refetch())}
                    />
                  </Card>
                ) : count === 0 ? (
                  <EmptyState tab={tab} searching={!!q} />
                ) : tab === 'recent' ? (
                  <GroupedList header={listHeader} footer={t('nutrition:myFoods.hint.recent')}>
                    {recents.map((r) => {
                      const isSaved = !!r.item.saved_food_id || !!findSavedByName(saved.data ?? [], r.item.name);
                      const minutes = time.localMinutesOfDay(r.meal.eaten_at, tz);
                      const subtitle = [
                        t('nutrition:myFoods.recentMeta', {
                          when: whenOf(r.meal.local_date),
                          time: time.formatTimeOfDay(minutes),
                          source: t(`nutrition:meals.${asMealSlot(r.meal.meal_slot)}`),
                        }),
                        r.times > 1 ? t('nutrition:myFoods.times', { count: r.times }) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <FoodRow
                          key={r.item.id}
                          title={r.item.name}
                          thumb={<FoodThumb name={r.item.name} builtinId={builtinFoodIdOf(r.item.clarifications)} />}
                          subtitle={subtitle}
                          meta={
                            r.item.portion_text
                              ? t('nutrition:myFoods.meta', { portion: r.item.portion_text, kcal: f.num(r.item.kcal) })
                              : t('nutrition:myFoods.kcalOnly', { kcal: f.num(r.item.kcal) })
                          }
                          tag={isSaved ? undefined : t('nutrition:myFoods.notSaved')}
                          addLabel={t('nutrition:myFoods.addA11y', { name: r.item.name, meal: mealName })}
                          onAdd={() => addRecent(r)}
                          moreLabel={t('nutrition:myFoods.moreA11y', { name: r.item.name })}
                          onMore={() => void moreForRecent(r, isSaved)}
                          busy={pendingKey === `recent:${r.item.id}` || savingRecent(r)}
                          disabled={busy && pendingKey !== `recent:${r.item.id}`}
                        />
                      );
                    })}
                  </GroupedList>
                ) : (
                  <GroupedList header={listHeader} footer={t(`nutrition:myFoods.hint.${tab}`)}>
                    {(tab === 'mine' ? items : combos).map((food) => (
                      <FoodRow
                        key={food.id}
                        title={food.name}
                        thumb={<FoodThumb name={food.name} />}
                        subtitle={
                          isCombo(food)
                            ? [food.saved_food_items.map((p) => p.name).join(', '), foodSubtitle(food)]
                                .filter(Boolean)
                                .join(' · ')
                            : foodSubtitle(food) || undefined
                        }
                        meta={foodMeta(food)}
                        addLabel={t('nutrition:myFoods.addA11y', { name: food.name, meal: mealName })}
                        onAdd={() => addFood(food)}
                        moreLabel={t('nutrition:myFoods.moreA11y', { name: food.name })}
                        onMore={() => void moreForFood(food)}
                        busy={pendingKey === `food:${food.id}` || removing(food)}
                        disabled={busy && pendingKey !== `food:${food.id}`}
                      />
                    ))}
                  </GroupedList>
                )}
              </Reveal>
            )}
          </>
        )}
      </Screen>
      <UndoToast />
    </View>
  );
}

function EmptyState({ tab, searching }: { tab: Tab; searching: boolean }) {
  const { t } = useTranslation('nutrition');
  if (searching) {
    return (
      <Text variant="subheadline" color="secondary" align="center" style={styles.empty}>
        {t('myFoods.noResult')}
      </Text>
    );
  }
  const key = tab === 'mine' ? 'Mine' : tab === 'recent' ? 'Recent' : 'Combo';
  const icon = tab === 'recent' ? 'arrow.clockwise' : tab === 'combo' ? 'fork.knife' : 'star';
  return (
    <Card style={styles.emptyCard}>
      <SymbolIcon name={icon} size={28} color="secondary" />
      <Text variant="headline" align="center">
        {t(`myFoods.empty${key}Title`)}
      </Text>
      <Text variant="subheadline" color="secondary" align="center">
        {t(`myFoods.empty${key}`)}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  stack: { gap: SCREEN_GAP },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  empty: { paddingVertical: spacing.xl },
  emptyCard: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
});
