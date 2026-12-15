import { nutrition, time } from '@aurafit/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { useFormat } from '@/features/coach/lib/format';
import { useDeleteGroceryCheck, useGroceryChecks, useMealPlan, useSetGroceryCheck, weekStartOf } from '@/features/mealplan/api';
import { IconToggle } from '@/features/mealplan/components';
import { WEEKDAY_KEYS, marketText, moneyText, qtyText, weightText } from '@/features/mealplan/format';
import { Note } from '@/features/tools/components';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useLanguage } from '@/i18n';
import {
  Button,
  Card,
  MIN_TOUCH,
  ProgressBar,
  Screen,
  SkeletonCard,
  SkeletonText,
  SymbolIcon,
  Text,
  TextField,
  dialog,
  haptics,
  spacing,
  useTheme,
} from '@/ui';

function resolveWeek(raw: unknown): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return typeof v === 'string' && time.isValidLocalDate(v) ? time.startOfWeek(v) : weekStartOf();
}

type Line = {
  key: string;
  name: string;
  amount: string;
  sub: string;
  aisle: nutrition.GroceryAisle;
  costVnd: number | null;
  custom: boolean;
};

/** Đi chợ – Grocery design (screen 52 · PLN-05): the week's ingredients by aisle, bought / at-home marks, share. */
export default function GroceryScreen() {
  const { t } = useTranslation(['mealplan', 'common']);
  const [lang] = useLanguage();
  const { colors } = useTheme();
  const fmt = useFormat();
  const params = useLocalSearchParams<{ week?: string }>();
  const weekStart = resolveWeek(params.week);
  const plan = useMealPlan(weekStart);
  const planId = plan.data?.plan.id ?? null;
  const checks = useGroceryChecks(planId);
  const setCheck = useSetGroceryCheck(planId);
  const deleteCheck = useDeleteGroceryCheck(planId);
  const [draft, setDraft] = useState('');
  const [closed, setClosed] = useState<string[]>([]);
  useDocumentTitle(`${t('grocery.title')} · ${t('common:appName')}`);

  const settings = plan.data?.settings ?? nutrition.DEFAULT_MEAL_PLAN_SETTINGS;
  const list = useMemo(() => nutrition.groceryList(plan.data?.items ?? [], { people: settings.people }), [plan.data, settings.people]);
  const marks = useMemo(() => new Map((checks.data ?? []).map((c) => [c.item_key, c])), [checks.data]);
  const dates = nutrition.planWeekDates(weekStart);

  const lines: Line[] = useMemo(() => {
    const week = nutrition.planWeekDates(weekStart);
    const dayShort = (d: string) => t(WEEKDAY_KEYS[week.indexOf(d)] ?? WEEKDAY_KEYS[0]);
    const out: Line[] = list.lines.map((l) => {
      const amount = l.food
        ? `${qtyText((l.servings ?? 0) * l.food.serving.qty, lang === 'en' ? '.' : ',')} ${nutrition.servingUnitLabel(l.food.serving, l.servings ?? 0, lang)}`
        : l.market
          ? marketText(l.market, t, lang)
          : weightText(l.grams, l.liquid, lang);
      const days = [...new Set(l.uses.map((u) => u.date))].sort().map(dayShort);
      const dishes = [...new Set(l.uses.map((u) => (lang === 'en' ? u.nameEn : u.name)))];
      const usesText = `${dishes.slice(0, 2).join(', ')}${dishes.length > 2 ? ` +${dishes.length - 2}` : ''} · ${days.join(', ')}`;
      return {
        key: l.key,
        name: lang === 'en' ? l.nameEn : l.name,
        amount,
        sub: `${l.market || l.food ? `${weightText(l.grams, l.liquid, lang)} · ` : ''}${usesText}`,
        aisle: l.aisle,
        costVnd: l.costVnd,
        custom: false,
      };
    });
    for (const c of checks.data ?? []) {
      if (!c.item_key.startsWith('custom:') || !c.label) continue;
      out.push({ key: c.item_key, name: c.label, amount: '', sub: t('grocery.customSub'), aisle: 'other', costVnd: null, custom: true });
    }
    return out;
  }, [list, checks.data, lang, t, weekStart]);

  if (plan.isLoading) {
    return (
      <>
        <BackHeader />
        <Screen title={t('grocery.title')}>
          <SkeletonCard style={styles.skeleton}>
            <SkeletonText variant="title" width="40%" />
            <SkeletonText variant="subheadline" lines={2} />
          </SkeletonCard>
        </Screen>
      </>
    );
  }

  if (!plan.data) {
    return (
      <>
        <BackHeader />
        <Screen title={t('grocery.title')}>
          <Note text={t('grocery.noPlan')} />
          <Button title={t('week.create')} onPress={() => router.replace({ pathname: '/meal-plan/setup', params: { week: weekStart } })} />
        </Screen>
      </>
    );
  }

  const isHome = (k: string) => !!marks.get(k)?.at_home;
  const isBought = (k: string) => !isHome(k) && !!marks.get(k)?.checked;
  const need = lines.filter((l) => !isHome(l.key));
  const bought = need.filter((l) => isBought(l.key));
  const left = need.filter((l) => !isBought(l.key));
  const total = need.reduce((s, l) => s + (l.costVnd ?? 0), 0);
  const leftCost = left.reduce((s, l) => s + (l.costVnd ?? 0), 0);
  const budgetWeek = settings.budgetVnd * 7;

  const share = async () => {
    const text = nutrition.groceryShareText(
      t('grocery.shareTitle', { range: `${fmt.dayMonth(dates[0]!)} – ${fmt.dayMonth(dates[6]!)}` }),
      left.map((l) => ({ name: l.name, amount: l.amount || '1' })),
    );
    try {
      await Share.share({ message: text, title: t('grocery.title') });
    } catch {
      // Web without the Web Share API: copy instead.
      try {
        await navigator.clipboard.writeText(text);
        void dialog.notify({ title: t('grocery.copied', { count: left.length }) });
      } catch {
        void dialog.notify({ title: t('errors.generic') });
      }
    }
  };

  const addCustom = () => {
    const label = draft.trim().slice(0, 80);
    if (!label) return;
    setCheck.mutate({ item_key: `custom:${Date.now().toString(36)}`, label, checked: false });
    setDraft('');
    haptics.success();
  };

  return (
    <>
      <BackHeader />
      <Screen title={t('grocery.title')}>
        <Text variant="subheadline" color="secondary">
          {t('grocery.lead', { range: `${fmt.dayMonth(dates[0]!)} – ${fmt.dayMonth(dates[6]!)}`, count: settings.people })}
        </Text>

        <Card style={styles.summary}>
          <View style={styles.rowBaseline}>
            <Text variant="metricLarge">{bought.length}</Text>
            <Text variant="subheadline" color="secondary">{t('grocery.boughtOf', { need: need.length })}</Text>
            {lines.length - need.length > 0 ? (
              <Text variant="caption" color="secondary" style={styles.pushRight}>
                {t('grocery.atHomeCount', { count: lines.length - need.length })}
              </Text>
            ) : null}
          </View>
          <ProgressBar progress={need.length ? bought.length / need.length : 0} accessibilityLabel={t('grocery.progressA11y', { bought: bought.length, need: need.length })} />
          <View style={styles.costRow}>
            <View style={styles.flex}>
              <Text variant="caption" color="secondary">
                {t('grocery.estimate')}
              </Text>
              <Text variant="headline">{moneyText(total, lang)}</Text>
              {settings.budgetVnd > 0 ? (
                <Text variant="caption" color={total <= budgetWeek ? 'secondary' : 'warning'}>
                  {total <= budgetWeek
                    ? t('grocery.inBudget', { money: moneyText(budgetWeek, lang) })
                    : t('grocery.overBudget', { money: moneyText(total - budgetWeek, lang) })}
                </Text>
              ) : null}
            </View>
            <View style={styles.flex}>
              <Text variant="caption" color="secondary">
                {t('grocery.left')}
              </Text>
              <Text variant="headline">{moneyText(leftCost, lang)}</Text>
              <Text variant="caption" color="secondary">
                {t('grocery.leftItems', { count: left.length })}
              </Text>
            </View>
          </View>
          <Button title={t('grocery.share')} variant="tinted" symbol="square.and.arrow.up" disabled={left.length === 0} onPress={() => void share()} />
        </Card>

        <View style={styles.addRow}>
          <TextField
            style={styles.flex}
            accessibilityLabel={t('grocery.addLabel')}
            placeholder={t('grocery.addPlaceholder')}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={addCustom}
            returnKeyType="done"
          />
          <Button title={t('grocery.add')} size="medium" variant="gray" disabled={!draft.trim()} onPress={addCustom} />
        </View>

        {list.lines.length === 0 ? <Note text={t('grocery.nothing', { count: list.eatOutCount })} /> : null}

        {[...nutrition.GROCERY_AISLES].map((aisle) => {
          const group = lines.filter((l) => l.aisle === aisle);
          if (group.length === 0) return null;
          const gNeed = group.filter((l) => !isHome(l.key));
          const gBought = gNeed.filter((l) => isBought(l.key)).length;
          const gCost = gNeed.reduce((s, l) => s + (l.costVnd ?? 0), 0);
          const open = !closed.includes(aisle);
          const done = gNeed.length > 0 && gBought === gNeed.length;
          return (
            <Card key={aisle} padding={0}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                aria-expanded={open}
                accessibilityLabel={t(`aisles.${aisle}`)}
                onPress={() => setClosed((c) => (open ? [...c, aisle] : c.filter((x) => x !== aisle)))}
                style={({ pressed }) => [styles.groupHead, pressed && { opacity: 0.6 }]}>
                <View style={styles.flex}>
                  <Text variant="headline">{t(`aisles.${aisle}`)}</Text>
                  <Text variant="caption" color="secondary">
                    {[
                      t('grocery.groupBought', { bought: gBought, need: gNeed.length }),
                      group.length - gNeed.length > 0 ? t('grocery.atHomeCount', { count: group.length - gNeed.length }) : null,
                      gCost > 0 ? `≈ ${moneyText(gCost, lang)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                {done ? (
                  <Text variant="caption" weight="600" color="tint">
                    {t('grocery.done')}
                  </Text>
                ) : null}
                <SymbolIcon name={open ? 'chevron.up' : 'chevron.down'} size={14} color={colors.tertiaryLabel} />
              </Pressable>
              {open
                ? group.map((l) => {
                    const home = isHome(l.key);
                    const got = isBought(l.key);
                    return (
                      <View key={l.key} style={[styles.line, { borderTopColor: colors.separator }]}>
                        <Pressable
                          accessibilityRole="checkbox"
                          aria-checked={got}
                          accessibilityState={{ checked: got, disabled: home }}
                          accessibilityLabel={`${l.name}${l.amount ? `, ${l.amount}` : ''}`}
                          disabled={home}
                          onPress={() => {
                            haptics.selection();
                            setCheck.mutate({ item_key: l.key, checked: !got });
                          }}
                          style={({ pressed }) => [styles.lineMain, pressed && { opacity: 0.6 }]}>
                          <SymbolIcon
                            name={got ? 'checkmark.circle.fill' : 'circle'}
                            size={22}
                            color={got ? colors.tintText : home ? colors.separator : colors.tertiaryLabel}
                          />
                          <View style={styles.flex}>
                            <View style={styles.lineHead}>
                              <Text
                                variant="subheadline"
                                weight="600"
                                color={home || got ? 'secondary' : 'label'}
                                style={[styles.flex, home && styles.strike]}>
                                {l.name}
                              </Text>
                              {l.amount ? (
                                <Text variant="subheadline" color={home || got ? 'secondary' : 'label'}>
                                  {l.amount}
                                </Text>
                              ) : null}
                            </View>
                            <Text variant="caption" color="secondary">
                              {home ? `${t('grocery.atHome')} · ${l.sub}` : l.sub}
                            </Text>
                          </View>
                        </Pressable>
                        {l.custom ? (
                          <IconToggle symbol="trash" label={t('grocery.removeA11y', { name: l.name })} onPress={() => deleteCheck.mutate(l.key)} />
                        ) : (
                          <IconToggle
                            symbol={home ? 'house.fill' : 'house'}
                            selected={home}
                            label={t(home ? 'grocery.notHomeA11y' : 'grocery.homeA11y', { name: l.name })}
                            onPress={() => setCheck.mutate({ item_key: l.key, at_home: !home })}
                          />
                        )}
                      </View>
                    );
                  })
                : null}
            </Card>
          );
        })}

        <Text variant="caption" color="secondary">
          {t('grocery.footnote')}
        </Text>
        {list.eatOutCount > 0 ? (
          <Text variant="caption" color="secondary">
            {t('grocery.eatOut', { count: list.eatOutCount })}
          </Text>
        ) : null}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pushRight: { marginLeft: 'auto' },
  skeleton: { gap: spacing.sm, padding: spacing.lg },
  summary: { gap: spacing.md },
  rowBaseline: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  costRow: { flexDirection: 'row', gap: spacing.md },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.lg, minHeight: MIN_TOUCH },
  line: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, paddingRight: spacing.xs },
  lineMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg, paddingVertical: spacing.sm, minHeight: MIN_TOUCH },
  lineHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  strike: { textDecorationLine: 'line-through' },
});
