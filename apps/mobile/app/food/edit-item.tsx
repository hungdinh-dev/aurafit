import { nutrition } from '@aurafit/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { useFormat } from '@/features/coach/lib/format';
import { toJson } from '@/features/coach/lib/json';
import { draftItemRow } from '@/features/nutrition/analysis';
import {
  useDeleteMealItem,
  useDeleteSavedFood,
  useMeal,
  useRestoreSavedFood,
  useSavedFoods,
  useUndoDeleteItem,
  useUpdateMealItem,
  useUpdateSavedFood,
} from '@/features/nutrition/api';
import { ItemEditor, ItemEditorSkeleton } from '@/features/nutrition/components/ItemEditor';
import { useItemLabels } from '@/features/nutrition/components/itemLabels';
import { Reveal, useWasLoading } from '@/features/nutrition/components/loading';
import { useMealDraft } from '@/features/nutrition/draft';
import {
  computeEdited,
  editStateFromRow,
  isUserEdited,
  itemPatch,
  type ItemEditState,
  type ItemPatch,
  type ItemRowLike,
} from '@/features/nutrition/itemEdit';
import type { DeleteItemResult } from '@/features/nutrition/mealOps';
import { gramsFor } from '@/features/nutrition/portion';
import { useUndoToast } from '@/features/nutrition/undo';
import { savedFoodRow, useFoodCandidates } from '@/features/nutrition/useFoodCandidates';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import { Button, MIN_TOUCH, Screen, Skeleton, Text, dialog, haptics, radii, spacing, useTheme } from '@/ui';

type Mode = 'draft' | 'meal' | 'saved';

/**
 * Sửa món (screen 62 – NUT-02/03/13/16). Opened from Confirm meal (`mode=draft&index=`), Meal
 * detail (`mode=meal&mealId=&itemId=`) or My foods (`mode=saved&foodId=`). Name, portion, cooking
 * method and extras are recomputed on device; nothing calls the AI again.
 */
export default function EditItemScreen() {
  const params = useLocalSearchParams<{
    mode?: string;
    index?: string;
    mealId?: string;
    itemId?: string;
    foodId?: string;
  }>();
  const mode: Mode = params.mode === 'meal' || params.mode === 'saved' ? params.mode : 'draft';
  if (mode === 'meal') return <MealItemEdit mealId={params.mealId} itemId={params.itemId} />;
  if (mode === 'saved') return <SavedFoodEdit foodId={params.foodId} />;
  return <DraftItemEdit index={Number(params.index ?? -1)} />;
}

function useClose() {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace('/diary');
  };
}

// ---------------------------------------------------------------------------------------------
// Sources

function DraftItemEdit({ index }: { index: number }) {
  const { t } = useTranslation('nutrition');
  const close = useClose();
  const draft = useMealDraft((s) => s.draft);
  const answers = useMealDraft((s) => s.answers);
  const updateItem = useMealDraft((s) => s.updateItem);
  const removeItem = useMealDraft((s) => s.removeItem);
  // Read once: the store changes when this screen saves.
  const [row] = useState(() => (draft && Number.isInteger(index) ? draftItemRow(draft, answers, index) : null));
  const item = draft?.items[index];

  if (!row || !item) return <Missing message={t('edit.notFound')} />;

  return (
    <EditorScaffold
      mode="draft"
      row={row}
      aiGrams={row.grams}
      title={t('edit.title')}
      deleteLabel={t('edit.delete')}
      onSave={(state, patch) => {
        updateItem(index, {
          name: patch.name,
          portionText: patch.portion_text,
          nutrients: nutrition.toNutrients(patch),
          confidence: item.confidence,
          barcode: item.barcode ?? null,
          savedFoodId: patch.saved_food_id,
          grams: gramsFor(patch.quantity, state.ref),
          quantity: patch.quantity,
          edits: patch.clarifications,
        });
        haptics.success();
        close();
      }}
      onDelete={async () => {
        const ok = await dialog.confirm({
          title: t('edit.deleteTitle', { name: item.name }),
          confirmLabel: t('edit.delete'),
          cancelLabel: t('detail.deleteKeep'),
          destructive: true,
        });
        if (!ok) return;
        removeItem(index);
        haptics.warning();
        close();
      }}
    />
  );
}

function MealItemEdit({ mealId, itemId }: { mealId?: string; itemId?: string }) {
  const { t } = useTranslation('nutrition');
  const close = useClose();
  const meal = useMeal(mealId);
  const update = useUpdateMealItem();
  const remove = useDeleteMealItem();
  const undo = useUndoDeleteItem();
  const show = useUndoToast((s) => s.show);
  const item = meal.data?.meal_items.find((i) => i.id === itemId);
  const fade = useWasLoading(meal.isLoading);

  if (meal.isLoading) return <EditorSkeleton mode="meal" title={t('edit.title')} deleteLabel={t('edit.delete')} />;
  if (!item || !meal.data) return <Missing message={meal.isError ? t('detail.loadError') : t('edit.notFound')} />;
  const entry = meal.data;

  return (
    <EditorScaffold
      key={item.id}
      mode="meal"
      row={item}
      title={t('edit.title')}
      deleteLabel={t('edit.delete')}
      saving={update.isPending}
      deleting={remove.isPending}
      fadeIn={fade}
      error={update.isError || remove.isError ? t('edit.saveError') : null}
      onSave={(_state, patch) =>
        update.mutate(
          { id: item.id, patch: { ...patch, clarifications: toJson(patch.clarifications) } },
          {
            onSuccess: () => {
              haptics.success();
              close();
            },
            onError: () => haptics.error(),
          },
        )
      }
      onDelete={async () => {
        const ok = await dialog.confirm({
          title: t('edit.deleteTitle', { name: item.name }),
          message: t('edit.deleteBody'),
          confirmLabel: t('edit.delete'),
          cancelLabel: t('detail.deleteKeep'),
          destructive: true,
        });
        if (!ok) return;
        let res: DeleteItemResult;
        try {
          res = await remove.mutateAsync({ meal: entry, itemId: item.id });
        } catch {
          haptics.error();
          return;
        }
        haptics.warning();
        show({ message: t('edit.deleted', { name: item.name }), onUndo: () => undo.mutateAsync(res) });
        close();
      }}
    />
  );
}

function SavedFoodEdit({ foodId }: { foodId?: string }) {
  const { t } = useTranslation('nutrition');
  const close = useClose();
  const foods = useSavedFoods();
  const update = useUpdateSavedFood();
  const remove = useDeleteSavedFood();
  const restore = useRestoreSavedFood();
  const show = useUndoToast((s) => s.show);
  const food = foods.data?.find((f) => f.id === foodId);
  const fade = useWasLoading(foods.isLoading);

  if (foods.isLoading) {
    return <EditorSkeleton mode="saved" title={t('edit.titleSaved')} deleteLabel={t('edit.deleteSaved')} />;
  }
  if (!food) return <Missing message={foods.isError ? t('myFoods.loadError') : t('edit.notFound')} />;
  const combo = food.kind === 'combo' && food.saved_food_items.length > 0 ? food.saved_food_items.length : null;

  return (
    <EditorScaffold
      key={food.id}
      mode="saved"
      row={savedFoodRow(food)}
      comboCount={combo}
      title={t('edit.titleSaved')}
      deleteLabel={t('edit.deleteSaved')}
      saving={update.isPending}
      deleting={remove.isPending}
      fadeIn={fade}
      error={update.isError || remove.isError ? t('edit.saveError') : null}
      onSave={(state) =>
        update.mutate(
          { food, name: state.name, nutrients: computeEdited(state), factor: state.factor },
          {
            onSuccess: () => {
              haptics.success();
              close();
            },
            onError: () => haptics.error(),
          },
        )
      }
      onDelete={async () => {
        const ok = await dialog.confirm({
          title: t('edit.deleteSavedTitle', { name: food.name }),
          message: t('edit.deleteBody'),
          confirmLabel: t('edit.deleteSaved'),
          cancelLabel: t('detail.deleteKeep'),
          destructive: true,
        });
        if (!ok) return;
        try {
          await remove.mutateAsync(food.id);
        } catch {
          haptics.error();
          return;
        }
        haptics.warning();
        show({ message: t('myFoods.removed', { name: food.name }), onUndo: () => restore.mutateAsync(food) });
        close();
      }}
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Shared layout

const sameRef = (a: ItemEditState['ref'], b: ItemEditState['ref']) =>
  a.unit === b.unit && Math.abs(a.count - b.count) < 1e-6 && (a.grams ?? -1) === (b.grams ?? -1);

function EditorScaffold({
  mode,
  row,
  aiGrams,
  title,
  deleteLabel,
  saving = false,
  deleting = false,
  fadeIn = false,
  error = null,
  comboCount = null,
  onSave,
  onDelete,
}: {
  mode: Mode;
  row: ItemRowLike;
  aiGrams?: number | null;
  title: string;
  deleteLabel: string;
  saving?: boolean;
  deleting?: boolean;
  /** The editor replaced a skeleton (cold load): fade it in. */
  fadeIn?: boolean;
  error?: string | null;
  comboCount?: number | null;
  onSave: (state: ItemEditState, patch: ItemPatch) => void;
  onDelete: () => void | Promise<void>;
}) {
  const { t } = useTranslation('nutrition');
  const f = useFormat();
  const labels = useItemLabels();
  const candidates = useFoodCandidates();
  const [initial] = useState(() => editStateFromRow(row, { aiGrams }));
  const [value, setValue] = useState(initial);
  const kcal = computeEdited(value).kcal;
  // Saving or deleting navigates away on success, so release the guard first.
  const { allowLeave } = useUnsavedChangesGuard(JSON.stringify(value) !== JSON.stringify(initial));

  const save = () => {
    const patch = itemPatch(value, {
      unitLabel: labels.unitLabel,
      decimal: labels.decimal,
      // Same dish → keep the AI's own wording when the portion did not change.
      original: sameRef(value.ref, initial.ref)
        ? { portionText: row.portion_text, factor: initial.factor, unit: initial.unit }
        : undefined,
    });
    allowLeave();
    onSave(value, patch);
  };

  return (
    <View style={styles.fill}>
      <BackHeader />
      <Screen title={title} scrollProps={{ keyboardShouldPersistTaps: 'handled' }}>
        <Reveal fade={fadeIn}>
          <ItemEditor
            mode={mode}
            value={value}
            onChange={setValue}
            initial={initial}
            originalText={row.portion_text}
            confidence={row.confidence ?? null}
            wasEdited={isUserEdited(row.clarifications)}
            candidates={mode === 'saved' ? [] : candidates}
            comboCount={comboCount}
          />
        </Reveal>
        {error ? (
          <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </Screen>
      <EditorBar>
        <Button
          title={deleteLabel}
          variant="gray"
          size="medium"
          symbol="trash"
          destructive
          block={false}
          loading={deleting}
          disabled={saving}
          onPress={() => {
            allowLeave();
            void onDelete();
          }}
        />
        <Button
          title={t('edit.save', { kcal: f.num(kcal) })}
          size="medium"
          loading={saving}
          disabled={!value.name.trim()}
          onPress={save}
          style={styles.flex}
        />
      </EditorBar>
    </View>
  );
}

/** Bottom action bar (delete · save) above the home indicator. */
function EditorBar({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, spacing.md),
          backgroundColor: colors.background,
          borderTopColor: colors.separator,
        },
      ]}>
      {children}
    </View>
  );
}

/** A meal item / saved food opened cold (e.g. from a link): the editor's shape while it loads. */
function EditorSkeleton({ mode, title, deleteLabel }: { mode: Mode; title: string; deleteLabel: string }) {
  return (
    <View style={styles.fill}>
      <BackHeader />
      <Screen title={title}>
        <ItemEditorSkeleton mode={mode} />
      </Screen>
      <EditorBar>
        <Button title={deleteLabel} variant="gray" size="medium" symbol="trash" destructive block={false} disabled />
        <Skeleton width="auto" height={MIN_TOUCH} radius={radii.pill} style={styles.flex} />
      </EditorBar>
    </View>
  );
}

function Missing({ message }: { message?: string }) {
  const { t } = useTranslation('nutrition');
  return (
    <View style={styles.fill}>
      <BackHeader />
      <Screen title={t('edit.title')}>
        <Text variant="body" color="secondary">
          {message}
        </Text>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
