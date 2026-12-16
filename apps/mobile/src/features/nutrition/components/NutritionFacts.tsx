import { nutrition } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Donut } from '@/features/tools/components';
import { Card, MIN_TOUCH, SymbolIcon, Text, haptics, spacing, useTheme } from '@/ui';

import { useFoodMicros } from '../api';
import { vddCode } from '../foodLabel';

export type NutritionFactsProps = {
  /** Nutrients of the portion on screen. */
  nutrients: nutrition.Nutrients;
  /** Keys of `nutrients` the source has no number for. */
  missing: readonly string[];
  extras: nutrition.ExtraNutrients | null;
  water: number | null;
  /** Energy share of each macro in percent (null when unknown). */
  split: { protein: number | null; carb: number | null; fat: number | null };
  /** Library id whose micronutrients to load (null for logged or own foods). */
  builtinId: string | null;
  /** How many library servings the portion is; 0 while the amount is invalid. */
  servings: number;
  /** "1 quả (50 g)", shown under the title. */
  portionFor: string | null;
  /** Share of the day's energy target, null without a plan. */
  dayPct: number | null;
};

type MacroKey = 'carb' | 'protein' | 'fat';

/**
 * "Giá trị dinh dưỡng" – one template for every food (canvas screen 90b · NUT-13 · NUT-21): energy
 * ring with carb / protein / fat and their share of energy always visible; "Xem thông tin dinh
 * dưỡng đầy đủ" opens the same fixed list for every food (label, core minerals, core vitamins,
 * then whatever else the source has), "—" where the source has no number, and where it came from.
 */
export function NutritionFacts({ nutrients: n, missing, extras, water, split, builtinId, servings, portionFor, dayPct }: NutritionFactsProps) {
  const { t } = useTranslation(['nutrition', 'common']);
  const { colors } = useTheme();
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const micros = useFoodMicros(builtinId);
  const rows = micros.data?.rows ?? [];
  const base = micros.data?.base ?? null;
  const groups = nutrition.nutritionFacts({ nutrients: n, missing, extras, water_g: water, micros: rows, servings });
  const count = nutrition.factsCount(groups);
  const loadingMicros = !!builtinId && micros.isLoading;

  const macros: readonly [MacroKey, number, number | null, string][] = [
    ['carb', n.carb_g, split.carb, colors.data.carb],
    ['protein', n.protein_g, split.protein, colors.data.protein],
    ['fat', n.fat_g, split.fat, colors.data.fat],
  ];
  const gramsText = (key: MacroKey, g: number) => (missing.includes(`${key}_g`) ? '—' : t('nutrition:grams', { g: f.num(g, 1) }));
  const ringA11y = [
    t('nutrition:kcalValue', { kcal: f.num(n.kcal) }),
    ...macros.map(([key, g, pct]) =>
      [`${t(`nutrition:facts.macros.${key}`)} ${gramsText(key, g)}`, pct != null ? t('nutrition:portion.energyShare', { pct: f.num(pct) }) : null]
        .filter(Boolean)
        .join(', '),
    ),
  ].join('; ');

  const valueText = (l: nutrition.FactLine) =>
    l.amount == null ? (l.source === 'micro' && loadingMicros ? '…' : '—') : `${f.num(l.amount, nutrition.factDecimals(l.unit, l.amount))} ${l.unit}`;
  const nameOf = (l: nutrition.FactLine) =>
    l.source === 'label' ? t(`nutrition:portion.rows.${l.key}` as 'nutrition:portion.rows.kcal') : t(`nutrition:micros.names.${l.key}` as 'nutrition:micros.names.iron_mg');

  const code = vddCode(builtinId);
  const baseCode = vddCode(base?.id);
  const sources = [
    base && baseCode
      ? builtinId?.startsWith('vdd:')
        ? t('nutrition:facts.sourceBaseDish', { name: base.name, code: baseCode, grams: f.num(base.grams) })
        : t('nutrition:facts.sourceBase', { name: base.name, code: baseCode, grams: f.num(base.grams) })
      : null,
    code ? t('nutrition:facts.sourceVdd', { code }) : null,
    rows.length && code ? t('nutrition:facts.cleaned') : null,
    micros.isSuccess && rows.length === 0 ? t('nutrition:facts.noMicros') : null,
    !builtinId ? t('nutrition:facts.noMicros') : null,
    t('nutrition:facts.legend'),
  ].filter(Boolean);

  const toggle = () => {
    haptics.selection();
    setOpen((o) => !o);
  };

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text variant="headline" accessibilityRole="header">
          {t('nutrition:facts.title')}
        </Text>
        {portionFor ? (
          <Text variant="footnote" color="secondary">
            {t('nutrition:facts.for', { text: portionFor })}
          </Text>
        ) : null}
      </View>

      <View style={styles.ringRow} accessibilityLiveRegion="polite">
        <Donut
          parts={macros.map(([key, g, , color]) => ({ value: missing.includes(`${key}_g`) ? 0 : g * (key === 'fat' ? 9 : 4), color }))}
          center={f.num(n.kcal)}
          centerUnit={t('nutrition:kcal')}
          accessibilityLabel={`${t('nutrition:portion.nutritionA11y')}: ${ringA11y}`}
        />
        <View style={styles.macros} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {macros.map(([key, g, pct, color]) => (
            <View key={key} style={styles.macroRow}>
              <View style={[styles.swatch, { backgroundColor: color }]} />
              <View style={styles.flex}>
                <Text variant="subheadline" weight="600">
                  {t(`nutrition:facts.macros.${key}`)}
                </Text>
                <Text variant="subheadline" color="secondary" style={styles.num}>
                  {gramsText(key, g)}
                </Text>
              </View>
              <Text variant="subheadline" weight="600" style={styles.num}>
                {pct != null ? t('nutrition:facts.pct', { pct: f.num(pct) }) : ''}
              </Text>
            </View>
          ))}
        </View>
      </View>
      {dayPct != null ? (
        <Text variant="footnote" color="secondary">
          {t('nutrition:portion.dayShare', { pct: f.num(dayPct) })}
        </Text>
      ) : null}

      {open ? (
        <View>
          {groups.map((g) => (
            <View key={g.section} style={styles.section}>
              {g.section !== 'macros' ? (
                <View style={[styles.sectionHead, { borderTopColor: colors.separator }]}>
                  <Text variant="footnote" color="secondary" weight="600" accessibilityRole="header" style={styles.flex}>
                    {t(`nutrition:facts.sections.${g.section}`)}
                  </Text>
                  {loadingMicros && (g.section === 'minerals' || g.section === 'vitamins') ? <ActivityIndicator size="small" color={colors.secondaryLabel} /> : null}
                </View>
              ) : null}
              {g.lines.map((l, i) => {
                const name = nameOf(l);
                const value = valueText(l);
                const sub = l.level === 1;
                const lineTop = g.section === 'macros' && i > 0 && !sub;
                return (
                  <View
                    key={l.key}
                    accessible
                    accessibilityLabel={[
                      `${name}: ${l.amount == null ? t('nutrition:portion.noData') : value}`,
                      l.dvPct != null ? t('nutrition:micros.dvA11y', { pct: f.num(l.dvPct) }) : null,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    style={[styles.row, sub && styles.sub, lineTop ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
                    <Text variant={sub ? 'subheadline' : 'body'} color={sub ? 'secondary' : 'label'} weight={l.bold ? '600' : undefined} style={styles.flex}>
                      {name}
                    </Text>
                    <Text variant={sub ? 'subheadline' : 'body'} color={l.amount == null ? 'secondary' : 'label'} weight={l.bold ? '700' : '600'} style={styles.num}>
                      {value}
                    </Text>
                    <Text variant="footnote" color="secondary" align="right" style={[styles.num, styles.dv]}>
                      {l.dvPct != null ? t('nutrition:micros.dv', { pct: f.num(l.dvPct) }) : ''}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
          {micros.isError ? (
            <Pressable accessibilityRole="button" onPress={() => micros.refetch()} style={styles.errorRow}>
              <Text variant="footnote" color="secondary" style={styles.flex}>
                {t('nutrition:facts.offline')}
              </Text>
              <Text variant="footnote" color="tint" weight="600">
                {t('nutrition:micros.retry')}
              </Text>
            </Pressable>
          ) : null}
          <View style={styles.notes}>
            {sources.map((s) => (
              <Text key={s} variant="footnote" color="secondary">
                {s}
              </Text>
            ))}
          </View>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint={open ? undefined : t('nutrition:facts.countA11y', { known: count.known, total: count.total })}
        onPress={toggle}
        style={({ pressed }) => [styles.toggle, { opacity: pressed ? 0.6 : 1 }]}>
        <Text variant="subheadline" color="tint" weight="600">
          {open ? t('nutrition:facts.hide') : t('nutrition:facts.showAll')}
        </Text>
        <SymbolIcon name={open ? 'chevron.up' : 'chevron.down'} size={13} color={colors.tint} weight="semibold" />
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  flex: { flex: 1 },
  head: { gap: 2 },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  macros: { flex: 1, gap: spacing.sm },
  macroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  num: { fontVariant: ['tabular-nums'] },
  section: { gap: 0 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, minHeight: 36, paddingVertical: 6 },
  sub: { paddingLeft: spacing.lg, minHeight: 30, paddingVertical: 4 },
  dv: { width: 46 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH },
  notes: { gap: spacing.xs, paddingTop: spacing.md },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minHeight: MIN_TOUCH },
});
