import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import {
  Card,
  FadeIn,
  LineIcon,
  MIN_TOUCH,
  SkeletonGroup,
  Skeleton,
  SkeletonText,
  SymbolIcon,
  Text,
  haptics,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

import { groupDayMeals, type MealLike, type MealSlot, type SlotSummary } from '../meals';

const SLOT_ICON: Record<MealSlot, SFSymbol> = {
  breakfast: 'sunrise.fill',
  lunch: 'fork.knife',
  dinner: 'moon.fill',
  snack: 'leaf.fill',
};

/**
 * "Bữa ăn" card on Today (PRG-05, canvas H1/H6): the selected day's meals at a glance – kcal share
 * bar and four slot tiles (kcal + the first dishes) – and a "Chi tiết" button that unfolds every
 * slot with its time, dishes, protein and kcal; dishes open the meal, "+" adds to that day.
 */
export function MealsCard({
  meals,
  loading,
  isToday,
  canWrite,
  onOpenMeal,
  onAdd,
  onOpenDiary,
  hideNumbers = false,
}: {
  meals: readonly MealLike[] | null | undefined;
  loading: boolean;
  /** Empty slots read "Chưa ăn" today, "Không ghi" on past days. */
  isToday: boolean;
  canWrite: boolean;
  onOpenMeal: (mealId: string) => void;
  onAdd: () => void;
  /** Opens Nhật ký on this day (canvas H1c): the diary left the tab bar for Cẩm nang. */
  onOpenDiary?: () => void;
  /** COA-10 "Ẩn số": kcal and grams show as dots; dishes and slots stay. */
  hideNumbers?: boolean;
}) {
  const { t } = useTranslation(['today', 'nutrition']);
  const { colors } = useTheme();
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const day = groupDayMeals(meals);

  const slotColor: Record<MealSlot, string> = {
    breakfast: colors.aura.gold,
    lunch: colors.data.fat,
    dinner: colors.data.sleep,
    snack: colors.data.fiber,
  };
  const kcal = (v: number) => (hideNumbers ? '•••' : f.num(v));
  const peek = (s: SlotSummary) =>
    s.items.length ? s.items.map((i) => i.name).join(', ') : isToday ? t('today:meals.notYet') : t('today:meals.notLogged');
  const toggle = () => {
    haptics.selection();
    setOpen((o) => !o);
  };

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text variant="title" accessibilityRole="header">
            {t('today:meals.title')}
          </Text>
          {loading ? null : (
            <Text variant="footnote" color="secondary">
              {t('today:meals.summary', { logged: day.loggedSlots, kcal: kcal(day.kcal) })}
            </Text>
          )}
        </View>
        {onOpenDiary ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('today:meals.diaryA11y')}
            onPress={() => {
              haptics.selection();
              onOpenDiary();
            }}
            style={({ pressed }) => [styles.toggle, { backgroundColor: colors.tintSoft, opacity: pressed ? 0.6 : 1 }]}>
            <SymbolIcon name="book" size={15} color="tint" weight="semibold" />
            <Text variant="subheadline" weight="600" color="tint">
              {t('today:meals.diary')}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? t('today:meals.collapseA11y') : t('today:meals.detailsA11y')}
          disabled={loading}
          onPress={toggle}
          style={({ pressed }) => [styles.toggle, { backgroundColor: colors.surfaceNested, opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="subheadline" weight="600">
            {open ? t('today:meals.collapse') : t('today:meals.details')}
          </Text>
          <SymbolIcon name={open ? 'chevron.up' : 'chevron.down'} size={13} color="label" weight="semibold" />
        </Pressable>
      </View>

      {loading ? (
        <SkeletonGroup style={styles.gap}>
          <Skeleton height={8} radius={4} />
          <Skeleton height={96} radius={14} />
          <SkeletonText variant="footnote" width={160} />
        </SkeletonGroup>
      ) : (
        <>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={
              day.kcal > 0
                ? t('today:meals.barA11y', {
                    parts: day.slots
                      .filter((s) => s.kcal > 0)
                      .map((s) => `${t(`nutrition:slotsShort.${s.slot}`)} ${Math.round(s.share * 100)}%`)
                      .join(', '),
                  })
                : t('today:meals.barEmptyA11y')
            }
            style={styles.bar}>
            {day.kcal > 0 ? (
              day.slots
                .filter((s) => s.kcal > 0)
                .map((s) => <View key={s.slot} style={[styles.barPart, { flex: s.share, backgroundColor: slotColor[s.slot] }]} />)
            ) : (
              <View style={[styles.barPart, { flex: 1, backgroundColor: colors.surfaceNested }]} />
            )}
          </View>

          {!open ? (
            <View style={styles.tiles}>
              {day.slots.map((s) => (
                <Pressable
                  key={s.slot}
                  accessibilityRole="button"
                  accessibilityLabel={t('today:meals.tileA11y', {
                    slot: t(`nutrition:meals.${s.slot}`),
                    value: s.items.length ? `${kcal(s.kcal)} kcal, ${peek(s)}` : peek(s),
                  })}
                  onPress={toggle}
                  style={({ pressed }) => [styles.tile, { backgroundColor: colors.surfaceNested, opacity: pressed ? 0.7 : 1 }]}>
                  <View style={styles.tileHead}>
                    <LineIcon name={SLOT_ICON[s.slot]} size={16} color={slotColor[s.slot]} />
                    <Text variant="footnote" weight="600" color={slotColor[s.slot]} numberOfLines={1}>
                      {t(`nutrition:slotsShort.${s.slot}`)}
                    </Text>
                  </View>
                  <Text variant="headline" color={s.items.length ? 'label' : 'tertiary'} style={styles.tabular}>
                    {s.items.length ? kcal(s.kcal) : '–'}
                  </Text>
                  <Text variant="caption" color="secondary" numberOfLines={2}>
                    {peek(s)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <FadeIn>
              <View style={styles.list}>
                {day.slots.map((s) => (
                  <View key={s.slot} style={[styles.slot, { backgroundColor: colors.surfaceNested }]}>
                    <View style={styles.slotHead}>
                      <LineIcon name={SLOT_ICON[s.slot]} size={20} color={slotColor[s.slot]} />
                      <View style={styles.flex}>
                        <Text variant="headline">{t(`nutrition:meals.${s.slot}`)}</Text>
                        <Text variant="caption" color="secondary">
                          {s.items.length
                            ? t('today:meals.slotMeta', {
                                time: s.firstAt ? f.clock(s.firstAt) : '',
                                count: s.items.length,
                                protein: kcal(s.proteinG),
                              })
                            : peek(s)}
                        </Text>
                      </View>
                      <Text variant="headline" color={s.items.length ? 'label' : 'tertiary'} style={styles.tabular}>
                        {s.items.length ? kcal(s.kcal) : '–'}
                      </Text>
                      {canWrite ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('today:meals.addA11y', { slot: t(`nutrition:mealsLower.${s.slot}`) })}
                          onPress={onAdd}
                          hitSlop={4}
                          style={({ pressed }) => [styles.add, { opacity: pressed ? 0.5 : 1 }]}>
                          <SymbolIcon name="plus" size={18} color="tint" weight="semibold" />
                        </Pressable>
                      ) : null}
                    </View>
                    {s.items.map((it) => (
                      <Pressable
                        key={it.id}
                        accessibilityRole="link"
                        accessibilityLabel={t('today:meals.itemA11y', { name: it.name, kcal: kcal(it.kcal), protein: kcal(it.proteinG) })}
                        onPress={() => onOpenMeal(it.mealId)}
                        style={({ pressed }) => [styles.item, { borderTopColor: colors.separator, opacity: pressed ? 0.6 : 1 }]}>
                        <View style={styles.flex}>
                          <Text variant="subheadline" numberOfLines={1}>
                            {it.name}
                          </Text>
                          <Text variant="caption" color="secondary" numberOfLines={1}>
                            {it.portion
                              ? t('today:meals.itemMeta', { portion: it.portion, protein: kcal(it.proteinG) })
                              : t('today:meals.itemProtein', { protein: kcal(it.proteinG) })}
                          </Text>
                        </View>
                        <Text variant="subheadline" color="secondary" style={styles.tabular}>
                          {kcal(it.kcal)}
                        </Text>
                      </Pressable>
                    ))}
                    {!s.items.length && canWrite ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={onAdd}
                        style={({ pressed }) => [styles.item, { borderTopColor: colors.separator, opacity: pressed ? 0.6 : 1 }]}>
                        <Text variant="subheadline" color="tint" weight="600">
                          {isToday
                            ? t('today:meals.addSlot', { slot: t(`nutrition:mealsLower.${s.slot}`) })
                            : t('today:meals.backfillSlot', { slot: t(`nutrition:mealsLower.${s.slot}`) })}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))}
              </View>
            </FadeIn>
          )}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: spacing.sm },
  toggle: {
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.md,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bar: { flexDirection: 'row', gap: 3, height: 8 },
  barPart: { minWidth: 6, borderRadius: 4 },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, minWidth: 0, minHeight: 96, borderRadius: 14, padding: spacing.sm, gap: 4 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tabular: { fontVariant: ['tabular-nums'] },
  list: { gap: spacing.sm },
  slot: { borderRadius: 16, paddingLeft: spacing.md, paddingRight: spacing.xs, paddingVertical: spacing.xs },
  slotHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52 },
  add: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH,
    paddingVertical: spacing.xs,
    paddingLeft: 28,
    paddingRight: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
