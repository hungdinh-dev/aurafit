import { nutrition, time } from '@aurafit/core';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { useCoachSettings } from '@/features/coach/api';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { useHideNumbers } from '@/features/rest/api';
import { asMealSlot } from '@/features/nutrition/analysis';
import { useFreeDays, weekOf } from '@/features/nutrition/api';
import { FoodThumb } from '@/features/nutrition/components/FoodThumb';
import { MealRow } from '@/features/nutrition/components/MealRow';
import { mainItemOf } from '@/features/nutrition/foodVisual';
import { builtinFoodIdOf } from '@/features/nutrition/itemEdit';
import { UndoToast } from '@/features/nutrition/components/UndoToast';
import { useDayNutrition } from '@/features/nutrition/useDayNutrition';
import { useDeleteMealWithUndo } from '@/features/nutrition/useMealActions';
import { useAuth } from '@/lib/auth';
import {
  Card,
  FadeIn,
  GroupedList,
  ListRow,
  ProgressBar,
  Screen,
  Skeleton,
  SkeletonGroup,
  SkeletonRows,
  SkeletonText,
  Text,
  haptics,
  spacing,
  useTheme,
} from '@/ui';

/** Calendar date YYYY-MM-DD from a route param, or null. */
function asDate(value: string | string[] | undefined): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/**
 * Nhật ký (NUT-08, NUT-09): week strip, day total, meals, free-day entry.
 * Since 12/2026 (canvas H1c → 2b) it is a page opened from the "Nhật ký" button on Today's meals card,
 * on the day being viewed (`?date=YYYY-MM-DD`); its tab slot went to Cẩm nang.
 */
export default function DiaryScreen() {
  const { t } = useTranslation(['nutrition', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const hide = useHideNumbers();
  const { user } = useAuth();
  const today = localToday();
  const params = useLocalSearchParams<{ date?: string }>();
  const start = asDate(params.date);
  const [selected, setSelected] = useState(start && time.compareDates(start, today) <= 0 ? start : today);
  const week = weekOf(selected);
  const day = useDayNutrition(selected);
  const settings = useCoachSettings();
  const freeDays = useFreeDays(week.start, week.end);
  const deleteMeal = useDeleteMealWithUndo();
  const insets = useSafeAreaInsets();
  // No tab bar on this page: the undo toast sits just above the home indicator.
  const toastBottom = insets.bottom + spacing.md;

  const target = day.targets?.kcal ?? null;
  const eaten = day.consumed.kcal;
  const left = target != null ? target - eaten : null;
  const allowance = settings.data?.free_days_per_week ?? 1;
  const usedFree = (freeDays.data ?? []).length;
  const todayIsFree = (freeDays.data ?? []).some((d) => d.local_date === today);
  const quoteKcal = target ? nutrition.estimateFreeDayExtraKcal({ dailyTargetKcal: target }) : null;
  const future = time.compareDates(selected, today) > 0;
  const freeDayLoading = freeDays.isLoading || settings.isLoading;

  return (
    <View style={styles.fill}>
      <BackHeader />
      <Screen title={t('nutrition:diary.title')}>
        <View style={styles.week} accessibilityRole="tablist">
          {week.dates.map((date) => {
            const on = date === selected;
            const isFuture = time.compareDates(date, today) > 0;
            const weekday = t(`nutrition:weekdays.${time.isoWeekday(date)}`);
            const dayNum = Number(date.slice(8, 10));
            return (
              <Pressable
                key={date}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t('nutrition:diary.dayA11y', { weekday, day: dayNum })}
                onPress={() => {
                  haptics.selection();
                  setSelected(date);
                }}
                style={[styles.day, on ? { backgroundColor: colors.tint } : null]}>
                <Text variant="caption" color={on ? 'onTint' : 'secondary'}>
                  {weekday}
                </Text>
                <Text variant="headline" color={on ? 'onTint' : isFuture ? 'tertiary' : 'label'}>
                  {dayNum}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {hide.hideNumbers ? null : (
        <Card style={styles.stack}>
          {day.isLoading ? (
            <SkeletonGroup style={styles.stack}>
              <View style={styles.summary}>
                <SkeletonText variant="headline" width={170} />
                <SkeletonText variant="subheadline" width={90} />
              </View>
              <Skeleton height={6} radius={3} />
            </SkeletonGroup>
          ) : (
            <FadeIn style={styles.stack}>
              <View style={styles.summary}>
                <Text variant="headline">
                  {target != null
                    ? t('nutrition:diary.summary', { eaten: f.num(eaten), target: f.num(target) })
                    : t('nutrition:diary.eatenOnly', { eaten: f.num(eaten) })}
                </Text>
                {left != null ? (
                  <Text variant="subheadline" color={left < 0 ? 'warning' : 'tint'} weight="600">
                    {left < 0
                      ? t('nutrition:diary.over', { kcal: f.num(-left) })
                      : t('nutrition:diary.left', { kcal: f.num(left) })}
                  </Text>
                ) : null}
              </View>
              <ProgressBar
                progress={target ? eaten / target : 0}
                color={left != null && left < 0 ? colors.warning : colors.tint}
                height={6}
                accessibilityLabel={t('nutrition:diary.summary', { eaten: f.num(eaten), target: f.num(target ?? 0) })}
              />
            </FadeIn>
          )}
        </Card>
        )}

        {/* Section caption drawn here (GroupedList's own style), so it stays put while the rows load. */}
        <View style={styles.section}>
          <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
            {t('nutrition:diary.meals')}
          </Text>
          {day.isLoading ? (
            <SkeletonRows rows={3} subtitle value />
          ) : (
            <FadeIn>
              <GroupedList
                footer={
                  future
                    ? t('nutrition:diary.future')
                    : (day.meals ?? []).length === 0
                      ? t('nutrition:diary.empty')
                      : undefined
                }>
                {(day.meals ?? []).map((meal) => {
                  const kcal = meal.meal_items.reduce((s, i) => s + i.kcal, 0);
                  const names =
                    meal.meal_items.map((i) => i.name).join(', ') || t(`nutrition:meals.${asMealSlot(meal.meal_slot)}`);
                  const main = mainItemOf(meal.meal_items);
                  return (
                    <MealRow
                      key={meal.id}
                      title={names}
                      thumb={
                        <FoodThumb
                          name={main?.name ?? names}
                          builtinId={main ? builtinFoodIdOf(main.clarifications) : null}
                          photoPath={meal.photo_path}
                          size={44}
                        />
                      }
                      subtitle={t('nutrition:diary.mealMeta', {
                        time: f.clock(meal.eaten_at),
                        source: t(`nutrition:sources.${sourceKey(meal.source)}`),
                      })}
                      value={hide.hideNumbers ? '•••' : t('nutrition:kcalValue', { kcal: f.num(kcal) })}
                      onPress={() => router.push({ pathname: '/diary/slot', params: { date: meal.local_date, slot: asMealSlot(meal.meal_slot) } })}
                      openHint={t('nutrition:diary.openHint')}
                      onDelete={
                        user
                          ? () => void deleteMeal.run(meal)
                          : undefined
                      }
                      deleting={deleteMeal.deletingId === meal.id}
                      deleteLabel={t('common:actions.delete')}
                      deleteA11yLabel={t('nutrition:diary.deleteA11y', { name: names })}
                    />
                  );
                })}
                {!future && user ? (
                  <ListRow
                    icon="plus"
                    iconColor={colors.icon.mint}
                    title={t('nutrition:diary.addMeal')}
                    onPress={() => router.push({ pathname: '/food/add', params: { date: selected } })}
                  />
                ) : null}
              </GroupedList>
            </FadeIn>
          )}
        </View>

        <GroupedList>
          <ListRow
            icon="party.popper.fill"
            iconColor={colors.icon.pink}
            title={t('nutrition:diary.freeDay')}
            subtitle={
              todayIsFree
                ? t('nutrition:diary.freeDayToday')
                : quoteKcal
                  ? t('nutrition:diary.freeDayHint', { kcal: f.num(quoteKcal) })
                  : undefined
            }
            value={freeDayLoading ? undefined : t('nutrition:diary.freeDayUsed', { used: usedFree, allowance })}
            // Value placeholder sits in `trailing`, so keep the chevron explicitly.
            trailing={freeDayLoading ? <SkeletonText variant="subheadline" width={56} /> : undefined}
            chevron
            onPress={() => router.push('/diary/free-day')}
          />
          <ListRow
            icon="heart.fill"
            iconColor={colors.icon.red}
            title={t('nutrition:heart.title')}
            subtitle={t('nutrition:heart.entry')}
            chevron
            onPress={() => router.push('/food/heart' as Href)}
          />
        </GroupedList>
      </Screen>
      <UndoToast bottom={toastBottom} />
    </View>
  );
}

function sourceKey(source: string): 'photo' | 'text' | 'library' | 'recent' | 'barcode' {
  return source === 'photo' || source === 'text' || source === 'recent' || source === 'barcode' ? source : 'library';
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { width: 44, minHeight: 58, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 2 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  stack: { gap: spacing.sm },
  /** GroupedList section + caption metrics (src/ui/GroupedList.tsx). */
  section: { gap: 6 },
  caption: { paddingHorizontal: spacing.lg },
});
