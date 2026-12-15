import { nutrition } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { useAddPlanItem, useLogRecipe, useMealPlan, weekStartOf } from '@/features/mealplan/api';
import { IconToggle } from '@/features/mealplan/components';
import { marketText, moneyText, servingsText, weightText } from '@/features/mealplan/format';
import { useSavedRecipes } from '@/features/mealplan/savedRecipes';
import { useDeleteMeal } from '@/features/nutrition/api';
import { slotForTime } from '@/features/nutrition/analysis';
import { UndoToast } from '@/features/nutrition/components/UndoToast';
import { useUndoToast } from '@/features/nutrition/undo';
import { ACTION_BAR_HEIGHT, ActionBar, Note } from '@/features/tools/components';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useLanguage } from '@/i18n';
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  MIN_TOUCH,
  SegmentedControl,
  Screen,
  Stepper,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const MAX_SERVINGS = 12;

/** Chi tiết công thức – RecipeDetail design (screen 51 · PLN-04). */
export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const recipe = typeof id === 'string' ? nutrition.recipeById(id) : undefined;
  const { t } = useTranslation(['mealplan', 'common']);
  if (!recipe) {
    return (
      <>
        <BackHeader />
        <Screen title={t('recipes.notFound')}>
          <Button title={t('recipes.title')} variant="tinted" onPress={() => router.replace('/recipes' as Href)} />
        </Screen>
      </>
    );
  }
  return <RecipeDetail recipe={recipe} />;
}

function RecipeDetail({ recipe }: { recipe: nutrition.Recipe }) {
  const { t } = useTranslation(['mealplan', 'common']);
  const [lang] = useLanguage();
  const { colors } = useTheme();
  const fmt = useFormat();
  const name = lang === 'en' ? recipe.nameEn : recipe.name;
  useDocumentTitle(`${name} · ${t('common:appName')}`);
  const [servings, setServings] = useState(recipe.servings);
  const [have, setHave] = useState<string[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const saved = useSavedRecipes((s) => s.ids.includes(recipe.id));
  const toggleSaved = useSavedRecipes((s) => s.toggle);
  const logRecipe = useLogRecipe();
  const deleteMeal = useDeleteMeal();
  const showToast = useUndoToast((s) => s.show);

  const per = nutrition.recipeNutrition(recipe);
  const lines = nutrition.scaleRecipe(recipe, servings);
  const cost = nutrition.recipeCostVnd(recipe);
  const minutes = nutrition.recipeTotalMin(recipe);
  const tags = nutrition.recipeTags(recipe);
  const ref: nutrition.DishRef = { kind: 'recipe', id: recipe.id };

  const logOne = async () => {
    const now = new Date();
    const slot = slotForTime(now.getHours() * 60 + now.getMinutes());
    try {
      const mealId = await logRecipe.mutateAsync({
        slot,
        line: { item: { ref, servings: 1 }, name, portionText: servingsText(ref, 1, t, lang) },
      });
      haptics.success();
      showToast({
        message: t('toast.logged', { name, kcal: per.kcal, slot: t(`slots.${slot}`) }),
        onUndo: async () => {
          await deleteMeal.mutateAsync(mealId);
        },
      });
    } catch {
      haptics.error();
      void dialog.notify({ title: t('errors.generic') });
    }
  };

  return (
    <>
      <BackHeader />
      <Screen
        title={name}
        bottomInset={ACTION_BAR_HEIGHT}
        headerRight={
          <IconToggle
            symbol={saved ? 'star.fill' : 'star'}
            selected={saved}
            color={saved ? colors.tintText : colors.secondaryLabel}
            label={t(saved ? 'recipes.unsaveA11y' : 'recipes.saveA11y', { name })}
            onPress={() => toggleSaved(recipe.id)}
          />
        }>
        <Text variant="subheadline" color="secondary">
          {[
            t('recipe.time', { prep: recipe.prepMin, cook: recipe.cookMin }),
            t(`recipe.difficulty.${recipe.difficulty}`),
            recipe.keepsDays >= 2 ? t('recipe.keeps', { count: recipe.keepsDays }) : null,
            !tags.includes('meat') && !tags.includes('fish') ? t('recipes.badgeVegetarian') : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>

        <Card style={styles.block}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text variant="subheadline" weight="600">
                {t('recipe.servings')}
              </Text>
              <Text variant="caption" color="secondary">
                {t('recipe.servingsHint')}
              </Text>
            </View>
            <Stepper
              value={servings}
              onChange={setServings}
              min={1}
              max={MAX_SERVINGS}
              format={(v) => t('units.servings', { count: v, qty: String(v) })}
              accessibilityLabel={t('recipe.servings')}
              decrementLabel={t('recipe.servingsDec')}
              incrementLabel={t('recipe.servingsInc')}
            />
          </View>
          <Text variant="footnote" color="secondary">
            {t('recipe.perServing')}
          </Text>
          <View style={styles.tiles}>
            {(
              [
                ['kcal', per.kcal, null],
                ['protein', per.protein_g, colors.data.protein],
                ['carb', per.carb_g, colors.data.carb],
                ['fat', per.fat_g, colors.data.fat],
              ] as const
            ).map(([k, v, color]) => (
              <View key={k} style={[styles.tile, { backgroundColor: colors.surfaceNested }]} accessible accessibilityLabel={`${t(`macros.${k}`)}: ${Math.round(v)}${k === 'kcal' ? ' kcal' : ' g'}`}>
                <Text variant="headline">{fmt.num(Math.round(v))}</Text>
                <View style={styles.tileLabel}>
                  {color ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
                  <Text variant="caption" color="secondary">
                    {k === 'kcal' ? 'kcal' : `${t(`macros.${k}`)} (g)`}
                  </Text>
                </View>
              </View>
            ))}
          </View>
          <Text variant="caption" color="secondary">
            {[
              per.fiber_g > 0 ? t('recipe.fiber', { value: fmt.num(Math.round(per.fiber_g * 10) / 10) }) : null,
              cost > 0 ? t('recipe.cost', { money: moneyText(cost, lang) }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </Card>

        <View style={styles.rowBetween}>
          <Text variant="headline" accessibilityRole="header">
            {t('recipe.ingredients')}
          </Text>
          <Text variant="caption" color="secondary">
            {t('recipe.haveCount', { have: have.length, total: lines.length })}
          </Text>
        </View>
        <Card padding={0}>
          {lines.map((l, i) => {
            const on = have.includes(l.ingredient.id);
            const label = lang === 'en' ? l.ingredient.nameEn : l.ingredient.name;
            const amount = l.market ? marketText(l.market, t, lang) : weightText(l.grams, l.ingredient.liquid, lang);
            return (
              <Pressable
                key={l.ingredient.id}
                accessibilityRole="checkbox"
                aria-checked={on}
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${label}, ${amount}`}
                onPress={() => {
                  haptics.selection();
                  setHave((h) => (on ? h.filter((x) => x !== l.ingredient.id) : [...h, l.ingredient.id]));
                }}
                style={({ pressed }) => [
                  styles.ing,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
                  pressed && { opacity: 0.6 },
                ]}>
                <SymbolIcon name={on ? 'checkmark.circle.fill' : 'circle'} size={22} color={on ? colors.tintText : colors.tertiaryLabel} />
                <Text variant="subheadline" color={on ? 'secondary' : 'label'} style={styles.flex}>
                  {label}
                </Text>
                <View style={styles.amount}>
                  <Text variant="subheadline" color={on ? 'secondary' : 'label'}>
                    {amount}
                  </Text>
                  {l.market ? (
                    <Text variant="caption" color="secondary">
                      {weightText(l.grams, l.ingredient.liquid, lang)}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </Card>

        {recipe.tip ? <Note text={lang === 'en' ? recipe.tip.en : recipe.tip.vi} icon="sparkles" /> : null}

        <Text variant="headline" accessibilityRole="header">
          {t('recipe.steps', { count: recipe.steps.length })}
        </Text>
        <View style={styles.steps}>
          {recipe.steps.map((s, i) => (
            <View key={i} style={styles.step}>
              <View style={[styles.stepNo, { backgroundColor: colors.tintSoft }]}>
                <Text variant="footnote" weight="700" color="tint">
                  {i + 1}
                </Text>
              </View>
              <View style={styles.flex}>
                <Text variant="body">{lang === 'en' ? s.en : s.vi}</Text>
                {s.timerMin ? <StepTimer minutes={s.timerMin} /> : null}
              </View>
            </View>
          ))}
        </View>

        <Text variant="caption" color="secondary">
          {t('recipe.footnote', { minutes })}
        </Text>
      </Screen>

      <ActionBar caption={t('recipe.barCaption')} value={t('units.kcal', { value: fmt.num(per.kcal) })}>
        <View style={styles.barButtons}>
          <Button title={t('recipe.addToPlan')} variant="gray" size="medium" onPress={() => setAddOpen(true)} />
          <Button
            title={t('recipe.logNow')}
            size="medium"
            loading={logRecipe.isPending}
            disabled={logRecipe.isPending}
            accessibilityLabel={t('recipe.logNowA11y', { name })}
            onPress={() => void logOne()}
          />
        </View>
      </ActionBar>

      <AddToPlanSheet visible={addOpen} onClose={() => setAddOpen(false)} recipe={recipe} name={name} />
      <UndoToast bottom={ACTION_BAR_HEIGHT + spacing.sm} />
    </>
  );
}

/** Countdown of a step ("⏱ 15 phút" → 14:59 …). Local only; stops at 0 with a haptic. */
function StepTimer({ minutes }: { minutes: number }) {
  const { t } = useTranslation('mealplan');
  const { colors } = useTheme();
  const [left, setLeft] = useState<number | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const h = setInterval(() => {
      setLeft((v) => {
        const next = (v ?? minutes * 60) - 1;
        if (next <= 0) {
          setRunning(false);
          haptics.success();
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(h);
  }, [running, minutes]);

  const secs = left ?? minutes * 60;
  const mm = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, '0');
  const done = left === 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={done ? t('recipe.timerDone') : running ? t('recipe.timerPause', { time: `${mm}:${ss}` }) : t('recipe.timerStart', { count: minutes })}
      onPress={() => {
        haptics.selection();
        if (done) {
          setLeft(null);
          return;
        }
        setRunning((r) => !r);
      }}
      style={({ pressed }) => [styles.timer, { backgroundColor: done ? colors.tintSoft : colors.fill }, pressed && { opacity: 0.7 }]}>
      <SymbolIcon name={done ? 'checkmark' : running ? 'pause.fill' : 'clock'} size={14} color={done ? colors.tintText : colors.secondaryLabel} />
      <Text variant="footnote" weight="600" color={done ? 'tint' : 'secondary'}>
        {done ? t('recipe.timerDoneShort') : left == null ? t('recipe.timer', { count: minutes }) : `${mm}:${ss}`}
      </Text>
    </Pressable>
  );
}

/** Puts one serving of the recipe on a day / meal of this week's plan (locked, so a regenerate keeps it). */
function AddToPlanSheet({ visible, onClose, recipe, name }: { visible: boolean; onClose: () => void; recipe: nutrition.Recipe; name: string }) {
  const { t } = useTranslation(['mealplan', 'common']);
  const fmt = useFormat();
  const today = localToday();
  const weekStart = weekStartOf(today);
  const plan = useMealPlan(weekStart);
  const add = useAddPlanItem();
  const dates = nutrition.planWeekDates(weekStart).filter((d) => d >= today);
  const [date, setDate] = useState(today);
  const defaultSlot: nutrition.MealSlot = recipe.role === 'breakfast' ? 'breakfast' : 'dinner';
  const [slot, setSlot] = useState<nutrition.MealSlot>(defaultSlot);

  const submit = async () => {
    const data = plan.data;
    if (!data) return;
    const position = data.items.filter((it) => it.date === date && it.slot === slot).length;
    try {
      await add.mutateAsync({ planId: data.plan.id, item: { date, slot, ref: { kind: 'recipe', id: recipe.id }, servings: 1 }, position });
      haptics.success();
      onClose();
      void dialog.notify({ title: t('recipe.added', { name, day: fmt.longDate(date), slot: t(`slots.${slot}`) }) });
    } catch {
      haptics.error();
      void dialog.notify({ title: t('errors.generic') });
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('recipe.addToPlan')}>
      {plan.isLoading ? null : !plan.data ? (
        <>
          <Note text={t('recipe.noPlan')} />
          <Button
            title={t('week.create')}
            onPress={() => {
              onClose();
              router.push({ pathname: '/meal-plan/setup', params: { week: weekStart } });
            }}
          />
        </>
      ) : (
        <>
          <Text variant="footnote" color="secondary">
            {t('recipe.pickDay')}
          </Text>
          <View style={styles.chips}>
            {dates.map((d) => (
              <Chip key={d} label={d === today ? t('week.today') : fmt.dayMonth(d)} selected={d === date} onPress={() => setDate(d)} />
            ))}
          </View>
          <Text variant="footnote" color="secondary">
            {t('recipe.pickSlot')}
          </Text>
          <SegmentedControl
            accessibilityLabel={t('recipe.pickSlot')}
            options={nutrition.PLAN_SLOTS.map((s) => ({ value: s, label: t(`slots.${s}`) }))}
            value={slot}
            onChange={setSlot}
          />
          <Text variant="caption" color="secondary">
            {t('recipe.addNote')}
          </Text>
          <Button title={t('recipe.addConfirm')} loading={add.isPending} disabled={add.isPending} onPress={() => void submit()} />
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, borderRadius: radii.tile, padding: spacing.sm, gap: 2, alignItems: 'flex-start' },
  tileLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  ing: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, minHeight: MIN_TOUCH },
  amount: { alignItems: 'flex-end' },
  steps: { gap: spacing.lg },
  step: { flexDirection: 'row', gap: spacing.md },
  stepNo: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    minHeight: MIN_TOUCH,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  barButtons: { flexDirection: 'row', gap: spacing.sm },
});
