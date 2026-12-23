import { nutrition, time } from '@aurafit/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Switch, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { MEAL_SLOTS, asMealSlot, type MealSlot } from '@/features/nutrition/analysis';
import {
  useCurrentTargets,
  useDeleteMeal,
  useMealsForDay,
  useRepeatMeal,
  useSaveMealAsFood,
  useSavedFoods,
  useUpdateMeals,
  type MealWithItems,
} from '@/features/nutrition/api';
import { MealPhotoGallery } from '@/features/nutrition/components/MealPhotoGallery';
import { MealTimesSheet } from '@/features/nutrition/components/MealTimesSheet';
import { MealTotalsCard, MealTotalsCardSkeleton } from '@/features/nutrition/components/MealTotalsCard';
import { UndoToast } from '@/features/nutrition/components/UndoToast';
import { useItemLabels } from '@/features/nutrition/components/itemLabels';
import { Reveal, SCREEN_GAP, useWasLoading } from '@/features/nutrition/components/loading';
import { extrasLine } from '@/features/nutrition/extrasFormat';
import { defaultFoodName, findSavedByName } from '@/features/nutrition/mealOps';
import { mealsInSlot, mergeMeals, slotItems, slotPhotos, slotTimeRange } from '@/features/nutrition/slotMeals';
import { useUndoToast } from '@/features/nutrition/undo';
import { useDeleteItemWithUndo, useDeleteSlotWithUndo } from '@/features/nutrition/useMealActions';
import { useAuth } from '@/lib/auth';
import {
  Button,
  Card,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  SkeletonGroup,
  SkeletonRows,
  SwipeRow,
  Text,
  dialog,
  haptics,
  spacing,
  useTheme,
} from '@/ui';

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Cả buổi (screen 61d – NUT-25, NUT-08, NUT-05, NUT-24): everything logged in one slot of a day,
 * however many times food was added. Tap a dish to edit it, swipe it left to delete it, add more to
 * this very slot. Opened with `?date=YYYY-MM-DD&slot=breakfast` from Today and the Diary.
 */
export default function SlotScreen() {
  const { t } = useTranslation(['nutrition', 'common']);
  const f = useFormat();
  const params = useLocalSearchParams<{ date?: string; slot?: string }>();
  const today = localToday();
  const raw = one(params.date);
  const date = raw && time.isValidLocalDate(raw) && time.compareDates(raw, today) <= 0 ? raw : today;
  const slot = asMealSlot(one(params.slot));
  const { user } = useAuth();
  const day = useMealsForDay(date);
  // Opened from Today the day is already there; only a cold load fades in.
  const fade = useWasLoading(day.isLoading);
  const heading = { title: t(`nutrition:meals.${slot}`), eyebrow: f.longDate(date) };

  return (
    <View style={styles.fill}>
      <BackHeader />
      {!user ? (
        <Screen {...heading}>
          <Text variant="body" color="secondary">
            {t('nutrition:detail.signIn')}
          </Text>
        </Screen>
      ) : day.data ? (
        <Reveal fade={fade} style={styles.fill}>
          <SlotMeal heading={heading} date={date} slot={slot} meals={day.data} />
        </Reveal>
      ) : day.isError ? (
        <Screen {...heading}>
          <Card style={styles.center}>
            <Text variant="headline" align="center">
              {t('nutrition:detail.loadError')}
            </Text>
            <Text variant="subheadline" color="secondary" align="center">
              {t('nutrition:slot.loadErrorBody')}
            </Text>
            <Button title={t('common:actions.retry')} variant="gray" size="medium" onPress={() => void day.refetch()} />
          </Card>
        </Screen>
      ) : (
        <Screen {...heading}>
          <SkeletonGroup style={styles.stack}>
            <MealTotalsCardSkeleton />
            <SkeletonRows rows={3} subtitle value header />
          </SkeletonGroup>
        </Screen>
      )}
      <UndoToast />
    </View>
  );
}

function SlotMeal({
  heading,
  date,
  slot,
  meals,
}: {
  heading: { title: string; eyebrow: string };
  date: string;
  slot: MealSlot;
  meals: MealWithItems[];
}) {
  const { t } = useTranslation(['nutrition', 'today', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const labels = useItemLabels();
  const targets = useCurrentTargets();
  const saved = useSavedFoods();
  const update = useUpdateMeals();
  const saveAsFood = useSaveMealAsFood();
  const repeat = useRepeatMeal();
  const removeRepeat = useDeleteMeal();
  const deleteItem = useDeleteItemWithUndo();
  const deleteSlot = useDeleteSlotWithUndo();
  const show = useUndoToast((s) => s.show);
  /** The dish whose "Xoá" is uncovered – one at a time. */
  const [openId, setOpenId] = useState<string | null>(null);
  const [timesOpen, setTimesOpen] = useState(false);
  // An undo can run after this page was left: then it must not touch another screen's params.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const entries = mealsInSlot(meals, slot);
  const rows = slotItems(entries);
  const count = rows.length;
  const totals = nutrition.sumNutrients(rows.map((r) => r.item));
  const names = rows.map((r) => r.item.name).join(', ');
  const isToday = date === localToday();
  const mealName = t(`nutrition:mealsLower.${slot}`);
  const range = slotTimeRange(entries);
  const first = range ? f.clock(range.first) : '';
  const last = range ? f.clock(range.last) : '';
  const photos = slotPhotos(entries);
  const aiCount = entries.filter((m) => m.source === 'photo').reduce((n, m) => n + m.meal_items.length, 0);
  const withItems = entries.filter((m) => m.meal_items.length > 0);
  const sharedItems = withItems.filter((m) => m.is_shared).reduce((n, m) => n + m.meal_items.length, 0);
  const whole = mergeMeals(withItems);

  const add = () => router.push({ pathname: '/food/add', params: { date, slot } });

  const askDeleteItem = async (itemId: string) => {
    await deleteItem.run(meals, itemId);
    setOpenId(null);
  };

  /** All entries follow the slot; dishes already in the other slot stay there. */
  const changeSlot = async (to: MealSlot) => {
    if (to === slot || count === 0) return;
    const toName = t(`nutrition:mealsLower.${to}`);
    const merges = slotItems(mealsInSlot(meals, to)).length > 0;
    const ok = await dialog.confirm({
      title: t('nutrition:slot.moveTitle', { count, to: toName }),
      message: [
        t('nutrition:slot.moveBody', { kcal: f.num(totals.kcal), from: mealName, to: toName }),
        merges ? t('nutrition:slot.moveMerge', { to: toName }) : null,
      ]
        .filter(Boolean)
        .join(' '),
      confirmLabel: t('today:meals.moveConfirm'),
      cancelLabel: t('today:meals.moveKeep'),
    });
    if (!ok) return;
    const ids = entries.map((m) => m.id);
    const follow = (s: MealSlot) => {
      if (mounted.current) router.setParams({ slot: s });
    };
    try {
      await update.mutateAsync({ ids, date, patch: { meal_slot: to }, onShown: () => follow(to) });
    } catch {
      follow(slot);
      haptics.error();
      return;
    }
    haptics.success();
    show({
      message: t('nutrition:slot.moved', { count, to: toName }),
      onUndo: () => update.mutateAsync({ ids, date, patch: { meal_slot: slot }, onShown: () => follow(slot) }),
    });
  };

  const openMyFoods = () => router.push({ pathname: '/food/my-foods', params: { slot, date } });

  const saveMine = () => {
    if (!whole) return;
    const name = defaultFoodName(whole);
    const link = { label: t('nutrition:detail.view'), onPress: openMyFoods };
    if (findSavedByName(saved.data ?? [], name)) {
      show({ message: t('nutrition:detail.toastAlreadySaved', { name }), link });
      return;
    }
    saveAsFood.mutate(
      { meal: whole, name },
      {
        onSuccess: () => {
          haptics.success();
          show({ message: t('nutrition:detail.toastSaved', { name }), link });
        },
        onError: () => haptics.error(),
      },
    );
  };

  const repeatMeal = () => {
    if (!whole) return;
    repeat.mutate(
      { meal: whole, slot },
      {
        onSuccess: (newId) => {
          haptics.success();
          show({ message: t('nutrition:detail.toastRepeated'), onUndo: () => removeRepeat.mutateAsync(newId) });
        },
        onError: () => haptics.error(),
      },
    );
  };

  const photoSection =
    count > 0 || photos.length > 0 ? (
      <View style={styles.section}>
        <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
          {photos.length > 0 && aiCount > 0
            ? t('nutrition:slot.photosAi', { ai: t('nutrition:detail.aiItems', { count: aiCount }) })
            : t('nutrition:slot.photos')}
        </Text>
        <MealPhotoGallery entries={entries} names={names || heading.title} onMessage={(message) => show({ message })} />
      </View>
    ) : null;

  const deleteAll =
    entries.length > 0 ? (
      <GroupedList>
        <ListRow
          icon="trash"
          title={t('nutrition:slot.deleteAll')}
          destructive
          disabled={deleteSlot.isPending}
          onPress={() => void deleteSlot.run(entries, slot)}
          trailing={deleteSlot.isPending ? <ActivityIndicator color={colors.secondaryLabel} /> : undefined}
          chevron={false}
        />
      </GroupedList>
    ) : null;

  if (count === 0) {
    return (
      <Screen {...heading} bottomInset={spacing.xxxl + spacing.xl}>
        <Card style={styles.center}>
          <Text variant="headline" align="center" accessibilityLiveRegion="polite">
            {t('nutrition:slot.emptyTitle', { meal: heading.title })}
          </Text>
          <Text variant="subheadline" color="secondary" align="center">
            {t('nutrition:slot.emptyBody')}
          </Text>
          <Button title={t('nutrition:slot.emptyAdd')} symbol="plus" onPress={add} />
        </Card>
        {/* A photo outlives its dishes; an entry left empty by an older version can be cleared here. */}
        {photoSection}
        {deleteAll}
      </Screen>
    );
  }

  return (
    <Screen {...heading} bottomInset={spacing.xxxl + spacing.xl}>
      <MealTotalsCard totals={totals} targets={targets.data?.current ?? null} targetsLoading={targets.isLoading} />

      <GroupedList header={t('nutrition:slot.items', { count })}>
        {rows.map(({ item, meal }) => {
          const detail = [f.clock(meal.eaten_at), item.portion_text, labels.badge(item)].filter(Boolean).join(' · ');
          const extras = extrasLine(t, f, item);
          const remove = t('nutrition:slot.deleteItemA11y', { name: item.name });
          return (
            <SwipeRow
              key={item.id}
              open={openId === item.id}
              onOpenChange={(open) => setOpenId(open ? item.id : null)}
              actionLabel={t('nutrition:slot.deleteItem')}
              actionA11yLabel={remove}
              actionIcon="trash"
              onAction={() => void askDeleteItem(item.id)}
              disabled={deleteItem.isPending}>
              <ListRow
                title={item.name}
                subtitle={[detail, extras].filter(Boolean).join('\n')}
                subtitleLines={3}
                value={t('nutrition:kcalValue', { kcal: f.num(item.kcal) })}
                accessibilityLabel={t('nutrition:detail.itemA11y', { name: item.name, portion: detail, kcal: f.num(item.kcal) })}
                accessibilityActions={[{ name: 'delete', label: remove }]}
                onAccessibilityAction={(e) => {
                  if (e.nativeEvent.actionName === 'delete') void askDeleteItem(item.id);
                }}
                onPress={() =>
                  router.push({ pathname: '/food/edit-item', params: { mode: 'meal', mealId: meal.id, itemId: item.id } })
                }
              />
            </SwipeRow>
          );
        })}
        <ListRow icon="plus" iconTone="tint" title={t('nutrition:slot.addItem', { meal: mealName })} onPress={add} />
      </GroupedList>

      {photoSection}

      <View style={styles.section}>
        <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
          {t('nutrition:detail.slot')}
        </Text>
        <SegmentedControl
          accessibilityLabel={t('nutrition:detail.slot')}
          value={slot}
          onChange={(v) => void changeSlot(asMealSlot(v))}
          options={MEAL_SLOTS.map((s) => ({
            value: s,
            label: t(`nutrition:slotsShort.${s}`),
            accessibilityLabel: t(`nutrition:meals.${s}`),
          }))}
        />
        <GroupedList footer={t('nutrition:detail.savedLive')}>
          <ListRow
            title={t('nutrition:detail.time')}
            value={first === last ? first : `${first} – ${last}`}
            onPress={() => setTimesOpen(true)}
          />
        </GroupedList>
      </View>

      {isToday ? (
        <GroupedList>
          <ListRow
            icon="person.2.fill"
            title={t('nutrition:detail.share')}
            subtitle={
              sharedItems === 0
                ? t('nutrition:detail.shareOff')
                : sharedItems === count
                  ? t('nutrition:detail.shareOn')
                  : t('nutrition:slot.sharePart', { shared: sharedItems, count })
            }
            trailing={
              <Switch
                // On as soon as friends see any of it, so "off" always means hidden.
                value={sharedItems > 0}
                onValueChange={(v) => update.mutate({ ids: entries.map((m) => m.id), date, patch: { is_shared: v } })}
                trackColor={{ true: colors.success, false: colors.fill }}
                accessibilityLabel={t('nutrition:detail.share')}
              />
            }
          />
        </GroupedList>
      ) : null}

      <GroupedList>
        <ListRow
          icon="star.fill"
          title={t('nutrition:detail.saveMine')}
          subtitle={t('nutrition:detail.saveMineHint')}
          disabled={saveAsFood.isPending}
          onPress={saveMine}
          trailing={saveAsFood.isPending ? <ActivityIndicator color={colors.secondaryLabel} /> : undefined}
          chevron={false}
        />
        <ListRow
          icon="arrow.clockwise"
          title={t('nutrition:detail.repeat')}
          subtitle={t('nutrition:detail.repeatHint')}
          disabled={repeat.isPending}
          onPress={repeatMeal}
          trailing={repeat.isPending ? <ActivityIndicator color={colors.secondaryLabel} /> : undefined}
          chevron={false}
        />
      </GroupedList>

      {deleteAll}

      {update.isError || saveAsFood.isError || repeat.isError ? (
        <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
          {t('nutrition:detail.saveError')}
        </Text>
      ) : null}

      <MealTimesSheet visible={timesOpen} onClose={() => setTimesOpen(false)} date={date} entries={withItems} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', gap: spacing.md },
  section: { gap: spacing.sm },
  stack: { gap: SCREEN_GAP },
  caption: { paddingHorizontal: spacing.lg },
});
