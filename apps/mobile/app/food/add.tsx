import { nutrition, time } from '@aurafit/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform, Pressable, Text as RNText, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { localNowMin, localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { MEAL_SLOTS, asMealSlot } from '@/features/nutrition/analysis';
import {
  useDeleteMeal,
  useRecentMealsSince,
  useRepeatMeal,
  useSaveMeal,
  useSavedFoods,
  type MealWithItems,
} from '@/features/nutrition/api';
import { AddFoodRow } from '@/features/nutrition/components/AddFoodRow';
import { CreateFoodForm } from '@/features/nutrition/components/CreateFoodForm';
import { FoodThumb } from '@/features/nutrition/components/FoodThumb';
import { usePortionLabels } from '@/features/nutrition/components/itemLabels';
import { PortionEditor } from '@/features/nutrition/components/PortionEditor';
import { QuickAddForm } from '@/features/nutrition/components/QuickAddForm';
import { TrayBar } from '@/features/nutrition/components/TrayBar';
import { TrayReview } from '@/features/nutrition/components/TrayReview';
import { suggestionName, useSuggestion } from '@/features/nutrition/components/WhatToEat';
import { pickMealPhoto, useMealDraft } from '@/features/nutrition/draft';
import {
  categoryFoods,
  frequentFoods,
  mineFoods,
  recentFoods,
  savedTrayFood,
  searchAllFoods,
} from '@/features/nutrition/foodSources';
import { defaultLogSlot, withLogDate } from '@/features/nutrition/logDate';
import { lastMealInSlot, recentItems } from '@/features/nutrition/mealOps';
import {
  countInTray,
  defaultItem,
  itemWithServings,
  servingRefText,
  trayToMealItems,
  trayTotals,
  useFoodTray,
  usedSavedFoods,
  type TrayFood,
  type TrayItem,
} from '@/features/nutrition/tray';
import { CATEGORY_EMOJI } from '@/features/nutrition/foodVisual';
import { useUndoToast } from '@/features/nutrition/undo';
import { useDayNutrition } from '@/features/nutrition/useDayNutrition';
import { useLogDate, useLogDayLabel } from '@/features/nutrition/useLogDate';
import { useIsOnline } from '@/features/pwa/useIsOnline';
import { useAuth } from '@/lib/auth';
import {
  Chip,
  GlassButton,
  GroupedList,
  ListRow,
  SegmentedControl,
  SkeletonRows,
  SymbolIcon,
  Text,
  TextField,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
  MIN_TOUCH,
  type SFSymbol,
} from '@/ui';
import { sfx } from '@/lib/sfx';

/** What the sheet shows; `browse` is the root, the others are pushed on top of it. */
type SheetView =
  | { kind: 'category'; category: nutrition.FoodCategory }
  | { kind: 'portion'; item: TrayItem; editing: boolean }
  | { kind: 'quick'; name: string }
  | { kind: 'create'; name: string }
  | { kind: 'tray' };

type HistoryTab = 'recent' | 'frequent' | 'mine';

const LIST_LIMIT = 12;

/**
 * Thêm món (sheet – NUT-02/04/05/06/07/10). Manual logging without AI, like MyFitnessPal /
 * MacroFactor / Lose It!: one search over recent foods, My foods and the built-in database; "+"
 * adds a serving to the tray at once, a row tap opens the portion editor; quick add (kcal / macros),
 * create a food, barcode; the tray is saved as ONE meal. AI capture stays available, secondary.
 */
export default function AddFoodSheet() {
  const { t } = useTranslation(['nutrition', 'common', 'today', 'pwa']);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const f = useFormat();
  const labels = usePortionLabels();
  const { user } = useAuth();
  // Photos, AI and My foods writes need a connection (web); the database, tray and barcode do not.
  const online = useIsOnline();
  const today = localToday();
  // "Ghi bù bữa ăn" (Today, PRG-05 FR-6) opens the sheet for a past day: `logDate` (null = today) is
  // saved with every meal and carried to the other add screens; `logDay` is the day the sheet is for.
  const params = useLocalSearchParams<{ date?: string }>();
  const logDate = useLogDate(params.date);
  const logDay = logDate ?? today;
  const dayLabel = useLogDayLabel(logDate);

  const tray = useFoodTray();
  // Today: the slot of the clock when the sheet opened; a past day: the first slot.
  const [nowMin] = useState(localNowMin);
  const fallbackSlot = defaultLogSlot(null, logDate, nowMin);
  const slot = tray.slot ?? fallbackSlot;
  const [stack, setStack] = useState<SheetView[]>([]);
  // The review closes by itself once its last food is removed.
  const liveStack = tray.items.length > 0 ? stack : stack.filter((v) => v.kind !== 'tray');
  const view = liveStack[liveStack.length - 1] ?? null;
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<HistoryTab>('recent');
  const [message, setMessage] = useState<string | null>(null);
  const [saveCombo, setSaveCombo] = useState(false);
  const [comboName, setComboName] = useState('');

  const saved = useSavedFoods();
  const recent = useRecentMealsSince();
  const day = useDayNutrition(logDay);
  const save = useSaveMeal();
  const deleteMeal = useDeleteMeal();
  const repeat = useRepeatMeal();
  const showToast = useUndoToast((s) => s.show);
  const setPendingPhoto = useMealDraft((s) => s.setPendingPhoto);
  const { best } = useSuggestion({ remaining: day.remaining, foods: saved.data, slot });

  const foods = saved.data;
  const meals = recent.data;
  const savedList = useMemo(() => foods ?? [], [foods]);
  const mealList = useMemo(() => meals ?? [], [meals]);

  // A tray filled for another day is dropped; an empty one does not outlive the sheet.
  useEffect(() => {
    const state = useFoodTray.getState();
    if (state.day && state.day !== logDay) state.clear();
  }, [logDay]);
  useEffect(
    () => () => {
      const state = useFoodTray.getState();
      if (state.items.length === 0) state.clear();
    },
    [],
  );
  const results = useMemo(
    () => (query.trim() ? searchAllFoods(query, { saved: savedList, recents: recentItems(mealList, 80), labels }) : null),
    [query, savedList, mealList, labels],
  );
  const history = useMemo(
    () => ({
      recent: recentFoods(mealList, savedList, LIST_LIMIT),
      frequent: frequentFoods(mealList, savedList, slot, labels, LIST_LIMIT),
      mine: mineFoods(savedList, slot, labels, 15),
    }),
    [mealList, savedList, slot, labels],
  );
  // A past day repeats a meal from before it ("như bữa tối hôm trước"), never a later one.
  const lastSameSlot = useMemo(
    () => lastMealInSlot(logDate ? mealList.filter((m) => m.local_date < logDate) : mealList, slot, logDay),
    [mealList, slot, logDate, logDay],
  );

  const totals = trayTotals(tray.items);
  const meal = t(`nutrition:mealsLower.${slot}`);
  const left = day.remaining ? day.remaining.kcal - totals.kcal : null;
  const leftNote =
    left == null
      ? null
      : left >= 0
        ? t('nutrition:tray.left', { kcal: f.num(left) })
        : t('nutrition:tray.over', { kcal: f.num(-left) });
  const leftColor = left != null && left < 0 ? colors.warning : undefined;

  const push = (next: SheetView) => {
    setMessage(null);
    setStack([...liveStack, next]);
  };
  const pop = () => setStack(liveStack.slice(0, -1));
  const announce = (text: string) => AccessibilityInfo.announceForAccessibility(text);

  // ---------------------------------------------------------------- tray actions

  const addOne = (food: TrayFood) => {
    tray.addServing(food, logDay);
    announce(t('nutrition:tray.added', { name: food.name }));
  };
  const openPortion = (food: TrayFood) => {
    const existing = tray.items.find((i) => i.food.key === food.key);
    push({ kind: 'portion', item: existing ?? defaultItem(food), editing: !!existing });
  };
  const putItem = (item: TrayItem) => {
    tray.put(item, logDay);
    announce(t('nutrition:tray.added', { name: item.food.name }));
    pop();
  };
  const removeItem = (item: TrayItem) => {
    haptics.light();
    tray.remove(item.food.key);
    announce(t('nutrition:tray.removed', { name: item.food.name }));
  };
  const clearTray = async () => {
    const ok = await dialog.confirm({
      title: t('nutrition:tray.clearTitle'),
      message: t('nutrition:tray.clearMessage', { count: tray.items.length }),
      confirmLabel: t('nutrition:tray.clear'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    tray.clear();
    setStack([]);
  };

  const comboDefault = tray.items.map((i) => i.food.name).join(' + ').slice(0, 120);
  const saveBlocked = !user ? t('nutrition:add.previewOnly') : null;

  const saveTray = () => {
    if (!user || tray.items.length === 0 || save.isPending) return;
    const count = tray.items.length;
    const kcal = f.num(totals.kcal);
    const input = {
      slot,
      source: 'library' as const,
      items: trayToMealItems(tray.items, labels),
      saveAs: saveCombo && count > 1 ? comboName.trim() || comboDefault : null,
      countUse: usedSavedFoods(tray.items),
      date: logDate,
    };
    const finish = () => {
      tray.clear();
      setSaveCombo(false);
      setComboName('');
      router.back();
    };
    if (!online) {
      // Web offline: the mutation waits in the sync queue (banner) and runs when back online.
      save.mutate(input);
      haptics.success();
      sfx.play('pop');
      showToast({ message: t('nutrition:tray.queued', { count, meal }) });
      finish();
      return;
    }
    save.mutate(input, {
      onSuccess: (mealId) => {
        haptics.success();
        sfx.play('pop');
        showToast({
          message: t('nutrition:tray.saved', { count, meal, kcal }),
          onUndo: async () => {
            await deleteMeal.mutateAsync(mealId);
          },
        });
        finish();
      },
      onError: () => {
        haptics.error();
        setMessage(t('common:errors.generic'));
      },
    });
  };

  const repeatMeal = (m: MealWithItems) =>
    repeat.mutate(
      { meal: m, slot, date: logDate },
      {
        onSuccess: (mealId) => {
          haptics.success();
          sfx.play('pop');
          showToast({
            message: t('nutrition:add.logged', { meal }),
            onUndo: async () => {
              await deleteMeal.mutateAsync(mealId);
            },
          });
          router.back();
        },
        onError: () => {
          haptics.error();
          setMessage(t('common:errors.generic'));
        },
      },
    );

  const addSuggestion = () => {
    if (!best) return;
    for (const part of best.parts) {
      const food = savedList.find((x) => x.id === part.foodId);
      if (food) tray.put(itemWithServings(savedTrayFood(food, labels), part.portion), logDay);
    }
    haptics.light();
    announce(t('nutrition:tray.added', { name: suggestionName(best, savedList, (p) => `×${f.num(p, 1)}`) }));
  };

  const takePhoto = async (from: 'camera' | 'library') => {
    const res = await pickMealPhoto(from);
    if (!res) return;
    if ('error' in res) {
      setMessage(t('nutrition:add.cameraPermission'));
      return;
    }
    setPendingPhoto({ uri: res.uri, slot });
    router.replace({ pathname: '/food/confirm', params: withLogDate({}, logDate) });
  };

  // ---------------------------------------------------------------- rows

  const metaOf = (food: TrayFood) =>
    [
      food.parts?.length ? t('nutrition:add.comboParts', { count: food.parts.length }) : servingRefText(food, labels),
      t('nutrition:kcalValue', { kcal: f.num(food.per.kcal) }),
      t('nutrition:macroShort.protein', { g: f.num(food.per.protein_g) }),
    ]
      .filter(Boolean)
      .join(' · ');

  const foodRow = (food: TrayFood) => {
    const count = countInTray(tray.items, food.key);
    const countText = nutrition.formatQty(count, labels.decimal);
    const meta = metaOf(food);
    return (
      <AddFoodRow
        key={food.key}
        title={food.name}
        thumb={<FoodThumb name={food.name} builtinId={food.builtinId} />}
        meta={meta}
        count={count}
        countText={countText}
        onOpen={() => openPortion(food)}
        openLabel={t('nutrition:add.openA11y', { name: food.name, meta })}
        onAdd={() => addOne(food)}
        addLabel={
          count > 0
            ? t('nutrition:add.addMoreA11y', { name: food.name, amount: countText })
            : t('nutrition:add.addOneA11y', { name: food.name })
        }
      />
    );
  };

  // ---------------------------------------------------------------- header

  const title = !view
    ? t('nutrition:add.title')
    : view.kind === 'category'
      ? t(`nutrition:categories.${view.category}`)
      : view.kind === 'portion'
        ? t('nutrition:portion.title')
        : view.kind === 'quick'
          ? t('nutrition:manual.quickTitle')
          : view.kind === 'create'
            ? t('nutrition:manual.createTitle')
            : t('nutrition:tray.title', { meal });

  const showSlot = !view || view.kind === 'tray';
  const showBar = tray.items.length > 0 && (!view || view.kind === 'category');
  const summary = t('nutrition:tray.summary', { count: tray.items.length, kcal: f.num(totals.kcal) });

  return (
    <View style={styles.fill}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          {view ? (
            <GlassButton symbol="chevron.left" size={36} accessibilityLabel={t('common:actions.back')} onPress={pop} />
          ) : null}
          <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          <GlassButton symbol="xmark" size={36} accessibilityLabel={t('common:actions.close')} onPress={() => router.back()} />
        </View>
        {dayLabel ? (
          <Text variant="footnote" color="secondary" style={styles.dayLabel}>
            {dayLabel}
          </Text>
        ) : null}
        {showSlot ? (
          <SegmentedControl
            accessibilityLabel={t('nutrition:add.slot')}
            value={slot}
            onChange={(v) => tray.setSlot(asMealSlot(v))}
            options={MEAL_SLOTS.map((s) => ({
              value: s,
              label: t(`nutrition:slotsShort.${s}`),
              accessibilityLabel: t(`nutrition:meals.${s}`),
            }))}
          />
        ) : null}
        {!view ? (
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder={t('nutrition:add.searchPlaceholder')}
            accessibilityLabel={t('nutrition:add.search')}
            returnKeyType="search"
            clearButtonMode="while-editing"
            autoCorrect={false}
            autoCapitalize="none"
          />
        ) : null}
      </View>

      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing.lg + (showBar ? 84 : 0) }]}
        keyboardShouldPersistTaps="handled"
        // Web: react-native-web blurs the focused field on EVERY scroll event, not only a drag – the
        // browser scrolling the field into view as the phone keyboard opens, or the list getting
        // shorter as you type, closed the keyboard after one character (search, grams, quick add).
        keyboardDismissMode={Platform.OS === 'web' ? 'none' : 'on-drag'}
        automaticallyAdjustKeyboardInsets>
        {message ? (
          <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite">
            {message}
          </Text>
        ) : null}

        {view?.kind === 'portion' ? (
          <PortionEditor
            key={view.item.food.key}
            initial={view.item}
            editing={view.editing}
            onSubmit={putItem}
            onRemove={() => {
              removeItem(view.item);
              pop();
            }}
          />
        ) : view?.kind === 'quick' ? (
          <QuickAddForm initialName={view.name} onSubmit={(food) => putItem(defaultItem(food))} />
        ) : view?.kind === 'create' ? (
          <CreateFoodForm
            initialName={view.name}
            slot={slot}
            canSave={!!user && online}
            saveBlockedReason={!user ? t('nutrition:manual.signInToSave') : !online ? t('nutrition:manual.offlineSave') : null}
            onDone={(food, res) => {
              if (res.addToTray) tray.put(defaultItem(food), logDay);
              pop();
              setMessage(
                res.saved
                  ? t('nutrition:manual.savedToMine', { name: food.name })
                  : t('nutrition:tray.added', { name: food.name }),
              );
            }}
          />
        ) : view?.kind === 'tray' ? (
          <TrayReview
            items={tray.items}
            slot={slot}
            note={leftNote}
            noteColor={leftColor}
            onEdit={(item) => push({ kind: 'portion', item, editing: true })}
            onRemove={removeItem}
            onClear={() => void clearTray()}
            canSaveCombo={!!user && online}
            saveCombo={saveCombo}
            onSaveCombo={setSaveCombo}
            comboName={comboName}
            onComboName={setComboName}
            comboPlaceholder={comboDefault}
            onSave={saveTray}
            saving={save.isPending}
            saveDisabled={!user || tray.items.length === 0}
            message={saveBlocked ?? (!online ? t('nutrition:tray.offlineNote') : null)}
          />
        ) : view?.kind === 'category' ? (
          <>
            <GroupedList footer={t('nutrition:add.estimateNote')}>{categoryFoods(view.category, labels.lang).map(foodRow)}</GroupedList>
          </>
        ) : results ? (
          <>
            {results.recent.length > 0 ? <GroupedList header={t('nutrition:add.recent')}>{results.recent.map(foodRow)}</GroupedList> : null}
            {results.mine.length > 0 ? <GroupedList header={t('nutrition:add.myFoods')}>{results.mine.map(foodRow)}</GroupedList> : null}
            {results.builtin.length > 0 ? (
              <GroupedList header={t('nutrition:add.builtin')} footer={t('nutrition:add.estimateNote')}>
                {results.builtin.map(foodRow)}
              </GroupedList>
            ) : null}
            {results.recent.length + results.mine.length + results.builtin.length === 0 ? (
              <Text variant="subheadline" color="secondary" accessibilityLiveRegion="polite">
                {t('nutrition:add.noResultsFor', { query: query.trim() })}
              </Text>
            ) : null}
            <GroupedList header={t('nutrition:add.notFound')}>
              <ListRow
                icon="plus.square"
                iconColor={colors.icon.mint}
                title={t('nutrition:add.createNamed', { name: query.trim() })}
                onPress={() => push({ kind: 'create', name: query.trim() })}
              />
              <ListRow
                icon="flame.fill"
                iconColor={colors.icon.orange}
                title={t('nutrition:manual.quickTitle')}
                onPress={() => push({ kind: 'quick', name: query.trim() })}
              />
            </GroupedList>
          </>
        ) : (
          <>
            <View style={styles.actions}>
              <ActionTile symbol="flame.fill" label={t('nutrition:add.quickAdd')} prominent onPress={() => push({ kind: 'quick', name: '' })} />
              <ActionTile symbol="plus.square" label={t('nutrition:add.createFood')} onPress={() => push({ kind: 'create', name: '' })} />
              <ActionTile
                symbol="barcode.viewfinder"
                label={t('nutrition:add.barcode')}
                onPress={() => router.replace({ pathname: '/food/barcode', params: withLogDate({ slot }, logDate) })}
              />
            </View>

            {!user ? (
              <Text variant="footnote" color="secondary">
                {t('nutrition:add.previewOnly')}
              </Text>
            ) : null}

            {best ? (
              <GroupedList header={t('today:whatToEat')}>
                <ListRow
                  icon="sparkles"
                  iconColor={colors.icon.mint}
                  title={suggestionName(best, savedList, (p) => `×${f.num(p, 1)}`)}
                  subtitle={t('today:suggest.summary', { kcal: f.num(best.totals.kcal), protein: f.num(best.totals.protein_g) })}
                  accessibilityHint={t('nutrition:add.toTrayHint')}
                  onPress={addSuggestion}
                  trailing={<SymbolIcon name="plus.circle.fill" size={26} color="tint" />}
                />
              </GroupedList>
            ) : null}

            {lastSameSlot ? (
              <GroupedList>
                <ListRow
                  icon="arrow.clockwise"
                  iconColor={colors.icon.gray}
                  title={t('nutrition:add.repeat', {
                    meal: t(`nutrition:mealsLower.${asMealSlot(lastSameSlot.meal_slot)}`),
                    when:
                      lastSameSlot.local_date === time.addDays(today, -1)
                        ? t('nutrition:add.yesterday')
                        : t('nutrition:add.earlier'),
                    kcal: f.num(lastSameSlot.meal_items.reduce((s, i) => s + i.kcal, 0)),
                  })}
                  accessibilityHint={t('nutrition:add.repeatA11y')}
                  disabled={repeat.isPending}
                  onPress={() => repeatMeal(lastSameSlot)}
                  trailing={<SymbolIcon name="plus.circle.fill" size={26} color="tint" />}
                />
              </GroupedList>
            ) : null}

            {user ? (
              <View style={styles.section}>
                <SegmentedControl
                  accessibilityLabel={t('nutrition:add.historyA11y')}
                  value={tab}
                  onChange={setTab}
                  options={[
                    { value: 'recent', label: t('nutrition:add.recent') },
                    { value: 'frequent', label: t('nutrition:add.frequent') },
                    { value: 'mine', label: t('nutrition:add.myFoods') },
                  ]}
                />
                {saved.isLoading || recent.isLoading ? (
                  // First load: placeholder rows instead of a flash of the "nothing yet" text.
                  <SkeletonRows rows={4} subtitle />
                ) : history[tab].length > 0 ? (
                  <GroupedList>
                    {history[tab].map(foodRow)}
                    {tab === 'mine' ? (
                      <ListRow
                        title={t('nutrition:add.seeAll')}
                        accessibilityLabel={t('nutrition:add.seeAllA11y')}
                        onPress={() => router.replace({ pathname: '/food/my-foods', params: withLogDate({ slot }, logDate) })}
                      />
                    ) : null}
                  </GroupedList>
                ) : (
                  <Text variant="footnote" color="secondary" style={styles.caption}>
                    {t(`nutrition:add.empty.${tab}`)}
                  </Text>
                )}
              </View>
            ) : null}

            <View style={styles.section}>
              <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.caption}>
                {t('nutrition:add.browse')}
              </Text>
              <View style={styles.grid}>
                {nutrition.FOOD_CATEGORIES.map((c) => (
                  <CategoryTile
                    key={c}
                    emoji={CATEGORY_EMOJI[c]}
                    label={t(`nutrition:categories.${c}`)}
                    count={nutrition.foodsInCategory(c).length}
                    onPress={() => push({ kind: 'category', category: c })}
                  />
                ))}
              </View>
            </View>

            <View style={styles.section}>
              <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.caption}>
                {t('nutrition:add.aiHeader')}
              </Text>
              <View style={styles.chips}>
                <Chip symbol="camera.fill" label={t('nutrition:add.photo')} disabled={!online} onPress={() => void takePhoto('camera')} style={styles.chip} />
                <Chip symbol="photo.on.rectangle" label={t('nutrition:add.library')} disabled={!online} onPress={() => void takePhoto('library')} style={styles.chip} />
                <Chip
                  symbol="text.bubble.fill"
                  label={t('nutrition:add.describe')}
                  disabled={!online}
                  onPress={() => router.replace({ pathname: '/food/text', params: withLogDate({ slot }, logDate) })}
                  style={styles.chip}
                />
              </View>
              <Text variant="footnote" color="secondary" style={styles.caption}>
                {online ? t('nutrition:add.aiNote') : t('pwa:offline.needsNetwork')}
              </Text>
            </View>
          </>
        )}
      </ScrollView>

      {showBar ? (
        <View style={[styles.barLayer, { bottom: insets.bottom + spacing.sm }]}>
          <TrayBar
            summary={summary}
            note={leftNote}
            noteColor={leftColor}
            onOpen={() => push({ kind: 'tray' })}
            openLabel={t('nutrition:tray.openA11y', { summary })}
            onSave={saveTray}
            saveTitle={t('common:actions.save')}
            saveLabel={t('nutrition:tray.saveA11y', { meal, summary })}
            saving={save.isPending}
            saveDisabled={!user}
          />
        </View>
      ) : null}
    </View>
  );
}

/** A category of the built-in database as a picture tile (emoji, name, number of dishes). */
function CategoryTile({ emoji, label, count, onPress }: { emoji: string; label: string; count: number; onPress: () => void }) {
  const { t } = useTranslation('nutrition');
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const countText = t('add.categoryCount', { count });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${countText}`}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.catTile,
        { backgroundColor: pressed || (hovered && Platform.OS === 'web') ? colors.fill : colors.surfaceNested },
      ]}>
      <RNText style={styles.catEmoji} allowFontScaling={false} accessibilityElementsHidden importantForAccessibility="no">
        {emoji}
      </RNText>
      <Text variant="footnote" weight="600" align="center" numberOfLines={2}>
        {label}
      </Text>
      <Text variant="caption" color="secondary" align="center">
        {countText}
      </Text>
    </Pressable>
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
  fill: { flex: 1 },
  header: { paddingHorizontal: spacing.gutter, paddingTop: spacing.xl, paddingBottom: spacing.sm, gap: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { flex: 1 },
  dayLabel: { marginTop: -spacing.sm },
  body: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, gap: spacing.lg },
  section: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.lg },
  actions: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  tile: { flex: 1, alignItems: 'center', gap: spacing.xs + 2, minHeight: MIN_TOUCH },
  tileIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  catTile: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 96,
    minHeight: 104,
    borderRadius: radii.inner + 4,
    padding: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  catEmoji: { fontSize: 32, lineHeight: 40 },
  chip: { minHeight: MIN_TOUCH },
  barLayer: { position: 'absolute', left: spacing.gutter, right: spacing.gutter },
});
