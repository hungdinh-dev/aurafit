import { coach, health, time } from '@aurafit/core';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { CAPTURE_BUTTON_CLEARANCE } from '@/features/capture/CaptureButton';
import { useCoachSettings, useCoachState, useDailyScore, useQuests } from '@/features/coach/api';
import { CharacterAvatar } from '@/features/coach/components/CharacterAvatar';
import { asAuraTier, asVoice, pickCoachLine } from '@/features/coach/insights';
import { localNowMin } from '@/features/coach/lib/clock';
import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import { useTodayReadiness } from '@/features/coach/useTodayReadiness';
import { useTodayScore } from '@/features/coach/useTodayScore';
import { MoveTargetCard } from '@/features/energy/components/MoveTargetCard';
import { useActivityBonusSetting } from '@/features/energy/useActivityBonusSetting';
import { useEnergyRange } from '@/features/energy/useDayEnergy';
import { useMoveTarget } from '@/features/energy/useMoveTarget';
import { useAddWater, useWeighIns } from '@/features/health/api';
import { TodaySupplementsRow, useTodaySupplements } from '@/features/health/components/TodaySupplementsRow';
import { slotForTime } from '@/features/nutrition/analysis';
import { useCurrentTargets, useFreeDays, useSavedFoods } from '@/features/nutrition/api';
import { NutritionCard, type NutritionScope } from '@/features/nutrition/components/NutritionCard';
import { WhatToEat } from '@/features/nutrition/components/WhatToEat';
import { useMyProfile } from '@/features/profile/api';
import { periodFor, periodForRange, toStatsParams, type StatsPeriod } from '@/features/progress/period';
import { InstallBanner } from '@/features/pwa/components/InstallBanner';
import { useTaskDefinitions, useTaskLogs } from '@/features/tasks/api';
import { dayTitleKind, shiftWeek } from '@/features/today/dates';
import { DateRangeSheet } from '@/features/today/components/DateRangeSheet';
import { DayStrip } from '@/features/today/components/DayStrip';
import { DeficitCard } from '@/features/today/components/DeficitCard';
import { MealsCard } from '@/features/today/components/MealsCard';
import { TodayHeaderActions, ViewingBar } from '@/features/today/components/TodayHeader';
import { rangeLabel } from '@/features/today/format';
import { figuresOf, targetsOn, weekBudgetView } from '@/features/today/summary';
import { useSelectedDay } from '@/features/today/useSelectedDay';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import {
  Card,
  FadeIn,
  GroupedList,
  LineIcon,
  ListRow,
  Screen,
  Skeleton,
  SkeletonCard,
  SkeletonGroup,
  SkeletonText,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
  MIN_TOUCH,
} from '@/ui';
import { useFocusRing } from '@/ui/glass';

const WATER_GLASS_ML = health.GLASS_PRESETS_ML[0];
/** CharacterAvatar geometry (its defaults), so the placeholder takes the same space. */
const AVATAR_SIZE = 104;
const AVATAR_HEIGHT = Math.round(AVATAR_SIZE * 1.15);
const AVATAR_BODY = Math.round(AVATAR_SIZE * 0.58);

/**
 * Hôm nay v2 (PRG-01, PRG-05/06, NUT-01, NUT-10, HLT-01, HLT-04, HLT-08, COA-01/02/04/06, WRK-06):
 * any past day through the 7-day strip and the date picker; every card shows the selected day. The
 * coach (avatar mood, line, celebration) always speaks about today.
 */
export default function TodayScreen() {
  const { t } = useTranslation(['today', 'coach', 'health', 'tasks', 'common']);
  const router = useRouter();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const f = useFormat();
  const { user } = useAuth();
  const canWrite = !!user;

  const nav = useSelectedDay();
  const { day: selected, today, isToday, minDay } = nav;
  const yesterday = time.addDays(today, -1);
  const nowMin = localNowMin();
  // Yesterday stays open (provisional score) until 03:00 (COA-01).
  const open = time.openDates(new Date(), deviceTimeZone()).includes(selected);

  const profile = useMyProfile();
  const state = useCoachState();
  const settings = useCoachSettings();
  // Same hooks as the score / readiness explanations (screen 66), so the numbers always match.
  // `todayLive` feeds the coach; `live` the selected day's cards (one cache when they are the same day).
  const todayLive = useTodayScore(today);
  const live = useTodayScore(selected);
  const readinessToday = useTodayReadiness(today);
  const day = live.nutrition;
  const water = live.water;
  const sleep = live.sleep;
  const addWater = useAddWater(selected);
  // Trend weight on the selected day (PRG-08 row; same 90-day window as the health log, shared cache).
  const weighIns = useWeighIns(90);
  const weightKg = health.trendOn(health.weightTrend(weighIns.data ?? [], { until: today }), selected);
  const quests = useQuests(selected);
  const saved = useSavedFoods();
  const yesterdayScore = useDailyScore(yesterday);
  const closedScore = useDailyScore(selected);
  // Same queries useTodayScore reads (shared cache) – only for their first-load flags.
  const taskDefs = useTaskDefinitions();
  const taskLogs = useTaskLogs(selected);
  const scoreRing = useFocusRing(colors.tint);
  const [pulling, setPulling] = useState(false);
  const [scope, setScope] = useState<NutritionScope>('day');
  const [pickerOpen, setPickerOpen] = useState(false);
  const supplements = useTodaySupplements(selected, isToday ? nowMin : time.MINUTES_PER_DAY);

  // One range query for the week of the selected day: strip dots, deficit bars, weekly budget.
  const week = time.weekRange(selected);
  const energy = useEnergyRange({ from: week.start, to: week.end });
  const bonusSetting = useActivityBonusSetting();
  const move = useMoveTarget(selected);
  const freeDays = useFreeDays(week.start, week.end);
  const targetHistory = useCurrentTargets();
  const row = energy.days.find((r) => r.day === selected) ?? null;
  const dayTargets = targetsOn(targetHistory.data?.history ?? [], selected) ?? day.targets;
  const kcalTarget = row?.energy?.targetKcal ?? (row?.planTargetKcal != null ? row.planTargetKcal + row.bonus.bonusKcal : null);
  const loggedDays = energy.isLoading ? undefined : new Set(energy.days.filter((r) => r.logged).map((r) => r.day));
  const weekView = energy.isLoading ? null : weekBudgetView(energy.days.map(figuresOf), today, dayTargets?.kcal ?? null);

  const character = profile.data?.character === 'mira' ? 'mira' : 'kai';
  const charName = profile.data?.character_name ?? (character === 'mira' ? 'Mira' : 'Kai');
  const voice = asVoice(settings.data?.voice);
  const streak = state.data?.streak ?? 0;
  const shields = state.data?.shields ?? 0;

  const waterTarget = live.waterTargetMl;
  const waterMl = water.data ?? 0;
  const tasks = live.tasks;

  const todayWater = todayLive.water.data ?? 0;
  const mood = coach.deriveMood({
    today,
    localTimeMin: nowMin,
    scoreSoFar: todayLive.provisional.total,
    lastNightSleepMin: todayLive.sleep.data?.durationMin ?? null,
    waterMl: todayWater,
    waterTargetMl: todayLive.waterTargetMl,
    mealsLoggedToday: todayLive.nutrition.mealsLogged,
    streak,
    streakLostOn: state.data?.last_streak_lost_date ?? null,
  });
  const line = pickCoachLine({ mood, proteinLeftG: todayLive.nutrition.remaining?.protein_g ?? null, localTimeMin: nowMin });

  const readiness = readinessToday.result;

  const questsDone = (quests.data ?? []).filter((q) => q.completed_at).length;
  const questXp = (quests.data ?? []).reduce((s, q) => s + (q.completed_at ? q.xp_reward : 0), 0);
  const sleepHm = sleep.data ? f.hm(sleep.data.durationMin) : null;

  // The selected day's score: today and still-open days are provisional; closed days show the
  // server's score (close-day), or none when the day was never scored.
  const closed = !open ? (closedScore.data?.total ?? null) : null;
  const score = open ? live.provisional.total : closed;

  // First load (isLoading: false for disabled queries, i.e. the signed-out preview) shows
  // skeletons shaped like the content; background refetches keep the current values.
  const tasksLoading = taskDefs.isLoading || taskLogs.isLoading;
  const scoreLoading = open ? live.isLoading || water.isLoading || sleep.isLoading || tasksLoading : closedScore.isLoading;
  const coachLoading = todayLive.isLoading || profile.isLoading || state.isLoading || settings.isLoading;

  const dateText = f.longDate(selected);
  const titleKind = dayTitleKind(selected, today);
  const title =
    titleKind === 'weekday'
      ? capitalize(new Intl.DateTimeFormat(f.locale, { weekday: 'long' }).format(dateFromLocal(selected)))
      : t(`today:day.${titleKind}`);
  const dayShort = t('today:viewing.dayShort', {
    weekday: t(`today:weekdayShort.${time.isoWeekday(selected)}`),
    date: f.dayMonth(selected),
  });
  const unlogged = !isToday && !day.isLoading && day.mealsLogged === 0;

  const openStats = (period: StatsPeriod) =>
    router.push({ pathname: '/progress/stats', params: toStatsParams(period) } as unknown as Href);

  // The spinner is pull-to-refresh feedback only; the first load shows skeletons instead.
  const onRefresh = () => {
    setPulling(true);
    day.refetch();
    void Promise.all([
      water.refetch(),
      sleep.refetch(),
      state.refetch(),
      quests.refetch(),
      qc.invalidateQueries({ queryKey: ['nutrition', 'intake'] }),
      qc.invalidateQueries({ queryKey: ['health', 'summaries'] }),
    ]).finally(() => setPulling(false));
  };

  const scoreA11y = scoreLoading
    ? t('common:loading')
    : isToday
      ? t('today:scoreA11y', { score: score ?? 0 })
      : score === null
        ? t('today:dayScoreNone', { date: dateText })
        : open
          ? t('today:dayScoreLiveA11y', { date: dateText, score })
          : t('today:dayScoreA11y', { date: dateText, score });

  return (
    <>
      <Screen
        title={title}
        eyebrow={dateText}
        bottomInset={CAPTURE_BUTTON_CLEARANCE}
        scrollProps={{ refreshControl: <RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={colors.tint} /> }}
        headerRight={
          <TodayHeaderActions
            onStats={() => openStats(periodFor('week', today))}
            onCalendar={() => setPickerOpen(true)}
            onNotifications={() =>
              void dialog.notify({ title: t('today:header.notifications'), message: t('today:header.notificationsSoon') })
            }
          />
        }>
        <DayStrip
          selected={selected}
          today={today}
          minDay={minDay}
          logged={loggedDays}
          onSelect={nav.select}
          onShiftWeek={(dir) => nav.select(shiftWeek(selected, dir, today, minDay))}
        />
        {!isToday ? <ViewingBar dayLabel={dayShort} onToday={nav.goToday} /> : null}

        {/* Web only: "install as an app" banner (screen 37), hidden once installed or dismissed. */}
        <InstallBanner placement="today" />
        {!user ? (
          <Card level="nested">
            <Text variant="footnote" color="secondary">
              {t('today:preview')}
            </Text>
          </Card>
        ) : null}

        {isToday && yesterdayScore.data?.result === 'excellent' ? (
          <FadeIn>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/coach/celebrate')}
              style={({ pressed }) => [styles.banner, { backgroundColor: colors.tintSoft, opacity: pressed ? 0.7 : 1 }]}>
              <Text variant="subheadline" color="tint" weight="600" style={styles.flex}>
                {t('today:celebrateBanner')}
              </Text>
            </Pressable>
          </FadeIn>
        ) : null}

        <View style={styles.hero}>
          {coachLoading ? (
            <SkeletonGroup style={styles.avatarSkeleton}>
              <Skeleton width={AVATAR_BODY} height={AVATAR_BODY} radius={radii.pill} />
            </SkeletonGroup>
          ) : (
            <FadeIn>
              <CharacterAvatar
                character={character}
                name={charName}
                mood={mood}
                aura={asAuraTier(state.data?.aura_tier)}
                size={AVATAR_SIZE}
              />
            </FadeIn>
          )}
          <View style={styles.heroText}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={scoreA11y}
              accessibilityHint={t('today:scoreHint')}
              accessibilityState={{ busy: scoreLoading }}
              onFocus={scoreRing.onFocus}
              onBlur={scoreRing.onBlur}
              onPress={() => {
                haptics.selection();
                router.push('/coach/score');
              }}
              style={({ pressed }) => [styles.scoreButton, { opacity: pressed ? 0.6 : 1 }, scoreRing.style]}>
              <Text variant="footnote" color="secondary">
                {t('today:dayScore')}
              </Text>
              {scoreLoading ? (
                <>
                  <View style={[styles.scoreRow, styles.scoreRowLoading]}>
                    <Skeleton width={72} height={44} radius={10} style={styles.scoreSkeleton} />
                    <Text variant="headline" color="secondary">
                      {t('today:scoreOutOf')}
                    </Text>
                    <SymbolIcon name="chevron.right" size={15} color="tertiary" weight="semibold" style={styles.scoreChevron} />
                  </View>
                  <SkeletonText variant="footnote" width={150} />
                </>
              ) : (
                <FadeIn style={styles.scoreBody}>
                  <View style={styles.scoreRow}>
                    <Text variant="metricLarge">{score === null ? '–' : String(score)}</Text>
                    <Text variant="headline" color="secondary">
                      {t('today:scoreOutOf')}
                    </Text>
                    <SymbolIcon name="chevron.right" size={15} color="tertiary" weight="semibold" style={styles.scoreChevron} />
                  </View>
                  {isToday ? (
                    <Text variant="footnote" color={live.provisional.toExcellent === 0 ? 'tint' : 'secondary'}>
                      {live.provisional.toExcellent === 0
                        ? t('today:excellentNow')
                        : t('today:toExcellent', { count: live.provisional.toExcellent })}
                    </Text>
                  ) : null}
                </FadeIn>
              )}
              {open ? (
                <Text variant="caption" color="tertiary">
                  {t('today:provisional')}
                </Text>
              ) : score !== null ? (
                <Text variant="caption" color="tertiary">
                  {t('today:closed')}
                </Text>
              ) : null}
            </Pressable>
            {/* Streak and shields sit next to the day score (PRG-05 §3). */}
            <View style={styles.badges}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('coach:streak', { count: streak })}
                onPress={() => router.push('/coach/quests')}
                style={({ pressed }) => [styles.badge, { opacity: pressed ? 0.5 : 1 }]}>
                <LineIcon name="flame.fill" variant="filled" size={20} color={colors.streak} />
                <Text variant="headline" color={colors.streak}>
                  {String(streak)}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('coach:shieldsFragments', { shields, fragments: state.data?.shield_fragments ?? 0 })}
                onPress={() => router.push('/coach/quests')}
                style={({ pressed }) => [styles.badge, { opacity: pressed ? 0.5 : 1 }]}>
                <LineIcon name="shield.fill" variant="filled" size={18} color={colors.shield} />
                <Text variant="headline" color={colors.shield}>
                  {String(shields)}
                </Text>
              </Pressable>
            </View>
            {state.isLoading ? (
              <SkeletonText variant="footnote" width={130} />
            ) : state.data ? (
              <FadeIn>
                <Text variant="footnote" weight="600">
                  {t('today:auraLevel', { aura: t(`coach:aura.${asAuraTier(state.data.aura_tier)}`), level: state.data.level })}
                </Text>
              </FadeIn>
            ) : null}
          </View>
        </View>

        {/* The coach talks about today only. */}
        {isToday ? (
          coachLoading ? (
            <SkeletonCard level="nested" heading={false} lines={2} />
          ) : (
            <FadeIn>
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
            </FadeIn>
          )
        ) : null}

        {day.isError || energy.isError ? (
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
          scope={scope}
          onScopeChange={setScope}
          consumed={day.consumed}
          targets={dayTargets}
          kcalTarget={kcalTarget}
          bonus={
            row
              ? { bonusKcal: row.bonus.bonusKcal, carbsG: row.bonus.carbsG, activeKcal: row.activeKcal, usualKcal: row.usual.usualKcal }
              : null
          }
          showBonus={bonusSetting.enabled}
          unlogged={unlogged}
          onBackfill={canWrite ? () => router.push({ pathname: '/food/add', params: { date: selected } }) : undefined}
          week={weekView}
          weekLabel={rangeLabel(week.start, week.end, f.dayMonth)}
          loading={day.isLoading}
          weekLoading={energy.isLoading}
          footer={
            isToday ? (
              <WhatToEat
                remaining={day.remaining}
                foods={saved.data}
                slot={slotForTime(nowMin)}
                canLog={canWrite}
                loading={day.isLoading || saved.isLoading}
              />
            ) : null
          }
        />

        <MealsCard
          meals={day.meals}
          loading={day.isLoading}
          isToday={isToday}
          canWrite={canWrite}
          onOpenMeal={(id) => router.push({ pathname: '/diary/meal/[id]', params: { id } })}
          onAdd={() => router.push({ pathname: '/food/add', params: { date: selected } })}
        />

        <DeficitCard
          rows={energy.days}
          selected={selected}
          today={today}
          freeDays={new Set((freeDays.data ?? []).map((d) => d.local_date))}
          loading={energy.isLoading}
          onSelect={nav.select}
          onDetails={() => openStats(periodFor('week', selected))}
        />

        {time.compareDates(selected, today) <= 0 ? (
          <MoveTargetCard
            target={move.target}
            trainingDay={move.trainingDay}
            steps={move.steps}
            walk={move.walk}
            onWalkChange={move.setWalk}
            isToday={isToday}
            loading={move.isLoading}
            onLogCardio={canWrite ? () => router.push('/health/cardio-log' as Href) : undefined}
          />
        ) : null}

        {/* Values still on first load get a pulsing bar (in `trailing`, so `chevron` is set explicitly). */}
        <GroupedList>
          <ListRow
            icon="drop.fill"
            iconColor={colors.icon.blue}
            title={t('health:water')}
            value={
              water.isLoading
                ? undefined
                : waterTarget
                  ? t('today:waterValue', { value: f.liters(waterMl), target: f.liters(waterTarget) })
                  : f.liters(waterMl)
            }
            trailing={
              <>
                {water.isLoading ? <SkeletonText variant="subheadline" width={88} /> : null}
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
              </>
            }
          />
          <ListRow
            icon="moon.fill"
            iconColor={colors.icon.indigo}
            title={t('health:sleep')}
            value={sleep.isLoading ? undefined : sleepHm ? t('today:sleepValue', sleepHm) : t('today:noData')}
            trailing={sleep.isLoading ? <SkeletonText variant="subheadline" width={64} /> : undefined}
            chevron
            onPress={() => router.push('/health/log')}
          />
          <ListRow
            icon="scalemass"
            title={t('health:weight')}
            value={weighIns.isLoading ? undefined : weightKg != null ? t('health:weightTrend.kg', { value: f.num(weightKg, 1) }) : t('today:noData')}
            trailing={weighIns.isLoading ? <SkeletonText variant="subheadline" width={64} /> : undefined}
            chevron
            onPress={() => router.push('/progress/weight' as Href)}
          />
          <ListRow
            icon="figure.strengthtraining.traditional"
            iconColor={colors.icon.green}
            title={t('today:training')}
            subtitle={
              !isToday
                ? undefined
                : readinessToday.isLoading
                  ? t('common:loading')
                  : readiness.score != null
                    ? t('today:readiness', { score: readiness.score })
                    : t('today:readinessUnknown')
            }
            value={
              energy.isLoading || !row
                ? undefined
                : row.activeKcal > 0
                  ? t('today:activityValue', { kcal: f.num(row.activeKcal) })
                  : t('today:restDay')
            }
            accessibilityHint={isToday ? t('coach:readinessInfo.hint') : undefined}
            onPress={isToday ? () => router.push('/coach/readiness') : undefined}
          />
          <ListRow
            icon="checklist"
            iconColor={colors.icon.orange}
            title={t('coach:quests')}
            value={
              quests.isLoading
                ? undefined
                : quests.data && quests.data.length > 0
                  ? t('today:questsValue', { done: questsDone, total: quests.data.length, xp: questXp })
                  : t('today:noData')
            }
            trailing={quests.isLoading ? <SkeletonText variant="subheadline" width={96} /> : undefined}
            chevron
            onPress={() => router.push('/coach/quests')}
          />
          <ListRow
            icon="leaf.fill"
            iconColor={colors.icon.mint}
            title={t('tasks:title')}
            value={!tasksLoading && tasks.total > 0 ? t('today:tasksValue', { done: tasks.done, total: tasks.total }) : undefined}
            trailing={tasksLoading ? <SkeletonText variant="subheadline" width={48} /> : undefined}
            chevron
            onPress={() => router.push('/tasks')}
          />
          {supplements ? (
            <TodaySupplementsRow
              today={selected}
              data={supplements}
              canWrite={canWrite}
              onOpen={() => router.push('/health/supplements' as Href)}
            />
          ) : null}
        </GroupedList>
      </Screen>

      {pickerOpen ? (
        <DateRangeSheet
          visible
          onClose={() => setPickerOpen(false)}
          today={today}
          minDay={minDay}
          initial={{ from: selected, to: selected }}
          onPickDay={(d) => {
            nav.select(d);
            setPickerOpen(false);
          }}
          onPickRange={(range) => {
            setPickerOpen(false);
            openStats(periodForRange(range.from, range.to, today));
          }}
        />
      ) : null}
    </>
  );
}

const capitalize = (s: string) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  heroText: { flex: 1, gap: spacing.xs },
  scoreButton: { gap: spacing.xxs, borderRadius: 12, alignSelf: 'flex-start', minHeight: MIN_TOUCH },
  scoreBody: { gap: spacing.xs },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  // Placeholder row: centred, and the 44-pt block + margins take the metricLarge line height (56).
  scoreRowLoading: { alignItems: 'center' },
  scoreSkeleton: { marginVertical: 6 },
  scoreChevron: { marginLeft: spacing.xs },
  badges: { flexDirection: 'row', gap: spacing.sm },
  badge: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  avatarSkeleton: { width: AVATAR_SIZE, height: AVATAR_HEIGHT, alignItems: 'center', justifyContent: 'center' },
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
