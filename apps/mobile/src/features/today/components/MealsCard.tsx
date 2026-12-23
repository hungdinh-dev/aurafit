import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import {
  Card,
  FadeIn,
  dialog,
  LineIcon,
  MIN_TOUCH,
  SkeletonGroup,
  Skeleton,
  SkeletonText,
  SymbolIcon,
  SwipeRow,
  Text,
  haptics,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

import { MEAL_SLOTS, groupDayMeals, slotAtY, type MealLike, type MealSlot, type SlotItem, type SlotSummary } from '../meals';
import { DragHandle } from './DragHandle';

/** Height of the floating copy of a dragged item. */
const GHOST_HEIGHT = 56;

type Drag = { item: SlotItem; from: MealSlot; over: MealSlot | null };

const SLOT_ICON: Record<MealSlot, SFSymbol> = {
  breakfast: 'sunrise.fill',
  lunch: 'fork.knife',
  dinner: 'moon.fill',
  snack: 'leaf.fill',
};

/**
 * "Bữa ăn" card on Today (PRG-05, canvas H1/H6): the selected day's meals at a glance – kcal share
 * bar and four slot tiles (kcal + the first dishes) – and a "Chi tiết" button that unfolds every
 * slot with its time, dishes, protein and kcal. The slot name and every dish open the whole slot
 * (NUT-25), "+" adds to that slot, a swipe to the left uncovers "Xoá" (`onDeleteItem` asks first).
 * Unfolded, each dish has a grip: drag it onto another slot (or tap it and pick one) to move it
 * there – `onMoveItem` asks to confirm first (NUT-22, canvas H6b / H6c).
 */
export function MealsCard({
  meals,
  loading,
  isToday,
  canWrite,
  onOpenSlot,
  onAdd,
  onOpenDiary,
  onMoveItem,
  onDeleteItem,
  hideNumbers = false,
}: {
  meals: readonly MealLike[] | null | undefined;
  loading: boolean;
  /** Empty slots read "Chưa ăn" today, "Không ghi" on past days. */
  isToday: boolean;
  canWrite: boolean;
  /** Opens the page with everything logged in the slot. */
  onOpenSlot: (slot: MealSlot) => void;
  onAdd: (slot: MealSlot) => void;
  /** Opens Nhật ký on this day (canvas H1c): the diary left the tab bar for Cẩm nang. */
  onOpenDiary?: () => void;
  /** Moves a dish to another slot of the day (confirms first). No grips without it. */
  onMoveItem?: (itemId: string, toSlot: MealSlot) => void;
  /** Deletes a dish (confirms first); settles once the question is answered. No swipe without it. */
  onDeleteItem?: (itemId: string) => Promise<unknown>;
  /** COA-10 "Ẩn số": kcal and grams show as dots; dishes and slots stay. */
  hideNumbers?: boolean;
}) {
  const { t } = useTranslation(['today', 'nutrition']);
  const { colors } = useTheme();
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const day = groupDayMeals(meals);
  const canMove = canWrite && !!onMoveItem;
  /** The dish whose "Xoá" is uncovered – one at a time. */
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const askDelete = async (itemId: string) => {
    await onDeleteItem?.(itemId);
    setSwipedId(null);
  };

  // ---------------------------------------------------------------- drag (unfolded list only)
  // Positions are in the list's own coordinates (slot onLayout + item onLayout inside it) and the
  // finger is "where the grip was + travel", so page scroll and web/native differences don't matter.
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const slotBoxes = useRef<Partial<Record<MealSlot, { y: number; h: number }>>>({});
  const itemBoxes = useRef<Record<string, { y: number; h: number }>>({});
  const startY = useRef(0);
  const [ghostTop] = useState(() => new Animated.Value(0));
  const setDragState = (d: Drag | null) => {
    dragRef.current = d;
    setDrag(d);
  };
  const itemCenter = (slot: MealSlot, itemId: string) => {
    const s = slotBoxes.current[slot];
    const i = itemBoxes.current[itemId];
    return s && i ? s.y + i.y + i.h / 2 : null;
  };
  const dragStart = (item: SlotItem, from: MealSlot) => {
    const center = itemCenter(from, item.id);
    if (center == null) return;
    haptics.medium();
    startY.current = center;
    ghostTop.setValue(center - GHOST_HEIGHT / 2);
    setDragState({ item, from, over: from });
  };
  const dragMove = (dy: number) => {
    const d = dragRef.current;
    if (!d) return;
    const y = startY.current + dy;
    ghostTop.setValue(y - GHOST_HEIGHT / 2);
    const over = slotAtY(MEAL_SLOTS.map((slot) => ({ slot, ...(slotBoxes.current[slot] ?? { y: 0, h: 0 }) })), y);
    if (over !== d.over) {
      if (over && over !== d.from) haptics.selection();
      setDragState({ ...d, over });
    }
  };
  const dragEnd = (drop: boolean) => {
    const d = dragRef.current;
    setDragState(null);
    if (drop && d?.over && d.over !== d.from) onMoveItem?.(d.item.id, d.over);
  };
  const chooseSlot = async (item: SlotItem, from: MealSlot) => {
    haptics.selection();
    const to = await dialog.choose<MealSlot>({
      title: t('today:meals.moveChooseTitle', { name: item.name }),
      options: MEAL_SLOTS.filter((s) => s !== from).map((s) => ({ label: t(`nutrition:meals.${s}`), value: s })),
      cancelLabel: t('today:meals.moveCancel'),
    });
    if (to) onMoveItem?.(item.id, to);
  };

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
    setSwipedId(null);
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
                {day.slots.map((s) => {
                  const target = drag != null && drag.over === s.slot && drag.from !== s.slot;
                  return (
                  <View
                    key={s.slot}
                    onLayout={(e) => {
                      slotBoxes.current[s.slot] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height };
                    }}
                    style={[
                      styles.slot,
                      { backgroundColor: target ? colors.tintSoft : colors.surfaceNested, borderColor: target ? colors.tint : 'transparent' },
                    ]}>
                    <View style={styles.slotHead}>
                      <LineIcon name={SLOT_ICON[s.slot]} size={20} color={slotColor[s.slot]} />
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel={t('today:meals.openSlotA11y', { slot: t(`nutrition:mealsLower.${s.slot}`) })}
                        disabled={!canWrite}
                        onPress={() => onOpenSlot(s.slot)}
                        style={({ pressed }) => [styles.slotName, { opacity: pressed ? 0.6 : 1 }]}>
                        <View style={styles.slotTitle}>
                          <Text variant="headline">{t(`nutrition:meals.${s.slot}`)}</Text>
                          {canWrite ? <SymbolIcon name="chevron.right" size={12} color="secondary" weight="semibold" /> : null}
                        </View>
                        <Text variant="caption" color="secondary">
                          {s.items.length
                            ? t('today:meals.slotMeta', {
                                time: s.firstAt ? f.clock(s.firstAt) : '',
                                count: s.items.length,
                                protein: kcal(s.proteinG),
                              })
                            : peek(s)}
                        </Text>
                      </Pressable>
                      <Text variant="headline" color={s.items.length ? 'label' : 'tertiary'} style={styles.tabular}>
                        {s.items.length ? kcal(s.kcal) : '–'}
                      </Text>
                      {canWrite ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('today:meals.addA11y', { slot: t(`nutrition:mealsLower.${s.slot}`) })}
                          onPress={() => onAdd(s.slot)}
                          hitSlop={4}
                          style={({ pressed }) => [styles.add, { opacity: pressed ? 0.5 : 1 }]}>
                          <SymbolIcon name="plus" size={18} color="tint" weight="semibold" />
                        </Pressable>
                      ) : null}
                    </View>
                    {s.items.map((it) => (
                      <SwipeRow
                        key={it.id}
                        onLayout={(e) => {
                          itemBoxes.current[it.id] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height };
                        }}
                        open={swipedId === it.id}
                        onOpenChange={(o) => setSwipedId(o ? it.id : null)}
                        actionLabel={t('nutrition:slot.deleteItem')}
                        actionA11yLabel={t('nutrition:slot.deleteItemA11y', { name: it.name })}
                        onAction={() => void askDelete(it.id)}
                        actionWidth={72}
                        background={colors.surfaceNested}
                        disabled={!canWrite || !onDeleteItem || drag != null}>
                      <View
                        style={[
                          styles.itemRow,
                          { borderTopColor: colors.separator, opacity: drag?.item.id === it.id ? 0.35 : 1 },
                          canMove ? null : styles.itemIndent,
                        ]}>
                      {canMove ? (
                        <DragHandle
                          color={colors.tertiaryLabel}
                          accessibilityLabel={t('today:meals.dragA11y', { name: it.name })}
                          accessibilityHint={t('today:meals.dragHint')}
                          onDragStart={() => dragStart(it, s.slot)}
                          onDragMove={dragMove}
                          onDragEnd={dragEnd}
                          onTap={() => void chooseSlot(it, s.slot)}
                        />
                      ) : null}
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel={t('today:meals.itemA11y', { name: it.name, kcal: kcal(it.kcal), protein: kcal(it.proteinG) })}
                        accessibilityActions={
                          canWrite && onDeleteItem
                            ? [{ name: 'delete', label: t('nutrition:slot.deleteItemA11y', { name: it.name }) }]
                            : undefined
                        }
                        onAccessibilityAction={(e) => {
                          if (e.nativeEvent.actionName === 'delete') void askDelete(it.id);
                        }}
                        onPress={() => onOpenSlot(s.slot)}
                        style={({ pressed }) => [styles.item, { opacity: pressed ? 0.6 : 1 }]}>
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
                      </View>
                      </SwipeRow>
                    ))}
                    {!s.items.length && canWrite ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => onAdd(s.slot)}
                        style={({ pressed }) => [styles.item, styles.itemIndent, styles.itemLine, { borderTopColor: colors.separator, opacity: pressed ? 0.6 : 1 }]}>
                        <Text variant="subheadline" color={target ? 'label' : 'tint'} weight="600">
                          {target
                            ? t('today:meals.dropHere', { slot: t(`nutrition:mealsLower.${s.slot}`) })
                            : isToday
                            ? t('today:meals.addSlot', { slot: t(`nutrition:mealsLower.${s.slot}`) })
                            : t('today:meals.backfillSlot', { slot: t(`nutrition:mealsLower.${s.slot}`) })}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  );
                })}
                {drag ? (
                  <Animated.View
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={[styles.ghost, { top: ghostTop, backgroundColor: colors.glassSolid, borderColor: colors.tint }]}>
                    <View style={styles.flex}>
                      <Text variant="subheadline" weight="600" numberOfLines={1}>
                        {drag.item.name}
                      </Text>
                      <Text variant="caption" color={drag.over && drag.over !== drag.from ? 'tint' : 'secondary'} numberOfLines={1}>
                        {drag.over && drag.over !== drag.from
                          ? t('today:meals.dropHere', { slot: t(`nutrition:mealsLower.${drag.over}`) })
                          : t(`nutrition:meals.${drag.from}`)}
                      </Text>
                    </View>
                    <Text variant="subheadline" weight="600" style={styles.tabular}>
                      {kcal(drag.item.kcal)}
                    </Text>
                  </Animated.View>
                ) : null}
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
  slot: { borderRadius: 16, borderWidth: 2, paddingLeft: spacing.md - 2, paddingRight: spacing.xs - 2, paddingVertical: spacing.xs - 2 },
  slotHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52 },
  slotName: { flex: 1, minWidth: 0, minHeight: MIN_TOUCH, justifyContent: 'center' },
  slotTitle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  add: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  itemRow: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: StyleSheet.hairlineWidth },
  // Without grips the dish names still line up under the slot name (icon 20 + gap 8).
  itemIndent: { paddingLeft: 28 },
  itemLine: { borderTopWidth: StyleSheet.hairlineWidth },
  item: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH,
    paddingVertical: spacing.xs,
    paddingRight: spacing.md,
  },
  ghost: {
    position: 'absolute',
    left: spacing.lg,
    right: 0,
    height: GHOST_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 14,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
});
