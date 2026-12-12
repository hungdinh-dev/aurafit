import { nutrition, time } from '@aurafit/core';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Switch, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { MEAL_SLOTS, asMealSlot } from '@/features/nutrition/analysis';
import {
  useCurrentTargets,
  useDeleteMeal,
  useMeal,
  useMealPhotoUrl,
  useRepeatMeal,
  useSaveMealAsFood,
  useSavedFoods,
  useUpdateMeal,
  type MealWithItems,
} from '@/features/nutrition/api';
import { MealTotalsCard, MealTotalsCardSkeleton } from '@/features/nutrition/components/MealTotalsCard';
import { UndoToast } from '@/features/nutrition/components/UndoToast';
import { useItemLabels } from '@/features/nutrition/components/itemLabels';
import { Reveal, SCREEN_GAP, useWasLoading } from '@/features/nutrition/components/loading';
import { extrasLine } from '@/features/nutrition/extrasFormat';
import { defaultFoodName, findSavedByName } from '@/features/nutrition/mealOps';
import { useUndoToast } from '@/features/nutrition/undo';
import { useDeleteMealWithUndo } from '@/features/nutrition/useMealActions';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import {
  Button,
  Card,
  Chip,
  GroupedList,
  ListRow,
  MIN_TOUCH,
  Screen,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonRows,
  SkeletonText,
  Stepper,
  SymbolIcon,
  Text,
  haptics,
  motion,
  radii,
  spacing,
  useReducedMotion,
  useTheme,
} from '@/ui';

const TIME_STEP = 15;
const SAVE_DELAY_MS = 700;
const PHOTO_H = 200;

/** Chi tiết bữa ăn (screen 61 – NUT-08, NUT-05): photo, slot/time, items, totals, save/repeat/delete. */
export default function MealDetailScreen() {
  const { t } = useTranslation(['nutrition', 'common']);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const meal = useMeal(id);
  const [deleted, setDeleted] = useState<MealWithItems | null>(null);
  // Opened from the Diary the meal is already there (placeholder data); only a cold load fades in.
  const fade = useWasLoading(meal.isLoading);

  const data = meal.data;

  return (
    <View style={styles.fill}>
      <BackHeader />
      {deleted ? (
        <DeletedPanel meal={deleted} onBack={() => router.back()} />
      ) : data ? (
        <Reveal fade={fade} style={styles.fill}>
          <MealDetail meal={data} onDeleted={(m) => setDeleted(m)} onRestored={() => setDeleted(null)} />
        </Reveal>
      ) : user && meal.isLoading ? (
        <MealDetailSkeleton />
      ) : (
        <Screen>
          {!user ? (
            <Text variant="body" color="secondary">
              {t('nutrition:detail.signIn')}
            </Text>
          ) : meal.isError ? (
            <Card style={styles.center}>
              <Text variant="subheadline" align="center">
                {t('nutrition:detail.loadError')}
              </Text>
              <Button
                title={t('common:actions.retry')}
                variant="gray"
                size="medium"
                onPress={() => void meal.refetch()}
              />
            </Card>
          ) : (
            <Text variant="body" color="secondary">
              {t('nutrition:detail.notFound')}
            </Text>
          )}
        </Screen>
      )}
      <UndoToast />
    </View>
  );
}

function MealDetail({
  meal,
  onDeleted,
  onRestored,
}: {
  meal: MealWithItems;
  onDeleted: (meal: MealWithItems) => void;
  onRestored: () => void;
}) {
  const { t } = useTranslation(['nutrition', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const labels = useItemLabels();
  const targets = useCurrentTargets();
  const saved = useSavedFoods();
  const update = useUpdateMeal();
  const saveAsFood = useSaveMealAsFood();
  const repeat = useRepeatMeal();
  const removeRepeat = useDeleteMeal();
  const deleteMeal = useDeleteMealWithUndo();
  const show = useUndoToast((s) => s.show);

  const slot = asMealSlot(meal.meal_slot);
  const isToday = meal.local_date === localToday();
  const totals = nutrition.sumNutrients(meal.meal_items);
  const names = meal.meal_items.map((i) => i.name).join(', ');
  const fromAi = meal.source === 'photo' || meal.source === 'text';
  const sourceKey = (['photo', 'text', 'recent', 'barcode'] as const).find((s) => s === meal.source) ?? 'library';

  // Time: local state while stepping, saved after a short pause (one request per burst).
  const tz = deviceTimeZone();
  const storedMin = time.localMinutesOfDay(meal.eaten_at, tz);
  const [pendingMin, setPendingMin] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useRef<(() => void) | null>(null);
  // Leaving the screen right after a tap still saves the last value.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      flush.current?.();
    },
    [],
  );
  const minutes = pendingMin ?? storedMin;
  const changeTime = (next: number) => {
    setPendingMin(next);
    if (timer.current) clearTimeout(timer.current);
    const save = () => {
      timer.current = null;
      flush.current = null;
      update.mutate(
        { id: meal.id, patch: { eaten_at: time.zonedTimeToUtc(meal.local_date, next, tz).toISOString() } },
        { onSettled: () => setPendingMin(null) },
      );
    };
    flush.current = save;
    timer.current = setTimeout(save, SAVE_DELAY_MS);
  };

  const openMyFoods = () => router.push({ pathname: '/food/my-foods', params: { slot, date: meal.local_date } });

  const saveMine = () => {
    const name = defaultFoodName(meal);
    const existing = findSavedByName(saved.data ?? [], name);
    if (existing) {
      show({
        message: t('nutrition:detail.toastAlreadySaved', { name }),
        link: { label: t('nutrition:detail.view'), onPress: openMyFoods },
      });
      return;
    }
    saveAsFood.mutate(
      { meal, name },
      {
        onSuccess: () => {
          haptics.success();
          show({
            message: t('nutrition:detail.toastSaved', { name }),
            link: { label: t('nutrition:detail.view'), onPress: openMyFoods },
          });
        },
        onError: () => haptics.error(),
      },
    );
  };

  const repeatMeal = () =>
    repeat.mutate(
      { meal, slot },
      {
        onSuccess: (newId) => {
          haptics.success();
          show({
            message: t('nutrition:detail.toastRepeated'),
            onUndo: () => removeRepeat.mutateAsync(newId),
          });
        },
        onError: () => haptics.error(),
      },
    );

  const askDelete = async () => {
    const ok = await deleteMeal.run(meal, { onUndone: onRestored });
    if (ok) onDeleted(meal);
  };

  const error = update.isError || saveAsFood.isError || repeat.isError;

  return (
    <Screen
      title={t(`nutrition:meals.${slot}`)}
      eyebrow={t('nutrition:detail.eyebrow', {
        date: f.longDate(meal.local_date),
        source: t(`nutrition:sources.${sourceKey}`),
      })}
      bottomInset={spacing.xxxl + spacing.xl}>
      {meal.photo_path ? (
        <MealPhoto path={meal.photo_path} names={names} count={fromAi ? meal.meal_items.length : 0} />
      ) : null}

      <View style={styles.section}>
        <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
          {t('nutrition:detail.slot')}
        </Text>
        <SegmentedControl
          accessibilityLabel={t('nutrition:detail.slot')}
          value={slot}
          onChange={(v) => update.mutate({ id: meal.id, patch: { meal_slot: asMealSlot(v) } })}
          options={MEAL_SLOTS.map((s) => ({
            value: s,
            label: t(`nutrition:slotsShort.${s}`),
            accessibilityLabel: t(`nutrition:meals.${s}`),
          }))}
        />
        <GroupedList footer={t('nutrition:detail.savedLive')}>
          <ListRow
            title={t('nutrition:detail.time')}
            trailing={
              <Stepper
                value={minutes}
                onChange={changeTime}
                min={0}
                max={24 * 60 - TIME_STEP}
                step={TIME_STEP}
                format={(v) => time.formatTimeOfDay(v)}
                accessibilityLabel={t('nutrition:detail.time')}
                decrementLabel={t('nutrition:detail.earlier')}
                incrementLabel={t('nutrition:detail.later')}
              />
            }
          />
        </GroupedList>
      </View>

      <MealTotalsCard totals={totals} targets={targets.data?.current ?? null} targetsLoading={targets.isLoading} />

      <GroupedList
        header={meal.meal_items.length > 0 ? t('nutrition:detail.items', { count: meal.meal_items.length }) : undefined}
        footer={meal.meal_items.length === 0 ? t('nutrition:detail.noItems') : undefined}>
        {meal.meal_items.map((item) => {
          const badge = labels.badge(item);
          const portion = item.portion_text ?? '';
          const subtitle = [portion, badge].filter(Boolean).join(' · ');
          const extras = extrasLine(t, f, item);
          return (
            <ListRow
              key={item.id}
              title={item.name}
              subtitle={[subtitle, extras].filter(Boolean).join('\n') || undefined}
              value={t('nutrition:kcalValue', { kcal: f.num(item.kcal) })}
              accessibilityLabel={t('nutrition:detail.itemA11y', {
                name: item.name,
                portion: subtitle,
                kcal: f.num(item.kcal),
              })}
              onPress={() =>
                router.push({ pathname: '/food/edit-item', params: { mode: 'meal', mealId: meal.id, itemId: item.id } })
              }
            />
          );
        })}
        <ListRow
          icon="plus"
          iconColor={colors.icon.mint}
          title={t('nutrition:detail.addItem')}
          onPress={() => router.push({ pathname: '/food/my-foods', params: { slot, mealId: meal.id } })}
        />
      </GroupedList>

      {isToday ? (
        <GroupedList>
          <ListRow
            icon="person.2.fill"
            iconColor={colors.icon.blue}
            title={t('nutrition:detail.share')}
            subtitle={meal.is_shared ? t('nutrition:detail.shareOn') : t('nutrition:detail.shareOff')}
            trailing={
              <Switch
                value={meal.is_shared}
                onValueChange={(v) => update.mutate({ id: meal.id, patch: { is_shared: v } })}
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
          iconColor={colors.icon.orange}
          title={t('nutrition:detail.saveMine')}
          subtitle={t('nutrition:detail.saveMineHint')}
          disabled={saveAsFood.isPending || meal.meal_items.length === 0}
          onPress={saveMine}
          trailing={saveAsFood.isPending ? <ActivityIndicator color={colors.secondaryLabel} /> : undefined}
          chevron={false}
        />
        <ListRow
          icon="arrow.clockwise"
          iconColor={colors.icon.teal}
          title={t('nutrition:detail.repeat')}
          subtitle={t('nutrition:detail.repeatHint')}
          disabled={repeat.isPending || meal.meal_items.length === 0}
          onPress={repeatMeal}
          trailing={repeat.isPending ? <ActivityIndicator color={colors.secondaryLabel} /> : undefined}
          chevron={false}
        />
      </GroupedList>

      <GroupedList>
        <ListRow
          icon="trash"
          iconColor={colors.icon.red}
          title={t('nutrition:detail.delete')}
          destructive
          disabled={deleteMeal.isPending}
          onPress={() => void askDelete()}
          trailing={deleteMeal.isPending ? <ActivityIndicator color={colors.secondaryLabel} /> : undefined}
          chevron={false}
        />
      </GroupedList>

      {error ? (
        <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
          {t('nutrition:detail.saveError')}
        </Text>
      ) : null}
    </Screen>
  );
}

function MealPhoto({ path, names, count }: { path: string; names: string; count: number }) {
  const { t } = useTranslation('nutrition');
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const url = useMealPhotoUrl(path);
  // First the signed URL, then the picture itself: pulse until the image is on screen.
  const [shown, setShown] = useState(false);
  const waiting = url.isLoading || (!!url.data && !shown);
  return (
    <View
      style={[styles.photo, { backgroundColor: colors.surfaceNested }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('detail.photoA11y', { items: names })}>
      {waiting ? <Skeleton height={PHOTO_H} radius={0} style={StyleSheet.absoluteFill} /> : null}
      {url.data ? (
        <Image
          source={{ uri: url.data }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessible={false}
          transition={reduced ? 0 : motion.duration}
          onLoad={() => setShown(true)}
          onError={() => setShown(true)}
        />
      ) : url.isLoading ? null : (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <SymbolIcon name="fork.knife" size={28} color="tertiary" />
        </View>
      )}
      {count > 0 ? (
        <View style={styles.chip}>
          <Chip label={t('detail.aiItems', { count })} symbol="sparkles" selected />
        </View>
      ) : null}
    </View>
  );
}

/** Loading stand-in for `MealDetail` (cold open, e.g. from a link): same sections, static captions real. */
function MealDetailSkeleton() {
  const { t } = useTranslation('nutrition');
  return (
    <Screen bottomInset={spacing.xxxl + spacing.xl}>
      <SkeletonGroup style={styles.stack}>
        <View style={styles.titleBlock}>
          <SkeletonText variant="footnote" width="55%" />
          <SkeletonText variant="largeTitle" width="45%" />
        </View>
        <View style={styles.section}>
          <Text variant="footnote" color="secondary" style={styles.caption}>
            {t('detail.slot')}
          </Text>
          <Skeleton height={36} radius={10} />
          <GroupedList footer={t('detail.savedLive')}>
            <ListRow
              title={t('detail.time')}
              trailing={<Skeleton width={172} height={MIN_TOUCH} radius={radii.pill} />}
            />
          </GroupedList>
        </View>
        <MealTotalsCardSkeleton />
        <SkeletonRows rows={3} subtitle value header />
      </SkeletonGroup>
    </Screen>
  );
}

function DeletedPanel({ meal, onBack }: { meal: MealWithItems; onBack: () => void }) {
  const { t } = useTranslation('nutrition');
  const mealName = t(`mealsLower.${asMealSlot(meal.meal_slot)}`);
  return (
    <Screen>
      <Card style={styles.deleted}>
        <SymbolIcon name="trash" size={32} color="secondary" />
        <Text variant="title" align="center" accessibilityRole="header" accessibilityLiveRegion="polite">
          {t('detail.deletedTitle', { meal: mealName })}
        </Text>
        <Text variant="subheadline" color="secondary" align="center">
          {t('detail.deletedBody')}
        </Text>
        <Button title={t('detail.backToDiary')} onPress={onBack} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  section: { gap: spacing.sm },
  stack: { gap: SCREEN_GAP },
  // Same as Screen's title block.
  titleBlock: { gap: 2 },
  caption: { paddingHorizontal: spacing.lg },
  photo: { height: PHOTO_H, borderRadius: radii.inner + 6, overflow: 'hidden' },
  chip: { position: 'absolute', left: spacing.md, bottom: spacing.md },
  deleted: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl, marginTop: spacing.xxl },
});
