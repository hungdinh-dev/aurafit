import { nutrition, time } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import {
  sortItems,
  useMarkEaten,
  useMealPlan,
  usePlanTargets,
  useSavePlan,
  useUnmarkEaten,
  useUpdatePlanItem,
  weekStartOf,
  type MealPlanItem,
} from '@/features/mealplan/api';
import { IconToggle, MacroStat, SwapSheet } from '@/features/mealplan/components';
import { WEEKDAY_KEYS, dishName, pctText, refName, servingsText } from '@/features/mealplan/format';
import { UndoToast } from '@/features/nutrition/components/UndoToast';
import { useUndoToast } from '@/features/nutrition/undo';
import { ACTION_BAR_HEIGHT, ActionBar, Note } from '@/features/tools/components';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useLanguage } from '@/i18n';
import {
  Button,
  Card,
  FadeIn,
  GlassButton,
  MIN_TOUCH,
  ProgressBar,
  Screen,
  SkeletonCard,
  SkeletonText,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const NO_ITEMS: MealPlanItem[] = [];

/** Monday of the route's `week` when it is a valid date, else this week. */
function resolveWeek(raw: unknown): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return typeof v === 'string' && time.isValidLocalDate(v) ? time.startOfWeek(v) : weekStartOf();
}

/** Thực đơn tuần – MealPlanWeek design (screen 48 · PLN-02). */
export default function MealPlanWeekScreen() {
  const { t } = useTranslation(['mealplan', 'common']);
  const [lang] = useLanguage();
  const { colors } = useTheme();
  const fmt = useFormat();
  const params = useLocalSearchParams<{ week?: string }>();
  const weekStart = resolveWeek(params.week);
  const today = localToday();
  const dates = nutrition.planWeekDates(weekStart);
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked && dates.includes(picked) ? picked : dates.includes(today) ? today : dates[0]!;
  useDocumentTitle(`${t('week.title')} · ${t('common:appName')}`);

  const plan = useMealPlan(weekStart);
  const { targets, isLoading: targetsLoading } = usePlanTargets();
  const update = useUpdatePlanItem(weekStart);
  const save = useSavePlan();
  const markEaten = useMarkEaten();
  const unmark = useUnmarkEaten();
  const showToast = useUndoToast((s) => s.show);
  const [swapId, setSwapId] = useState<string | null>(null);

  const data = plan.data ?? null;
  const settings = data?.settings ?? nutrition.DEFAULT_MEAL_PLAN_SETTINGS;
  const items = data?.items ?? NO_ITEMS;
  const dayItems = sortItems(items.filter((it) => it.date === day));
  const notes = nutrition.leftoverNotes(items);
  const noteOf = (it: MealPlanItem) => notes.get(items.indexOf(it)) ?? null;

  const weekRange = `${fmt.dayMonth(dates[0]!)} – ${fmt.dayMonth(dates[6]!)}`;
  const dayLabel = fmt.longDate(day);
  const canLog = day <= today;

  const goWeek = (delta: number) => router.setParams({ week: time.addDays(weekStart, 7 * delta) });

  const eat = async (list: MealPlanItem[], slot: nutrition.MealSlot) => {
    const lines = list.map((it) => ({ item: it, name: refName(it.ref, lang), portionText: servingsText(it.ref, it.servings, t, lang) }));
    const kcal = nutrition.planTotals(list).kcal;
    try {
      await markEaten.mutateAsync({ date: day, slot, lines });
      haptics.success();
      // The undo needs the new links: read them back from the refreshed plan.
      const ids = list.map((it) => it.id);
      showToast({
        message:
          list.length === 1
            ? t('toast.eatenOne', { name: lines[0]!.name, kcal })
            : t('toast.eatenMeal', { slot: t(`slots.${slot}`), kcal }),
        onUndo: async () => {
          const fresh = await plan.refetch();
          const linked = (fresh.data?.items ?? []).filter((it) => ids.includes(it.id) && it.eatenMealId);
          await unmark.mutateAsync(linked);
        },
      });
    } catch (e) {
      haptics.error();
      void dialog.notify({ title: t('errors.eatTitle'), message: (e as Error).message === 'future_day' ? t('errors.future') : t('errors.generic') });
    }
  };

  const uneat = async (it: MealPlanItem) => {
    try {
      await unmark.mutateAsync([it]);
      haptics.success();
      showToast({ message: t('toast.uneaten', { name: refName(it.ref, lang) }) });
    } catch {
      haptics.error();
      void dialog.notify({ title: t('errors.generic') });
    }
  };

  const regenerate = async () => {
    if (!targets) return;
    const left = dayItems.filter((it) => !it.locked && !it.eaten).length;
    if (left === 0) {
      showToast({ message: t('toast.nothingToRegen') });
      return;
    }
    try {
      const res = await save.mutateAsync({ weekStart, settings, targets, dates: [day] });
      haptics.success();
      showToast({ message: t('toast.regen', { day: dayLabel, count: res.changed, kept: res.kept }) });
    } catch {
      haptics.error();
      void dialog.notify({ title: t('errors.generic') });
    }
  };

  // ------------------------------------------------------------------------------------------

  if (plan.isLoading || targetsLoading) {
    return (
      <>
        <BackHeader />
        <Screen title={t('week.title')}>
          <SkeletonText variant="subheadline" width="60%" />
          <SkeletonCard style={styles.skeleton}>
            <SkeletonText variant="title" width="40%" />
            <SkeletonText variant="subheadline" lines={2} />
          </SkeletonCard>
          <SkeletonCard style={styles.skeleton}>
            <SkeletonText variant="headline" width="30%" />
            <SkeletonText variant="subheadline" lines={3} />
          </SkeletonCard>
        </Screen>
      </>
    );
  }

  const headerRight = (
    <View style={styles.headerButtons}>
      <GlassButton symbol="book" accessibilityLabel={t('week.recipes')} onPress={() => router.push('/recipes' as Href)} />
      <GlassButton
        symbol="slider.horizontal.3"
        accessibilityLabel={t('week.settings')}
        onPress={() => router.push({ pathname: '/meal-plan/setup', params: { week: weekStart } })}
      />
    </View>
  );

  const weekNav = (
    <View style={styles.weekNav}>
      <GlassButton symbol="chevron.left" size={36} accessibilityLabel={t('week.prevWeek')} onPress={() => goWeek(-1)} />
      <Text variant="subheadline" color="secondary" style={styles.flexCenter} accessibilityRole="header">
        {data
          ? t('week.subtitle', { range: weekRange, style: t(`styles.${settings.style}.name`), count: settings.mains + settings.snacks })
          : t('week.subtitleEmpty', { range: weekRange })}
      </Text>
      <GlassButton symbol="chevron.right" size={36} accessibilityLabel={t('week.nextWeek')} onPress={() => goWeek(1)} />
    </View>
  );

  if (!targets) {
    return (
      <>
        <BackHeader />
        <Screen title={t('week.title')} headerRight={headerRight}>
          <Note text={t('week.noTargets')} tone="warning" />
          <Button title={t('week.setTargets')} variant="tinted" onPress={() => router.push('/plan/details')} />
        </Screen>
      </>
    );
  }

  if (!data) {
    return (
      <>
        <BackHeader />
        <Screen title={t('week.title')} headerRight={headerRight}>
          {weekNav}
          <FadeIn>
            <Card style={styles.empty}>
              <SymbolIcon name="fork.knife" size={32} color={colors.tintText} />
              <Text variant="title" align="center">
                {t('week.emptyTitle')}
              </Text>
              <Text variant="subheadline" color="secondary" align="center">
                {t('week.emptyBody', { kcal: fmt.num(targets.kcal) })}
              </Text>
              <Button title={t('week.create')} onPress={() => router.push({ pathname: '/meal-plan/setup', params: { week: weekStart } })} />
              <Button title={t('week.browseRecipes')} variant="plain" onPress={() => router.push('/recipes' as Href)} />
            </Card>
          </FadeIn>
          {plan.isError ? <Note text={t('errors.load')} tone="warning" /> : null}
        </Screen>
      </>
    );
  }

  const totals = nutrition.planTotals(dayItems);
  const status = nutrition.planDayStatus(totals, targets);
  const eatenKcal = nutrition.planTotals(dayItems.filter((it) => it.eaten)).kcal;
  const split = nutrition.mealSplit(settings);
  const swapIndex = swapId ? dayItems.findIndex((it) => it.id === swapId) : -1;

  return (
    <>
      <BackHeader />
      <Screen title={t('week.title')} headerRight={headerRight} bottomInset={ACTION_BAR_HEIGHT}>
        {weekNav}

        <View style={styles.days} accessibilityRole="tablist" accessibilityLabel={t('week.daysA11y')}>
          {dates.map((d, i) => {
            const on = d === day;
            const isToday = d === today;
            return (
              <Pressable
                key={d}
                accessibilityRole="tab"
                aria-selected={on}
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${fmt.longDate(d)}${isToday ? `, ${t('week.today')}` : ''}`}
                onPress={() => {
                  haptics.selection();
                  setPicked(d);
                }}
                style={({ pressed }) => [styles.dayChip, on && { backgroundColor: colors.tint }, pressed && { opacity: 0.7 }]}>
                <Text variant="caption" weight={isToday ? '700' : '500'} color={on ? 'onTint' : isToday ? 'tint' : 'secondary'}>
                  {t(WEEKDAY_KEYS[i]!)}
                </Text>
                <Text variant="headline" color={on ? 'onTint' : isToday ? 'tint' : 'label'}>
                  {Number(d.slice(8))}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Card style={styles.totals} accessible={false}>
          <View style={styles.rowBetween}>
            <Text variant="footnote" color="secondary">
              {day === today ? t('day.titleToday', { day: dayLabel }) : dayLabel}
            </Text>
            <Text variant="footnote" weight="600" color={status.ok ? 'tint' : 'warning'}>
              {t(status.ok ? 'day.within' : 'day.outside')}
            </Text>
          </View>
          <View style={styles.kcalRow} accessible accessibilityLabel={t('day.kcalA11y', { kcal: totals.kcal, target: targets.kcal, dev: pctText(status.kcalDev, lang) })}>
            <Text variant="metricLarge">{fmt.num(totals.kcal)}</Text>
            <Text variant="subheadline" color="secondary">
              {t('day.ofTarget', { target: fmt.num(targets.kcal) })}
            </Text>
            <Text variant="subheadline" color={status.kcalOk ? 'secondary' : 'warning'} style={styles.pushRight}>
              {pctText(status.kcalDev, lang)}
            </Text>
          </View>
          <View>
            <ProgressBar progress={totals.kcal / targets.kcal} color={colors.fill} height={6} />
            <ProgressBar progress={eatenKcal / targets.kcal} height={6} style={styles.overlay} accessibilityLabel={t('day.eatenA11y', { kcal: eatenKcal })} />
          </View>
          <Text variant="caption" color="secondary">
            {eatenKcal > 0
              ? t('day.eaten', { eaten: fmt.num(eatenKcal), left: fmt.num(Math.max(0, totals.kcal - eatenKcal)) })
              : t('day.noneEaten', { kcal: fmt.num(totals.kcal) })}
          </Text>
          <View style={styles.macros}>
            <MacroStat label={t('macros.protein')} value={totals.protein_g} target={targets.protein_g} ok={status.proteinOk} color={colors.data.protein} />
            <MacroStat label={t('macros.carb')} value={totals.carb_g} target={targets.carb_g} ok={status.carbOk} color={colors.data.carb} />
            <MacroStat label={t('macros.fat')} value={totals.fat_g} target={targets.fat_g} ok={status.fatOk} color={colors.data.fat} />
          </View>
        </Card>

        <Text variant="caption" color="secondary">
          {canLog ? t('week.legend') : t('week.legendFuture')}
        </Text>

        {nutrition.PLAN_SLOTS.map((slot) => {
          const meal = dayItems.filter((it) => it.slot === slot);
          if (meal.length === 0) return null;
          const mealTotals = nutrition.planTotals(meal);
          const uneaten = meal.filter((it) => !it.eaten);
          const lunchOut = slot === 'lunch' && meal.some((it) => nutrition.planDish(it.ref)?.eatOut);
          const tag =
            slot === 'lunch' ? t(lunchOut ? 'meal.out' : 'meal.home') : slot === 'dinner' && settings.people > 1 ? t('meal.family', { count: settings.people }) : null;
          const share = split[slot];
          return (
            <View key={slot} style={styles.meal} accessibilityLabel={t(`slots.${slot}`)}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <View style={styles.mealTitle}>
                    <Text variant="headline" accessibilityRole="header">
                      {t(`slots.${slot}`)}
                    </Text>
                    {tag ? (
                      <View style={[styles.tag, { backgroundColor: colors.fill }]}>
                        <Text variant="caption" color="secondary">
                          {tag}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text variant="caption" color="secondary">
                    {slot === 'dinner' && settings.people > 1
                      ? t('meal.sumMine', { kcal: fmt.num(mealTotals.kcal), protein: Math.round(mealTotals.protein_g) })
                      : share != null
                        ? t('meal.sum', { kcal: fmt.num(mealTotals.kcal), protein: Math.round(mealTotals.protein_g), target: fmt.num(Math.round((targets.kcal * share) / 5) * 5) })
                        : t('meal.sumPlain', { kcal: fmt.num(mealTotals.kcal), protein: Math.round(mealTotals.protein_g) })}
                  </Text>
                </View>
                {canLog && uneaten.length > 0 ? (
                  <Button
                    title={t('meal.logAll')}
                    size="small"
                    variant="tinted"
                    accessibilityLabel={t('meal.logAllA11y', { slot: t(`slots.${slot}`) })}
                    disabled={markEaten.isPending}
                    onPress={() => void eat(uneaten, slot)}
                  />
                ) : canLog ? (
                  <Text variant="caption" color="tint">
                    {t('meal.logged')}
                  </Text>
                ) : null}
              </View>
              <Card padding={0}>
                {meal.map((it, i) => {
                  const dish = nutrition.planDish(it.ref);
                  const n = nutrition.planItemNutrients(it);
                  const name = dish ? dishName(dish, lang) : it.ref.id;
                  const note = noteOf(it);
                  const meta = [
                    servingsText(it.ref, it.servings, t, lang),
                    t('units.kcal', { value: n.kcal }),
                    t('units.protein', { value: Math.round(n.protein_g) }),
                    it.eaten ? t('item.logged') : it.locked ? t('item.locked') : null,
                  ].filter(Boolean);
                  return (
                    <View key={it.id} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }]}>
                      <View style={styles.flex}>
                        <Text variant="subheadline" weight="600" color={it.eaten ? 'secondary' : 'label'}>
                          {name}
                        </Text>
                        <Text variant="caption" color="secondary">
                          {meta.join(' · ')}
                        </Text>
                        {note ? (
                          <Text variant="caption" color="tint">
                            {t(`item.${note}`)}
                          </Text>
                        ) : null}
                      </View>
                      {!it.eaten ? (
                        <>
                          <IconToggle symbol="arrow.triangle.2.circlepath" label={t('item.swapA11y', { name })} onPress={() => setSwapId(it.id)} />
                          <IconToggle
                            symbol="lock.fill"
                            selected={!!it.locked}
                            label={t(it.locked ? 'item.unlockA11y' : 'item.lockA11y', { name })}
                            onPress={() => update.mutate({ id: it.id, patch: { locked: !it.locked } })}
                          />
                        </>
                      ) : null}
                      {canLog ? (
                        <IconToggle
                          symbol={it.eaten ? 'checkmark.circle.fill' : 'circle'}
                          selected={!!it.eaten}
                          color={it.eaten ? colors.tintText : colors.tertiaryLabel}
                          label={t(it.eaten ? 'item.uneatA11y' : 'item.eatA11y', { name })}
                          disabled={markEaten.isPending || unmark.isPending}
                          onPress={() => void (it.eaten ? uneat(it) : eat([it], slot))}
                        />
                      ) : null}
                    </View>
                  );
                })}
              </Card>
            </View>
          );
        })}

        {dayItems.length === 0 ? <Note text={t('week.dayEmpty')} /> : null}
        <Text variant="caption" color="secondary">
          {t('week.disclaimer')}
        </Text>
      </Screen>

      <ActionBar caption={t('week.barCaption', { day: fmt.dayMonth(day) })} value={t('units.kcal', { value: fmt.num(totals.kcal) })}>
        <View style={styles.barButtons}>
          <Button
            title={t('week.regen')}
            accessibilityLabel={t('week.regenA11y')}
            variant="gray"
            size="medium"
            loading={save.isPending}
            disabled={save.isPending}
            onPress={() => void regenerate()}
          />
          <Button
            title={t('week.grocery')}
            size="medium"
            symbol="checklist"
            onPress={() => router.push({ pathname: '/meal-plan/grocery', params: { week: weekStart } })}
          />
        </View>
      </ActionBar>

      {swapIndex >= 0 ? (
        <SwapSheet
          visible
          onClose={() => setSwapId(null)}
          dayItems={dayItems}
          index={swapIndex}
          dayLabel={dayLabel}
          targets={targets}
          settings={settings}
          busy={update.isPending}
          onSwap={(c) => {
            const it = dayItems[swapIndex]!;
            update.mutate(
              { id: it.id, patch: { ref: c.dish.ref, servings: c.servings } },
              {
                onSuccess: () => {
                  haptics.success();
                  showToast({ message: t('toast.swapped', { name: dishName(c.dish, lang) }) });
                },
                onError: () => void dialog.notify({ title: t('errors.generic') }),
              },
            );
            setSwapId(null);
          }}
        />
      ) : null}
      <UndoToast bottom={ACTION_BAR_HEIGHT + spacing.sm} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexCenter: { flex: 1, textAlign: 'center' },
  pushRight: { marginLeft: 'auto' },
  skeleton: { gap: spacing.sm, padding: spacing.lg },
  headerButtons: { flexDirection: 'row', gap: spacing.xs },
  weekNav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  empty: { alignItems: 'center', gap: spacing.md, padding: spacing.xl },
  days: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xxs },
  dayChip: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radii.inner, minHeight: MIN_TOUCH },
  totals: { gap: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  kcalRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  overlay: { position: 'absolute', left: 0, right: 0, top: 0 },
  macros: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  meal: { gap: spacing.sm },
  mealTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tag: { borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs, paddingLeft: spacing.lg, paddingRight: spacing.xs, paddingVertical: spacing.sm, minHeight: 56 },
  barButtons: { flexDirection: 'row', gap: spacing.sm },
});
