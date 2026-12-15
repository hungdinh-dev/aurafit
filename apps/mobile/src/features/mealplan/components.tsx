import { nutrition } from '@aurafit/core';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useFocusRing } from '@/features/nutrition/components/focusRing';
import { useLanguage } from '@/i18n';
import { BottomSheet, Button, Chip, MIN_TOUCH, SymbolIcon, Text, haptics, radii, spacing, useTheme, type SFSymbol } from '@/ui';

import { dishName, moneyText, pctText, servingsText, signed } from './format';

/** 44-pt icon button (swap, lock, "Đã ăn", save) with a pressed / selected state. */
export function IconToggle({
  symbol,
  label,
  onPress,
  selected,
  color,
  disabled,
}: {
  symbol: SFSymbol;
  label: string;
  onPress: () => void;
  selected?: boolean;
  color?: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      aria-pressed={selected}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled ? 0.35 : pressed ? 0.5 : 1 }, ring.style]}>
      <SymbolIcon name={symbol} size={22} color={color ?? (selected ? colors.label : colors.tertiaryLabel)} />
    </Pressable>
  );
}

/** One macro of the day card: "Protein 145 / 150 g · −3 % · đạt". */
export function MacroStat({ label, value, target, ok, color }: { label: string; value: number; target: number; ok: boolean; color: string }) {
  const { t } = useTranslation('mealplan');
  const [lang] = useLanguage();
  const dev = target > 0 ? (value - target) / target : 0;
  return (
    <View style={styles.macro} accessible accessibilityLabel={t('day.macroA11y', { name: label, value: Math.round(value), target: Math.round(target), dev: pctText(dev, lang), status: t(ok ? 'day.ok' : 'day.off') })}>
      <View style={styles.macroHead}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text variant="caption" color="secondary">
          {label}
        </Text>
      </View>
      <Text variant="subheadline" weight="600">
        {Math.round(value)}
        <Text variant="caption" color="secondary">{t('day.ofGrams', { target: Math.round(target) })}</Text>
      </Text>
      <Text variant="caption" color={ok ? 'secondary' : 'warning'}>
        {t('day.devStatus', { dev: pctText(dev, lang), status: t(ok ? 'day.ok' : 'day.off') })}
      </Text>
    </View>
  );
}

type SwapFilter = 'fast' | 'cheap' | 'protein';
const FILTERS: readonly SwapFilter[] = ['fast', 'cheap', 'protein'];
/** "Rẻ": at most this per serving (our choice, the design's 20 000 ₫). */
const CHEAP_VND = 20_000;

/**
 * "Đổi món tương đương" (MealSwap design, PLN-03): dishes of the same role with the closest kcal,
 * filters (quick, cheap, more protein), and the day's totals after the swap.
 */
export function SwapSheet({
  visible,
  onClose,
  dayItems,
  index,
  dayLabel,
  targets,
  settings,
  onSwap,
  busy,
}: {
  visible: boolean;
  onClose: () => void;
  dayItems: readonly nutrition.PlanItem[];
  index: number;
  dayLabel: string;
  targets: nutrition.PlanTargets;
  settings: nutrition.MealPlanSettings;
  onSwap: (c: nutrition.SwapCandidate) => void;
  busy?: boolean;
}) {
  const { t } = useTranslation(['mealplan', 'common']);
  const [lang] = useLanguage();
  const { colors } = useTheme();
  const [filters, setFilters] = useState<SwapFilter[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const item = dayItems[index];
  const current = item ? nutrition.planItemNutrients(item) : null;
  const currentDish = item ? nutrition.planDish(item.ref) : null;
  const all = useMemo(
    () => (item ? nutrition.swapCandidates({ dayItems, index, targets, settings, limit: 12 }) : []),
    [dayItems, index, item, targets, settings],
  );
  const visibleList = all.filter((c) =>
    filters.every((f) =>
      f === 'fast'
        ? c.dish.totalMin < 15
        : f === 'cheap'
          ? c.dish.eatOut || (c.dish.costVnd != null && c.dish.costVnd * c.servings <= CHEAP_VND)
          : c.nutrients.protein_g >= (current?.protein_g ?? 0),
    ),
  );
  const chosen = visibleList.find((c) => c.dish.key === selected) ?? null;
  const status = chosen ? nutrition.planDayStatus(chosen.dayAfter, targets) : null;

  const close = () => {
    setFilters([]);
    setSelected(null);
    onClose();
  };

  if (!item || !currentDish || !current) return null;

  return (
    <BottomSheet visible={visible} onClose={close} title={t('swap.title')} maxHeight={0.92}>
      <View style={[styles.current, { backgroundColor: colors.surfaceNested }]}>
        <Text variant="caption" color="secondary">
          {t('swap.replacing', { day: dayLabel, slot: t(`slots.${item.slot}`) })}
        </Text>
        <Text variant="headline">{dishName(currentDish, lang)}</Text>
        <Text variant="footnote" color="secondary">
          {servingsText(item.ref, item.servings, t, lang)}
        </Text>
        <Text variant="subheadline">
          {t('swap.currentNutrients', {
            kcal: current.kcal,
            protein: Math.round(current.protein_g),
            carb: Math.round(current.carb_g),
            fat: Math.round(current.fat_g),
          })}
        </Text>
      </View>
      <Text variant="footnote" color="secondary">
        {t('swap.lead')}
      </Text>
      <View style={styles.chips} accessibilityRole="toolbar" accessibilityLabel={t('swap.filtersA11y')}>
        {FILTERS.map((f) => (
          <Chip
            key={f}
            label={t(`swap.filters.${f}`)}
            selected={filters.includes(f)}
            onPress={() => setFilters((fs) => (fs.includes(f) ? fs.filter((x) => x !== f) : [...fs, f]))}
          />
        ))}
      </View>
      <Text variant="footnote" color="secondary" accessibilityRole="header">
        {t('swap.count', { count: visibleList.length })}
      </Text>
      {visibleList.length === 0 ? (
        <View style={[styles.empty, { backgroundColor: colors.surfaceNested }]}>
          <Text variant="subheadline" weight="600">
            {t('swap.emptyTitle')}
          </Text>
          <Text variant="footnote" color="secondary">
            {all.length === 0 ? t('swap.emptyNone') : t('swap.emptyFiltered')}
          </Text>
          {filters.length > 0 ? <Button title={t('swap.clearFilters')} variant="gray" size="small" onPress={() => setFilters([])} /> : null}
        </View>
      ) : (
        <View accessibilityRole="radiogroup" style={[styles.list, { backgroundColor: colors.surfaceNested }]}>
          {visibleList.map((c, i) => {
            const on = c.dish.key === chosen?.dish.key;
            const meta = [
              c.dish.totalMin > 0 ? t('swap.minutes', { count: c.dish.totalMin }) : c.dish.eatOut ? t('swap.eatOut') : null,
              c.dish.costVnd != null ? t('swap.cost', { money: moneyText(c.dish.costVnd * c.servings, lang) }) : null,
            ].filter(Boolean);
            return (
              <Pressable
                key={c.dish.key}
                accessibilityRole="radio"
                aria-checked={on}
                accessibilityState={{ checked: on }}
                accessibilityLabel={t('swap.optionA11y', {
                  name: dishName(c.dish, lang),
                  kcal: c.nutrients.kcal,
                  dk: signed(c.deltaKcal),
                  dp: signed(c.deltaProtein),
                })}
                onPress={() => {
                  haptics.selection();
                  setSelected(c.dish.key);
                }}
                style={({ pressed }) => [
                  styles.option,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
                  on && { backgroundColor: colors.tintSoft },
                  pressed && { opacity: 0.7 },
                ]}>
                <SymbolIcon name={on ? 'largecircle.fill.circle' : 'circle'} size={22} color={on ? colors.tintText : colors.tertiaryLabel} />
                <View style={styles.flex}>
                  <View style={styles.optionHead}>
                    <Text variant="subheadline" weight="600" style={styles.flex}>
                      {dishName(c.dish, lang)}
                    </Text>
                    <Text variant="subheadline" weight="600">
                      {t('units.kcal', { value: c.nutrients.kcal })}
                    </Text>
                  </View>
                  <Text variant="caption" color="secondary">
                    {servingsText(c.dish.ref, c.servings, t, lang)}
                  </Text>
                  <Text variant="caption" color="secondary">
                    {[t('swap.deltaKcal', { value: signed(c.deltaKcal) }), t('swap.deltaProtein', { value: signed(c.deltaProtein) }), ...meta].join(' · ')}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      {chosen && status ? (
        <View style={[styles.after, { backgroundColor: colors.surfaceNested }]} accessibilityLiveRegion="polite">
          <View style={styles.optionHead}>
            <Text variant="footnote" color="secondary" style={styles.flex}>
              {t('swap.after', { day: dayLabel })}
            </Text>
            <Text variant="footnote" weight="600" color={status.ok ? 'tint' : 'warning'}>
              {t(status.ok ? 'day.within' : 'day.outside')}
            </Text>
          </View>
          <Text variant="subheadline">
            {t('swap.afterValues', {
              kcal: chosen.dayAfter.kcal,
              kdev: pctText(status.kcalDev, lang),
              protein: Math.round(chosen.dayAfter.protein_g),
              pdev: pctText(status.proteinDev, lang),
            })}
          </Text>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button title={t('common:actions.cancel')} variant="gray" onPress={close} style={styles.flex} />
        <Button
          title={chosen ? t('swap.confirm') : t('swap.pick')}
          disabled={!chosen || busy}
          loading={busy}
          accessibilityLabel={chosen ? t('swap.confirmA11y', { name: dishName(chosen.dish, lang) }) : undefined}
          onPress={() => {
            if (!chosen) return;
            onSwap(chosen);
            setFilters([]);
            setSelected(null);
          }}
          style={styles.flex}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  iconButton: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: MIN_TOUCH / 2 },
  macro: { flex: 1, gap: 2 },
  macroHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  current: { borderRadius: radii.inner, padding: spacing.md, gap: spacing.xxs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  list: { borderRadius: radii.inner, overflow: 'hidden' },
  option: { flexDirection: 'row', gap: spacing.md, padding: spacing.md, minHeight: MIN_TOUCH, alignItems: 'flex-start' },
  optionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  empty: { borderRadius: radii.inner, padding: spacing.lg, gap: spacing.sm, alignItems: 'flex-start' },
  after: { borderRadius: radii.inner, padding: spacing.md, gap: spacing.xxs },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
