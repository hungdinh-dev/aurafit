import { coach, health, time } from '@aurafit/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { CAPTURE_BUTTON_CLEARANCE } from '@/features/capture/CaptureButton';
import { useCoachSettings, useCoachState, useDailyScore, useQuests } from '@/features/coach/api';
import { CharacterAvatar } from '@/features/coach/components/CharacterAvatar';
import { asAuraTier, asVoice, pickCoachLine } from '@/features/coach/insights';
import { localNowMin, localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { useTodayReadiness } from '@/features/coach/useTodayReadiness';
import { useTodayScore } from '@/features/coach/useTodayScore';
import { useAddWater } from '@/features/health/api';
import { slotForTime } from '@/features/nutrition/analysis';
import { useSavedFoods } from '@/features/nutrition/api';
import { NutritionCard } from '@/features/nutrition/components/NutritionCard';
import { WhatToEat } from '@/features/nutrition/components/WhatToEat';
import { useMyProfile } from '@/features/profile/api';
import { InstallBanner } from '@/features/pwa/components/InstallBanner';
import { useAuth } from '@/lib/auth';
import {
  Card,
  GlassButton,
  GroupedList,
  ListRow,
  Screen,
  SymbolIcon,
  Text,
  haptics,
  spacing,
  useTheme,
  MIN_TOUCH,
} from '@/ui';
import { useFocusRing } from '@/ui/glass';

const WATER_GLASS_ML = health.GLASS_PRESETS_ML[0];

/** Hôm nay (PRG-01, NUT-01, NUT-10, HLT-01, HLT-04, COA-01/02/04/06, WRK-06). */
export default function TodayScreen() {
  const { t } = useTranslation(['today', 'coach', 'health', 'tasks', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const { user } = useAuth();
  const canWrite = !!user;

  const today = localToday();
  const yesterday = time.addDays(today, -1);
  const nowMin = localNowMin();

  const profile = useMyProfile();
  const state = useCoachState();
  const settings = useCoachSettings();
  // Same hooks as the score / readiness explanations (screen 66), so the numbers always match.
  const live = useTodayScore(today);
  const readinessToday = useTodayReadiness(today);
  const day = live.nutrition;
  const water = live.water;
  const sleep = live.sleep;
  const addWater = useAddWater(today);
  const quests = useQuests(today);
  const saved = useSavedFoods();
  const yesterdayScore = useDailyScore(yesterday);
  const scoreRing = useFocusRing(colors.tint);

  const character = profile.data?.character === 'mira' ? 'mira' : 'kai';
  const charName = profile.data?.character_name ?? (character === 'mira' ? 'Mira' : 'Kai');
  const voice = asVoice(settings.data?.voice);
  const streak = state.data?.streak ?? 0;

  const waterTarget = live.waterTargetMl;
  const waterMl = water.data ?? 0;
  const tasks = live.tasks;
  const score = live.provisional;

  const mood = coach.deriveMood({
    today,
    localTimeMin: nowMin,
    scoreSoFar: score.total,
    lastNightSleepMin: sleep.data?.durationMin ?? null,
    waterMl,
    waterTargetMl: waterTarget,
    mealsLoggedToday: day.mealsLogged,
    streak,
    streakLostOn: state.data?.last_streak_lost_date ?? null,
  });
  const line = pickCoachLine({ mood, proteinLeftG: day.remaining?.protein_g ?? null, localTimeMin: nowMin });

  const readiness = readinessToday.result;

  const questsDone = (quests.data ?? []).filter((q) => q.completed_at).length;
  const questXp = (quests.data ?? []).reduce((s, q) => s + (q.completed_at ? q.xp_reward : 0), 0);
  const sleepHm = sleep.data ? f.hm(sleep.data.durationMin) : null;

  const refreshing = day.isLoading && !!user;
  const onRefresh = () => {
    day.refetch();
    void water.refetch();
    void sleep.refetch();
    void state.refetch();
    void quests.refetch();
  };

  return (
    <Screen
      title={t('today:title')}
      eyebrow={f.longDate(today)}
      bottomInset={CAPTURE_BUTTON_CLEARANCE}
      scrollProps={{ refreshControl: <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.tint} /> }}
      headerRight={
        <>
          <GlassButton
            symbol="flame.fill"
            label={String(streak)}
            color={colors.streak}
            accessibilityLabel={t('coach:streak', { count: streak })}
            onPress={() => router.push('/coach/quests')}
          />
          <GlassButton
            symbol="shield.fill"
            label={String(state.data?.shields ?? 0)}
            color={colors.shield}
            accessibilityLabel={t('coach:shieldsFragments', {
              shields: state.data?.shields ?? 0,
              fragments: state.data?.shield_fragments ?? 0,
            })}
            onPress={() => router.push('/coach/quests')}
          />
        </>
      }>
      {/* Web only: "install as an app" banner (screen 37), hidden once installed or dismissed. */}
      <InstallBanner placement="today" />
      {!user ? (
        <Card level="nested">
          <Text variant="footnote" color="secondary">
            {t('today:preview')}
          </Text>
        </Card>
      ) : null}

      {yesterdayScore.data?.result === 'excellent' ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/coach/celebrate')}
          style={({ pressed }) => [styles.banner, { backgroundColor: colors.tintSoft, opacity: pressed ? 0.7 : 1 }]}>
          <Text variant="subheadline" color="tint" weight="600" style={styles.flex}>
            {t('today:celebrateBanner')}
          </Text>
        </Pressable>
      ) : null}

      <View style={styles.hero}>
        <CharacterAvatar
          character={character}
          name={charName}
          mood={mood}
          aura={asAuraTier(state.data?.aura_tier)}
        />
        <View style={styles.heroText}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('today:scoreA11y', { score: score.total })}
            accessibilityHint={t('today:scoreHint')}
            onFocus={scoreRing.onFocus}
            onBlur={scoreRing.onBlur}
            onPress={() => {
              haptics.selection();
              router.push('/coach/score');
            }}
            style={({ pressed }) => [styles.scoreButton, { opacity: pressed ? 0.6 : 1 }, scoreRing.style]}>
            <View style={styles.scoreRow}>
              <Text variant="metricLarge">{score.total}</Text>
              <Text variant="headline" color="secondary">
                {t('today:scoreOutOf')}
              </Text>
              <SymbolIcon name="chevron.right" size={15} color="tertiary" weight="semibold" style={styles.scoreChevron} />
            </View>
            <Text variant="footnote" color={score.toExcellent === 0 ? 'tint' : 'secondary'}>
              {score.toExcellent === 0 ? t('today:excellentNow') : t('today:toExcellent', { count: score.toExcellent })}
            </Text>
            <Text variant="caption" color="tertiary">
              {t('today:provisional')}
            </Text>
          </Pressable>
          {state.data ? (
            <Text variant="footnote" weight="600">
              {t('today:auraLevel', { aura: t(`coach:aura.${asAuraTier(state.data.aura_tier)}`), level: state.data.level })}
            </Text>
          ) : null}
        </View>
      </View>

      <Card level="nested">
        <Text variant="subheadline">
          {t('coach:lineWithName', {
            name: charName,
            line:
              line.situation === 'protein_low'
                ? t(`coach:lines.${voice}.protein_low`, { grams: line.grams ?? 0 })
                : t(`coach:lines.${voice}.${line.situation}`),
          })}
        </Text>
      </Card>

      {day.isError ? (
        <Text variant="footnote" color="destructive">
          {t('today:loadError')}
        </Text>
      ) : null}
      {user && !day.isLoading && !day.targets ? (
        <Text variant="footnote" color="secondary">
          {t('today:noTargets')}
        </Text>
      ) : null}

      <NutritionCard
        consumed={day.consumed}
        targets={day.targets}
        footer={<WhatToEat remaining={day.remaining} foods={saved.data} slot={slotForTime(nowMin)} canLog={canWrite} />}
      />

      <GroupedList>
        <ListRow
          icon="drop.fill"
          iconColor={colors.icon.blue}
          title={t('health:water')}
          value={
            waterTarget
              ? t('today:waterValue', { value: f.liters(waterMl), target: f.liters(waterTarget) })
              : f.liters(waterMl)
          }
          trailing={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('today:addWaterA11y', { ml: WATER_GLASS_ML })}
              disabled={!canWrite}
              hitSlop={6}
              onPress={() => {
                haptics.light();
                addWater.mutate(WATER_GLASS_ML, { onError: () => haptics.error() });
              }}
              style={({ pressed }) => [
                styles.waterBtn,
                { backgroundColor: colors.tintSoft, opacity: !canWrite ? 0.4 : pressed ? 0.6 : 1 },
              ]}>
              <Text variant="subheadline" color="tint" weight="700">
                {t('today:addWater', { ml: WATER_GLASS_ML })}
              </Text>
            </Pressable>
          }
        />
        <ListRow
          icon="moon.fill"
          iconColor={colors.icon.indigo}
          title={t('health:sleep')}
          value={sleepHm ? t('today:sleepValue', sleepHm) : t('today:noData')}
          onPress={() => router.push('/health/log')}
        />
        <ListRow
          icon="figure.strengthtraining.traditional"
          iconColor={colors.icon.green}
          title={t('today:training')}
          subtitle={readiness.score != null ? t('today:readiness', { score: readiness.score }) : t('today:readinessUnknown')}
          accessibilityHint={t('coach:readinessInfo.hint')}
          onPress={() => router.push('/coach/readiness')}
        />
        <ListRow
          icon="checklist"
          iconColor={colors.icon.orange}
          title={t('coach:quests')}
          value={
            quests.data && quests.data.length > 0
              ? t('today:questsValue', { done: questsDone, total: quests.data.length, xp: questXp })
              : t('today:noData')
          }
          onPress={() => router.push('/coach/quests')}
        />
        <ListRow
          icon="leaf.fill"
          iconColor={colors.icon.mint}
          title={t('tasks:title')}
          value={tasks.total > 0 ? t('today:tasksValue', { done: tasks.done, total: tasks.total }) : undefined}
          onPress={() => router.push('/tasks')}
        />
      </GroupedList>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  heroText: { flex: 1, gap: spacing.xs },
  scoreButton: { gap: spacing.xs, borderRadius: 12, alignSelf: 'flex-start', minHeight: MIN_TOUCH },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  scoreChevron: { marginLeft: spacing.xs },
  banner: { borderRadius: 16, padding: spacing.md, minHeight: MIN_TOUCH, justifyContent: 'center' },
  waterBtn: {
    minHeight: 34,
    minWidth: 56,
    paddingHorizontal: spacing.md,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
