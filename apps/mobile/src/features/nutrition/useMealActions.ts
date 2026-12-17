import { useTranslation } from 'react-i18next';

import { useFormat } from '@/features/coach/lib/format';
import { dialog, haptics } from '@/ui';

import { asMealSlot, type MealSlot } from './analysis';
import { useDeleteMeal, useMoveMealItem, useRestoreMeal, useUndoMove, type MealWithItems } from './api';
import { moveTargetOf, type MoveResult } from './mealOps';
import { useUndoToast } from './undo';

/**
 * Delete a meal with confirmation and a 10-second undo toast (NUT-08, screens 41 + 61). Used by
 * the Diary row button and the meal detail. Resolves `true` once deleted.
 */
export function useDeleteMealWithUndo() {
  const { t } = useTranslation(['nutrition', 'common']);
  const f = useFormat();
  const del = useDeleteMeal();
  const restore = useRestoreMeal();
  const show = useUndoToast((s) => s.show);

  const run = async (meal: MealWithItems, options: { onUndone?: () => void } = {}): Promise<boolean> => {
    const slot = asMealSlot(meal.meal_slot);
    const kcal = meal.meal_items.reduce((s, i) => s + i.kcal, 0);
    const ok = await dialog.confirm({
      title: t('nutrition:detail.deleteTitle', { meal: t(`nutrition:mealsLower.${slot}`) }),
      message: t('nutrition:detail.deleteBody', { kcal: f.num(kcal), count: meal.meal_items.length }),
      confirmLabel: t('nutrition:detail.delete'),
      cancelLabel: t('nutrition:detail.deleteKeep'),
      destructive: true,
    });
    if (!ok) return false;
    try {
      await del.mutateAsync(meal.id);
    } catch {
      haptics.error();
      await dialog.notify({ title: t('nutrition:detail.saveError') });
      return false;
    }
    haptics.warning();
    show({
      message: t('nutrition:diary.deleted', { meal: t(`nutrition:meals.${slot}`) }),
      onUndo: async () => {
        await restore.mutateAsync(meal);
        options.onUndone?.();
      },
    });
    return true;
  };

  /** Meal whose delete is saving (null otherwise) – for a per-row spinner. */
  const deletingId = del.isPending ? (del.variables ?? null) : null;
  return { run, isPending: del.isPending, deletingId };
}

/**
 * Move one logged item to another meal of the day (NUT-22, Today's "Bữa ăn" card): asks first,
 * since a slip of the finger would otherwise change the diary, then offers a 10-second undo.
 * Resolves `true` once moved.
 */
export function useMoveMealItemWithUndo() {
  const { t } = useTranslation(['nutrition', 'today']);
  const f = useFormat();
  const move = useMoveMealItem();
  const undo = useUndoMove();
  const show = useUndoToast((s) => s.show);

  const run = async (meals: readonly MealWithItems[], itemId: string, toSlot: MealSlot): Promise<boolean> => {
    const target = moveTargetOf(meals, itemId, toSlot);
    if (!target) return false;
    const fromSlot = asMealSlot(target.from.meal_slot);
    const names = { name: target.item.name, from: t(`nutrition:mealsLower.${fromSlot}`), to: t(`nutrition:mealsLower.${toSlot}`) };
    const ok = await dialog.confirm({
      title: t('today:meals.moveTitle', names),
      message: t('today:meals.moveBody', { ...names, kcal: f.num(target.item.kcal) }),
      confirmLabel: t('today:meals.moveConfirm'),
      cancelLabel: t('today:meals.moveKeep'),
    });
    if (!ok) return false;
    let res: MoveResult;
    try {
      res = await move.mutateAsync({ itemId, from: target.from, toSlot, toMealId: target.toMealId });
    } catch {
      haptics.error();
      await dialog.notify({ title: t('today:meals.moveError') });
      return false;
    }
    haptics.success();
    show({
      message: t('today:meals.moved', names),
      onUndo: async () => {
        await undo.mutateAsync(res);
      },
    });
    return true;
  };

  return { run, isPending: move.isPending };
}
