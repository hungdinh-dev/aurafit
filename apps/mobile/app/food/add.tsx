import { nutrition, time } from '@aurafit/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LocalAI } from '@/features/ai/LocalAI';
import { localNowMin, localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { MEAL_SLOTS, asMealSlot } from '@/features/nutrition/analysis';
import {
  useCurrentGoal,
  useDeleteMeal,
  useFoodPhotos,
  useRecentMealsSince,
  useRepeatMeal,
  useSaveMeal,
  useSavedFoods,
  type MealWithItems,
} from '@/features/nutrition/api';
import { CategoryPickerSheet } from '@/features/nutrition/components/CategoryPickerSheet';
import { CreateFoodForm } from '@/features/nutrition/components/CreateFoodForm';
import { FilterChip } from '@/features/nutrition/components/FilterChip';
import { FoodCard } from '@/features/nutrition/components/FoodCard';
import { FoodGrid, FoodGridSkeleton } from '@/features/nutrition/components/FoodGrid';
import { FoodSearchBar } from '@/features/nutrition/components/FoodSearchBar';
import { usePortionLabels } from '@/features/nutrition/components/itemLabels';
import { NutrientFilterSheet } from '@/features/nutrition/components/NutrientFilterSheet';
import { FoodDetail, type FitContext } from '@/features/nutrition/components/FoodDetail';
import { FoodScoreView } from '@/features/nutrition/components/FoodScoreView';
import { QuickAddForm } from '@/features/nutrition/components/QuickAddForm';
import { TrayBar } from '@/features/nutrition/components/TrayBar';
import { TrayReview } from '@/features/nutrition/components/TrayReview';
import { UnderlineTabs } from '@/features/nutrition/components/UnderlineTabs';
import { suggestionName, useSuggestion } from '@/features/nutrition/components/WhatToEat';
import { pickMealPhoto, useMealDraft } from '@/features/nutrition/draft';
import {
  FOOD_TAGS,
  activeFilterCount,
  defaultFilters,
  exploreFoods,
  foodTags,
  matchesFilters,
  nutrientFilterCount,
  withCategory,
  withTagToggled,
  type FoodFilters,
} from '@/features/nutrition/foodFilters';
import { frequentFoods, mineFoods, recentFoods, savedTrayFood, searchAllFoods } from '@/features/nutrition/foodSources';
import { CATEGORY_EMOJI } from '@/features/nutrition/foodVisual';
import { foodPhotoKey } from '@/features/nutrition/foodLabel';
import { defaultLogSlot, withLogDate } from '@/features/nutrition/logDate';
import { catalogFood, catalogIndex, findCatalog } from '@/features/nutrition/catalog';
import { useFoodCatalog } from '@/features/nutrition/useFoodCatalog';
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
import { useUndoToast } from '@/features/nutrition/undo';
import { useDayNutrition } from '@/features/nutrition/useDayNutrition';
import { useLogDate, useLogDayLabel } from '@/features/nutrition/useLogDate';
import { useIsOnline } from '@/features/pwa/useIsOnline';
import { useAuth } from '@/lib/auth';
import { sfx } from '@/lib/sfx';
import { useGoBack } from '@/lib/useGoBack';
import {
  Button,
  Chip,
  GlassButton,
  GroupedList,
  ListRow,
  SegmentedControl,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  spacing,
  useTheme,
  MIN_TOUCH,
  type SFSymbol,
} from '@/ui';

/** What the sheet shows; `browse` is the root, the others are pushed on top of it. */
type SheetView =
  | { kind: 'portion'; item: TrayItem; editing: boolean }
  | { kind: 'score'; item: TrayItem }
  | { kind: 'quick'; name: string }
  | { kind: 'create'; name: string }
  | { kind: 'tray' };

/** Lists under the underline tabs: the history lists (signed in) and the built-in database. */
type FoodTab = 'recent' | 'frequent' | 'mine' | 'explore';

const LIST_LIMIT = 12;
/** "Khám phá" shows the database in pages, so 246 cards are not built at once. */
const EXPLORE_PAGE = 30;

/**
 * Thêm món (sheet – NUT-02/04/05/06/07/10). Manual logging without AI, like MyFitnessPal /
 * MacroFactor / Lose It!: one search over recent foods, My foods and the built-in database; foods
 * as a 2-column card grid where "+" adds a serving to the tray at once and a card tap opens the
 * portion editor; nutrient filters per serving, quick tags and food groups narrow every list;
 * quick add (kcal / macros), create a food, barcode; the tray is saved as ONE meal. AI capture
 * stays available, secondary.
 */
export default function AddFoodSheet() {
  const { t } = useTranslation(['nutrition', 'common', 'today', 'pwa']);
  const router = useRouter();
  const goBack = useGoBack();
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
  const params = useLocalSearchParams<{ date?: string; slot?: string }>();
  const logDate = useLogDate(params.date);
  const logDay = logDate ?? today;
  const dayLabel = useLogDayLabel(logDate);

  const tray = useFoodTray();
  // Opened from a slot's "+" (NUT-25): that slot. Else today the slot of the clock, a past day the first.
  const [nowMin] = useState(localNowMin);
  const fallbackSlot = defaultLogSlot(params.slot, logDate, nowMin);
  const slot = tray.slot ?? fallbackSlot;
  const [stack, setStack] = useState<SheetView[]>([]);
  // The review closes by itself once its last food is removed.
  const liveStack = tray.items.length > 0 ? stack : stack.filter((v) => v.kind !== 'tray');
  const view = liveStack[liveStack.length - 1] ?? null;
  const [query, setQuery] = useState('');
  // Signed out there are no history lists: the database ("Khám phá") is the only tab.
  const [tab, setTab] = useState<FoodTab>(() => (user ? 'recent' : 'explore'));
  const activeTab: FoodTab = user ? tab : 'explore';
  const [message, setMessage] = useState<string | null>(null);
  const [saveCombo, setSaveCombo] = useState(false);
  const [comboName, setComboName] = useState('');
  // Filters live as long as the sheet (not persisted).
  const [filters, setFilters] = useState<FoodFilters>(defaultFilters);
  const [exploreLimit, setExploreLimit] = useState(EXPLORE_PAGE);
  const [filterSheet, setFilterSheet] = useState(false);
  const [categorySheet, setCategorySheet] = useState(false);

  const saved = useSavedFoods();
  const foodPhotos = useFoodPhotos();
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
  // A tray left open for another slot follows the slot whose "+" was tapped.
  useEffect(() => {
    if (params.slot) useFoodTray.getState().setSlot(asMealSlot(params.slot));
  }, [params.slot]);
  useEffect(
    () => () => {
      const state = useFoodTray.getState();
      if (state.items.length === 0) state.clear();
    },
    [],
  );
  const catalog = useFoodCatalog(!!user);
  const vdd = useMemo(() => query.trim() ? findCatalog(catalog, query, labels, food => matchesFilters(food, filters)) : { dishes: [], ingredients: [] }, [catalog, query, labels, filters]);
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
  const explore = useMemo(() => [
    ...exploreFoods(labels.lang), ...catalog.map(row => catalogFood(row, labels, catalogIndex(catalog))),
  ], [catalog, labels]);
  // A past day repeats a meal from before it ("như bữa tối hôm trước"), never a later one.
  const lastSameSlot = useMemo(
    () => lastMealInSlot(logDate ? mealList.filter((m) => m.local_date < logDate) : mealList, slot, logDay),
    [mealList, slot, logDate, logDay],
  );

  // ---------------------------------------------------------------- filters

  const [vddKind, setVddKind] = useState<'dish' | 'ingredient' | null>(null);
  const scope = results || activeTab === 'explore' ? vddKind : null;
  const activeCount = activeFilterCount(filters) + (scope ? 1 : 0);
  const nutrientCount = nutrientFilterCount(filters);
  const filteredResults = useMemo(() => {
    if (!results) return null;
    const keep = (list: readonly TrayFood[]) => list.filter((food) => (!scope || food.builtinId?.startsWith('vdd:' + scope + ':')) && matchesFilters(food, filters));
    return { recent: keep(results.recent), mine: keep(results.mine), builtin: keep(results.builtin), dishes: scope === 'ingredient' ? [] : vdd.dishes, ingredients: scope === 'dish' ? [] : vdd.ingredients };
  }, [results, filters, vdd, scope]);
  const tabSource = activeTab === 'explore' ? explore : history[activeTab];
  const tabFoods = useMemo(() => tabSource.filter((food) => (!scope || food.builtinId?.startsWith('vdd:' + scope + ':')) && matchesFilters(food, filters)), [tabSource, filters, scope]);
  const shownTabFoods = activeTab === 'explore' ? tabFoods.slice(0, exploreLimit) : tabFoods;
  const resultCount = filteredResults
    ? filteredResults.recent.length + filteredResults.mine.length + filteredResults.builtin.length + filteredResults.dishes.length + filteredResults.ingredients.length
    : tabFoods.length;

  const updateFilters = (next: FoodFilters) => {
    setFilters(next);
    setExploreLimit(EXPLORE_PAGE);
  };
  const clearFilters = () => {
    haptics.light();
    setVddKind(null);
    updateFilters(defaultFilters());
  };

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

  // Goal fit on the food detail (90 / 91): this meal's share of the day, minus what is already in it.
  const goal = useCurrentGoal();
  const portionKey = view?.kind === 'portion' || view?.kind === 'score' ? view.item.food.key : null;
  const fit = useMemo((): FitContext | null => {
    const target = day.targets;
    if (!target) return null;
    const logged = nutrition.sumNutrients((day.meals ?? []).filter((m) => m.meal_slot === slot).flatMap((m) => m.meal_items));
    const inTray = trayTotals(tray.items.filter((i) => i.food.key !== portionKey));
    return {
      targetKcal: target.kcal,
      targetProtein_g: target.protein_g,
      slotKcal: logged.kcal + inTray.kcal,
      slotProtein_g: logged.protein_g + inTray.protein_g,
      goal: (goal.data?.goal_type as nutrition.GoalType | undefined) ?? null,
    };
  }, [day.targets, day.meals, slot, tray.items, portionKey, goal.data]);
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
      goBack();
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
          goBack();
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

  // ---------------------------------------------------------------- cards

  /** Full description (screen readers): "1 tô (≈ 550 g) · 450 kcal · P 28 g". */
  const metaOf = (food: TrayFood) =>
    [
      food.parts?.length ? t('nutrition:add.comboParts', { count: food.parts.length }) : servingRefText(food, labels),
      t('nutrition:kcalValue', { kcal: f.num(food.per.kcal) }),
      t('nutrition:macroShort.protein', { g: food.missing?.includes('protein_g') ? '—' : f.num(food.per.protein_g) }),
      food.missing?.length ? t('nutrition:add.partial') : null,
    ]
      .filter(Boolean)
      .join(' · ');

  /** On the card: "450 kcal · P 28 g"; a combo: "511 kcal · 4 thành phần". Wraps only at the dot. */
  const cardMetaOf = (food: TrayFood) =>
    [
      t('nutrition:kcalValue', { kcal: f.num(food.per.kcal) }),
      food.parts?.length
        ? t('nutrition:add.cardParts', { count: food.parts.length })
        : t('nutrition:macroShort.protein', { g: food.missing?.includes('protein_g') ? '—' : f.num(food.per.protein_g) }),
    ]
      .map((part) => part.replace(/ /g, ' '))
      .join(' · ');

  /** The user's own photo of a food – the same map the detail reads, so both always agree. */
  const photoKeyOf = (food: TrayFood) => {
    const key = foodPhotoKey(food);
    return key ? (foodPhotos.data?.[key] ?? null) : null;
  };

  const foodCard = (food: TrayFood) => {
    const count = countInTray(tray.items, food.key);
    const countText = nutrition.formatQty(count, labels.decimal);
    const tag = foodTags(food)[0] ?? null;
    const tagLabel = tag ? t(`nutrition:filter.tags.${tag}`) : undefined;
    const meta = metaOf(food);
    // Region of a VDD dish unless its name already ends with it ("Xôi xéo · Hà Nội").
    const regionLabel = (x: TrayFood) => {
      const label = x.vdd?.region ? t(`nutrition:add.vddRegion.${x.vdd.region}`) : null;
      return label && !x.name.toLowerCase().includes(label.toLowerCase()) ? label : null;
    };
    return (
      <FoodCard
        title={food.name}
        builtinId={food.builtinId}
        photoPath={photoKeyOf(food)}
        meta={food.builtinId?.startsWith('vdd:')
            ? [servingRefText(food, labels), t('nutrition:kcalValue', { kcal: f.num(food.per.kcal) }), regionLabel(food), food.missing?.length ? '*' : 'VDD'].filter(Boolean).join(' · ')
            : cardMetaOf(food)}
        tag={tag}
        tagLabel={tagLabel}
        count={count}
        countText={countText}
        onOpen={() => openPortion(food)}
        openLabel={t('nutrition:add.openA11y', { name: food.name, meta: tagLabel ? `${tagLabel} · ${meta}` : meta })}
        onAdd={() => addOne(food)}
        addLabel={
          count > 0
            ? t('nutrition:add.addMoreA11y', { name: food.name, amount: countText })
            : t('nutrition:add.addOneA11y', { name: food.name })
        }
      />
    );
  };
  const grid = (list: readonly TrayFood[]) => <FoodGrid items={list} keyOf={(food) => food.key} renderItem={foodCard} />;

  // ---------------------------------------------------------------- filter row

  const categoryName = filters.category ? t(`nutrition:categories.${filters.category}`) : null;
  const filterChips = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={t('nutrition:filter.chipsA11y')}
      style={styles.chipScroll}
      contentContainerStyle={styles.chipRow}>
      {results || activeTab === 'explore' ? (['dish', 'ingredient'] as const).map(kind => (
        <FilterChip
          key={kind}
          label={kind === 'dish' ? t('nutrition:add.byServing') : t('nutrition:add.byWeight')}
          selected={scope === kind}
          onPress={() => {
            setVddKind(scope === kind ? null : kind);
            updateFilters({ ...filters, category: null });
          }}
        />
      )) : null}
      <FilterChip
        label={nutrientCount > 0 ? `${t('nutrition:filter.nutrition')} · ${f.num(nutrientCount)}` : t('nutrition:filter.nutrition')}
        menu
        selected={nutrientCount > 0}
        onPress={() => setFilterSheet(true)}
      />
      <FilterChip
        label={categoryName ?? t('nutrition:filter.category')}
        accessibilityLabel={categoryName ? `${t('nutrition:filter.category')}: ${categoryName}` : undefined}
        emoji={filters.category ? CATEGORY_EMOJI[filters.category] : undefined}
        menu
        selected={!!filters.category}
        onPress={() => { setVddKind(null); setCategorySheet(true); }}
      />
      {FOOD_TAGS.map((tag) => (
        <FilterChip
          key={tag}
          label={t(`nutrition:filter.tags.${tag}`)}
          selected={filters.tags.includes(tag)}
          onPress={() => updateFilters(withTagToggled(filters, tag))}
        />
      ))}
    </ScrollView>
  );

  /** Filters hid every food of the list. */
  const filteredEmpty = (
    <View style={styles.filteredEmpty}>
      <Text variant="subheadline" color="secondary" align="center" accessibilityLiveRegion="polite">
        {t('nutrition:add.filteredEmpty', { count: activeCount })}
      </Text>
      <Button title={t('nutrition:add.clearFilters')} variant="tinted" size="medium" onPress={clearFilters} style={styles.centered} />
    </View>
  );

  // ---------------------------------------------------------------- header

  const title = !view
    ? t('nutrition:add.title')
    : view.kind === 'portion'
      ? t('nutrition:portion.title')
      : view.kind === 'score'
        ? t('nutrition:score.title')
      : view.kind === 'quick'
        ? t('nutrition:manual.quickTitle')
        : view.kind === 'create'
          ? t('nutrition:manual.createTitle')
          : t('nutrition:tray.title', { meal });

  const showSlot = !view || view.kind === 'tray';
  const showBar = tray.items.length > 0 && !view;
  const summary = t('nutrition:tray.summary', { count: tray.items.length, kcal: f.num(totals.kcal) });
  const historyLoading = activeTab !== 'explore' && (saved.isLoading || recent.isLoading);
  const exploreMore = activeTab === 'explore' ? tabFoods.length - shownTabFoods.length : 0;

  if (view?.kind === 'portion') {
    return (
      <FoodDetail
        key={view.item.food.key}
        initial={view.item}
        editing={view.editing}
        slot={slot}
        onSlot={(s) => tray.setSlot(s)}
        fit={fit}
        signedIn={!!user}
        onSubmit={putItem}
        onRemove={() => {
          removeItem(view.item);
          pop();
        }}
        onBack={pop}
        onClose={goBack}
        onWhy={(item) => push({ kind: 'score', item })}
        onMessage={(text) => showToast({ message: text })}
      />
    );
  }

  return (
    <View style={styles.fill}>
      {/* Web: the form sheet is the whole page (no grabber), so the header clears the status bar
          itself, with the same 12-pt gap as the other pages. */}
      <View style={[styles.header, Platform.OS === 'web' ? { paddingTop: insets.top + spacing.md } : null]}>
        <View style={styles.titleRow}>
          {view ? (
            <GlassButton symbol="chevron.left" size={36} accessibilityLabel={t('common:actions.back')} onPress={pop} />
          ) : null}
          <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          <GlassButton symbol="xmark" size={36} accessibilityLabel={t('common:actions.close')} onPress={goBack} />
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
          <FoodSearchBar
            value={query}
            onChangeText={setQuery}
            placeholder={t('nutrition:add.searchPlaceholder')}
            accessibilityLabel={t('nutrition:add.search')}
            clearLabel={t('nutrition:add.searchClear')}
            filterCount={activeCount}
            filterCountText={f.num(activeCount)}
            onOpenFilters={() => setFilterSheet(true)}
            filterLabel={activeCount > 0 ? t('nutrition:filter.buttonActive', { count: activeCount }) : t('nutrition:filter.button')}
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
        {!view && user && !logDate && !tray.items.length ? (
          <LocalAI key={user.id} day={day} goal={goal.data?.goal_type ?? null} slot={slot}
            onFood={(draft) => {
              useMealDraft.getState().clear();
              useMealDraft.getState().setDraft(draft);
              router.replace({ pathname: '/food/confirm', params: withLogDate({}, logDate) });
            }} />
        ) : null}
        {message ? (
          <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite">
            {message}
          </Text>
        ) : null}

        {view?.kind === 'score' ? (
          <FoodScoreView item={view.item} slot={slot} fit={fit} />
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
        ) : results && filteredResults ? (
          <>
            {filterChips}
            {filteredResults.recent.length > 0 ? (
              <GridSection header={t('nutrition:add.recent')}>{grid(filteredResults.recent)}</GridSection>
            ) : null}
            {filteredResults.mine.length > 0 ? (
              <GridSection header={t('nutrition:add.myFoods')}>{grid(filteredResults.mine)}</GridSection>
            ) : null}
            {filteredResults.builtin.length > 0 ? (
              <GridSection header={t('nutrition:add.builtin')} footer={t('nutrition:add.estimateNote')}>
                {grid(filteredResults.builtin)}
              </GridSection>
            ) : null}
            {filteredResults.dishes.length > 0 ? (
              <GridSection header={t('nutrition:add.vddDish')} footer={t('nutrition:add.vddNote')}>{grid(filteredResults.dishes)}</GridSection>
            ) : null}
            {filteredResults.ingredients.length > 0 ? (
              <GridSection header={t('nutrition:add.vddIngredient')} footer={t('nutrition:add.vddNote')}>{grid(filteredResults.ingredients)}</GridSection>
            ) : null}
            {resultCount === 0 ? (
              results.recent.length + results.mine.length + results.builtin.length + vdd.dishes.length + vdd.ingredients.length > 0 && activeCount > 0 ? (
                filteredEmpty
              ) : (
                <Text variant="subheadline" color="secondary" accessibilityLiveRegion="polite">
                  {t('nutrition:add.noResultsFor', { query: query.trim() })}
                </Text>
              )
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

            <View style={styles.section}>
              <UnderlineTabs
                accessibilityLabel={t('nutrition:add.historyA11y')}
                value={activeTab}
                onChange={setTab}
                tabs={[
                  ...(user
                    ? ([
                        { value: 'recent', label: t('nutrition:add.recent') },
                        { value: 'frequent', label: t('nutrition:add.frequent') },
                        { value: 'mine', label: t('nutrition:add.myFoods') },
                      ] as const)
                    : []),
                  { value: 'explore', label: t('nutrition:add.explore') },
                ]}
              />
              {filterChips}
              {historyLoading ? (
                // First load: placeholder cards instead of a flash of the "nothing yet" text.
                <FoodGridSkeleton />
              ) : tabSource.length === 0 && activeTab !== 'explore' ? (
                <Text variant="footnote" color="secondary" style={styles.caption}>
                  {t(`nutrition:add.empty.${activeTab}`)}
                </Text>
              ) : tabFoods.length === 0 ? (
                filteredEmpty
              ) : (
                grid(shownTabFoods)
              )}
              {exploreMore > 0 ? (
                <Button
                  title={t('nutrition:add.showMore', { count: Math.min(EXPLORE_PAGE, exploreMore) })}
                  variant="gray"
                  size="medium"
                  block
                  onPress={() => setExploreLimit(exploreLimit + EXPLORE_PAGE)}
                />
              ) : null}
              {activeTab === 'mine' && !historyLoading && tabSource.length > 0 ? (
                <GroupedList>
                  <ListRow
                    title={t('nutrition:add.seeAll')}
                    accessibilityLabel={t('nutrition:add.seeAllA11y')}
                    onPress={() => router.replace({ pathname: '/food/my-foods', params: withLogDate({ slot }, logDate) })}
                  />
                </GroupedList>
              ) : null}
              {activeTab === 'explore' && tabFoods.length > 0 ? (
                <Text variant="footnote" color="secondary" style={styles.caption}>
                  {t('nutrition:add.estimateNote')} {t('nutrition:add.vddNote')}
                </Text>
              ) : null}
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

      <NutrientFilterSheet
        visible={filterSheet}
        onClose={() => setFilterSheet(false)}
        filters={filters}
        onChange={updateFilters}
        onClear={clearFilters}
        resultCount={resultCount}
      />
      <CategoryPickerSheet
        visible={categorySheet}
        onClose={() => setCategorySheet(false)}
        value={filters.category}
        onChange={(category) => {
          updateFilters(withCategory(filters, category));
          setCategorySheet(false);
        }}
      />
    </View>
  );
}

/** A titled block of food cards (search results by source). */
function GridSection({ header, footer, children }: { header: string; footer?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.caption}>
        {header}
      </Text>
      {children}
      {footer ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {footer}
        </Text>
      ) : null}
    </View>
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
  section: { gap: spacing.md },
  caption: { paddingHorizontal: spacing.lg },
  actions: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  tile: { flex: 1, alignItems: 'center', gap: spacing.xs + 2, minHeight: MIN_TOUCH },
  tileIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  // The chip row scrolls edge to edge under the gutters.
  chipScroll: { marginHorizontal: -spacing.gutter, flexGrow: 0 },
  chipRow: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.xs + 2, gap: spacing.sm },
  filteredEmpty: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl, paddingHorizontal: spacing.lg },
  centered: { alignSelf: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: MIN_TOUCH },
  barLayer: { position: 'absolute', left: spacing.gutter, right: spacing.gutter },
});
