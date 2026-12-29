import { nutrition } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { useWaterToday } from '@/features/health/api';
import { useDayNutrition } from '@/features/nutrition/useDayNutrition';
import { resolveInputs, toCalculatorInput } from '@/features/tools/tdee';
import { useTdeePrefill } from '@/features/tools/useTdeePrefill';
import { Card, ListRow, PressScale, ProgressBar, SymbolIcon, Text, spacing, useTheme } from '@/ui';

import type { Article, L, Lang, Personal, Topic } from './content';

/** The article language: English only when the app is in English. */
export function useLang(): Lang {
  const { i18n } = useTranslation();
  return i18n.language === 'en' ? 'en' : 'vi';
}

export const pick = (text: L, lang: Lang) => text[lang] || text.vi;

/** Gradient fill behind a topic card / banner (dark in both themes, like a photo; white text on top). */
export function Gradient({ colors: [from, to] }: { colors: readonly [string, string] }) {
  const id = useId().replace(/:/g, '');
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" aria-hidden>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0.4">
          <Stop offset="0.35" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

/** Large topic card (K1). In the app this will carry a licensed photo; for now a gradient + big icon. */
export function TopicCard({ topic, meta, onPress }: { topic: Topic; meta: string; onPress: () => void }) {
  const lang = useLang();
  const title = pick(topic.title, lang);
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${meta}`}
      style={styles.topic}>
      <Gradient colors={topic.gradient} />
      <View style={styles.topicArt} aria-hidden>
        <SymbolIcon name={topic.icon} size={88} color="rgba(255,255,255,0.22)" />
      </View>
      <Text variant="title" color="#FFFFFF" numberOfLines={2}>
        {title}
      </Text>
      <Text variant="footnote" color="rgba(255,255,255,0.86)" numberOfLines={1}>
        {meta}
      </Text>
    </PressScale>
  );
}

/** One article in a list: title, "4 phút đọc · 3 nguồn", star when saved. */
export function ArticleRow({ article, saved }: { article: Article; saved: boolean }) {
  const { t } = useTranslation('handbook');
  const lang = useLang();
  const { colors } = useTheme();
  return (
    <ListRow
      title={pick(article.title, lang)}
      subtitle={`${t(`categories.${article.category}`)} · ${t('readMeta', { minutes: article.minutes, count: article.sources.length })}`}
      trailing={saved ? <SymbolIcon name="star.fill" size={15} color={colors.tint} /> : undefined}
      chevron
      onPress={() => router.push(`/handbook/article/${article.slug}` as Href)}
    />
  );
}

/** Round button on the article top row (save, share). */
export function RoundButton({
  symbol,
  label,
  onPress,
  active,
}: {
  symbol: 'star' | 'star.fill' | 'square.and.arrow.up';
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active === undefined ? undefined : { selected: active }}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.round, { backgroundColor: colors.surface, opacity: pressed ? 0.6 : 1 }]}>
      <SymbolIcon name={symbol} size={18} color={active ? colors.tint : colors.label} />
    </Pressable>
  );
}

/**
 * "Với bạn" (KNW-03): the article's numbers for this user, from the profile, plan and today's log.
 * Hidden when signed out or when the profile lacks what the box needs.
 */
export function PersonalBox({ kind }: { kind: Exclude<Personal, null> }) {
  const { t } = useTranslation('handbook');
  const { colors } = useTheme();
  const f = useFormat();
  const today = localToday();
  const state = useTdeePrefill();
  const day = useDayNutrition(today);
  const water = useWaterToday(today);
  const weight = state.prefill.latestWeight?.weightKg ?? state.prefill.values.weightKg ?? null;
  if (!state.signedIn || state.loading) return null;

  let body: React.ReactNode = null;
  if (kind === 'protein' && weight) {
    // 1.6–2.2 g/kg/day (Morton 2018, ISSN 2017); ~0.4 g/kg per meal (Schoenfeld & Aragon 2018).
    const low = Math.round(weight * 1.6);
    const high = Math.round(weight * 2.2);
    const target = day.targets?.protein_g ?? null;
    const eaten = Math.round(day.consumed.protein_g);
    body = (
      <>
        <Text variant="metric">{t('personal.proteinRange', { low: f.num(low), high: f.num(high) })}</Text>
        <Text variant="subheadline">{t('personal.perMeal', { grams: f.num(Math.round(weight * 0.4)) })}</Text>
        {target ? (
          <>
            <Text variant="subheadline">
              {t('personal.proteinToday', {
                eaten: f.num(eaten),
                target: f.num(Math.round(target)),
              })}
            </Text>
            <ProgressBar
              progress={Math.min(1, eaten / target)}
              color={colors.data.protein}
              accessibilityLabel={t('personal.proteinToday', {
                eaten: f.num(eaten),
                target: f.num(Math.round(target)),
              })}
            />
          </>
        ) : null}
      </>
    );
  } else if (kind === 'water') {
    const sex = state.prefill.values.sex;
    // EFSA 2010 total water: 2.0 L women, 2.5 L men (food included).
    const litres = sex === 'male' ? 2.5 : sex === 'female' ? 2.0 : null;
    body = (
      <>
        {litres ? <Text variant="metric">{t('personal.waterTotal', { litres: f.num(litres, 1) })}</Text> : null}
        <Text variant="subheadline">
          {water.data != null ? t('personal.waterToday', { ml: f.num(water.data) }) : t('personal.waterNone')}
        </Text>
      </>
    );
  } else if (kind === 'energy' && state.prefill.missing.length === 0) {
    const tdee = nutrition.calculateEnergy(toCalculatorInput(resolveInputs({}, state.prefill.values))).tdeeKcal;
    const target = state.currentKcal;
    body = (
      <>
        <Text variant="metric">{t('personal.tdee', { kcal: f.num(Math.round(tdee / 10) * 10) })}</Text>
        {target ? (
          <Text variant="subheadline">
            {target < tdee
              ? t('personal.deficit', {
                  target: f.num(target),
                  gap: f.num(Math.round((tdee - target) / 10) * 10),
                })
              : t('personal.noDeficit', { target: f.num(target) })}
          </Text>
        ) : null}
      </>
    );
  }
  if (!body) return null;

  return (
    <Card style={[styles.personal, { backgroundColor: colors.tintSoft }]}>
      <View style={styles.personalHead}>
        <Text variant="headline" accessibilityRole="header">
          {t('personal.title')}
        </Text>
        {weight ? (
          <Text variant="footnote" color="secondary">
            {t('personal.weight', { kg: f.num(weight, 1) })}
          </Text>
        ) : null}
      </View>
      {body}
      {kind !== 'water' ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push('/plan/details' as Href)}
          hitSlop={8}
          style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="subheadline" weight="600" color="tint">
            {t('personal.openPlan')}
          </Text>
          <SymbolIcon name="chevron.right" size={13} color="tint" weight="semibold" />
        </Pressable>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  topic: {
    height: 128,
    borderRadius: 22,
    overflow: 'hidden',
    padding: spacing.lg,
    justifyContent: 'flex-end',
    gap: 2,
  },
  topicArt: {
    position: 'absolute',
    right: spacing.lg,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personal: { gap: spacing.sm, padding: spacing.lg },
  personalHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 44,
    alignSelf: 'flex-start',
  },
});
