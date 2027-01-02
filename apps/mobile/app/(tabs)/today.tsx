import { coach, health, time } from '@aurafit/core';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { CAPTURE_BUTTON_CLEARANCE } from '@/features/capture/CaptureButton';
import { useCoachSettings, useCoachState, useDailyScore, useQuests } from '@/features/coach/api';
import { CharacterAvatar } from '@/features/coach/components/CharacterAvatar';
import { useNoScoreText, usePartList } from '@/features/coach/components/ScoreParts';
import { asAuraTier, asVoice, pickCoachLine } from '@/features/coach/insights';
import { localNowMin } from '@/features/coach/lib/clock';
import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import {
  excellentStatus,
  noScoreReason,
  shownCoverage,
  viewFromClosedRow,
  viewFromProvisional,
} from '@/features/coach/scoreBreakdown';
import { useTodayReadiness } from '@/features/coach/useTodayReadiness';
import { useTodayScore } from '@/features/coach/useTodayScore';
import { MoveCard } from '@/features/energy/components/MoveCard';
import { useActivityBonusSetting } from '@/features/energy/useActivityBonusSetting';
import { useEnergyRange } from '@/features/energy/useDayEnergy';
import { useMoveTarget } from '@/features/energy/useMoveTarget';
import { useAddWater, useRemoveWater, useWeighIns } from '@/features/health/api';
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
import { DayNotice } from '@/features/today/components/DayNotice';
import { DayStrip } from '@/features/today/components/DayStrip';
import { DeficitCard } from '@/features/today/components/DeficitCard';
import { HolidayNotice } from '@/features/today/components/HolidayNotice';
import { MealsCard } from '@/features/today/components/MealsCard';
import { UndoToast } from '@/features/nutrition/components/UndoToast';
import { useDeleteItemWithUndo, useMoveMealItemWithUndo } from '@/features/nutrition/useMealActions';
import { TodayHeaderActions, ViewingBar } from '@/features/today/components/TodayHeader';
import { noteKeys } from '@/features/notes/api';
import { NotesCard } from '@/features/notes/components/NotesCard';
import { NOTIFICATIONS_ROUTE } from '@/features/notifications/routes';
import { useNotificationBell } from '@/features/notifications/useReminderSync';
import { useHideNumbers } from '@/features/rest/api';
import { rangeLabel } from '@/features/today/format';
import { figuresOf, targetsOn, weekBudgetView } from '@/features/today/summary';
import { isTrainingLeft, trainingStatus } from '@/features/today/trainingStatus';
import { useSelectedDay } from '@/features/today/useSelectedDay';
import { weekKeys } from '@/features/week/api';
import { TodayPrompt } from '@/features/week/components/TodayPrompt';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { useWorkoutStore } from '@/features/workout/store';
import { isShortOn } from '@/features/workout/train/shortVersion';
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
  SkeletonGroup,
  SkeletonText,
  SymbolIcon,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
  MIN_TOUCH,
} from '@/ui';
import { useFocusRing } from '@/ui/glass';

const WATER_GLASS_ML = health.GLASS_PRESETS_ML[0];
/** CharacterAvatar geometry at the compact header size, so the placeholder takes the same space. */
const AVATAR_SIZE = 72;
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
  const noScoreText = useNoScoreText();
  const partList = usePartList();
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
  const moveItem = useMoveMealItemWithUndo();
  const deleteItem = useDeleteItemWithUndo();
  const water = live.water;
  const sleep = live.sleep;
  const addWater = useAddWater(selected);
  const removeWater = useRemoveWater(selected);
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
  // The day's plan (same source as the Train tab), so no card calls a scheduled day a rest day.
  const plan = live.plan;
  const planned = plan.started ? plan.planned : null;
  const move = useMoveTarget(selected);
  const freeDays = useFreeDays(week.start, week.end);
  const targetHistory = useCurrentTargets();
  const row = energy.days.find((r) => r.day === selected) ?? null;
  const training = trainingStatus({
    isToday,
    planned,
    completed: plan.training.completed,
    doneName: plan.done?.name ?? null,
    sport: plan.sport,
    activeKcal: row?.activeKcal ?? 0,
    trainingDay: move.trainingDay,
  });
  const { sportName } = useDayLabels();
  const isShort = isShortOn(useWorkoutStore((s) => s.shortDate), selected, plan.exercises);
  const dayTargets = targetsOn(targetHistory.data?.history ?? [], selected) ?? day.targets;
  const kcalTarget = row?.energy?.targetKcal ?? (row?.planTargetKcal != null ? row.planTargetKcal + row.bonus.bonusKcal : null);
  const loggedDays = energy.isLoading ? undefined : new Set(energy.days.filter((r) => r.logged).map((r) => r.day));
  const weekView = energy.isLoading ? null : weekBudgetView(energy.days.map(figuresOf), today, dayTargets?.kcal ?? null);

  const character = profile.data?.character === 'mira' ? 'mira' : 'kai';
  const charName = profile.data?.character_name ?? (character === 'mira' ? 'Mira' : 'Kai');
  const voice = asVoice(settings.data?.voice);
  const streak = state.data?.streak ?? 0;
  // NTF-01 bell (also creates due in-app reminders) and COA-10 hide numbers / scores.
  const unread = useNotificationBell();
  const hide = useHideNumbers();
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
    mealsLoggedToday: todayLive.facts.mealsLogged,
    streak,
    streakLostOn: state.data?.last_streak_lost_date ?? null,
  });
  const line = pickCoachLine({ mood, proteinLeftG: todayLive.nutrition.remaining?.protein_g ?? null, localTimeMin: nowMin });

  const readiness = readinessToday.result;

  const questsDone = (quests.data ?? []).filter((q) => q.completed_at).length;
  const questXp = (quests.data ?? []).reduce((s, q) => s + (q.completed_at ? q.xp_reward : 0), 0);
  const sleepHm = sleep.data ? f.hm(sleep.data.durationMin) : null;

  // The selected day's score: today and still-open days are provisional; closed days show the
  // server's score (close-day). None when no food was logged, or when the day was never scored.
  const scoreView = open
    ? viewFromProvisional(selected, live.provisional.score, live.freeDay.kind, live.facts)
    : closedScore.data
      ? viewFromClosedRow(closedScore.data)
      : null;
  const score = scoreView?.total ?? null;
  const noScore = scoreView ? noScoreReason(scoreView, today, live.facts) : null;
  const coverage = scoreView ? shownCoverage(scoreView) : null;

  // First load (isLoading: false for disabled queries, i.e. the signed-out preview) shows
  // skeletons shaped like the content; background refetches keep the current values.
  const tasksLoading = taskDefs.isLoading || taskLogs.isLoading;
  const scoreLoading = open ? live.isLoading : closedScore.isLoading || (noScore !== null && day.isLoading);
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
  const trainingText = (() => {
    switch (training.kind) {
      case 'planned':
        return isShort
          ? t('today:trainingShort', { name: training.name })
          : t('today:trainingPlanned', { name: training.name, count: training.exercises });
      case 'done':
        return training.name ? t('today:trainingDone', { name: training.name }) : t('today:trainingDoneFree');
      case 'missed':
        return t('today:trainingMissed', { name: training.name });
      case 'active':
        return t('today:activityValue', { kcal: f.num(training.kcal) });
      case 'sport':
        return sportName(training.sport);
      case 'trainingDay':
        return training.missed
          ? t('today:trainingMissed', { name: t('today:moveCard.trainingDay') })
          : t('today:moveCard.trainingDay');
      case 'rest':
        return t('today:restDay');
    }
  })();
  const unlogged = !isToday && !day.isLoading && live.facts.mealsLogged === 0;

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
      qc.invalidateQueries({ queryKey: noteKeys.all }),
      qc.invalidateQueries({ queryKey: weekKeys.all }),
    ]).finally(() => setPulling(false));
  };

  // One caption under the score: how far from "excellent" today, else provisional / closed. Without a
  // score: what is needed for one.
  const star = isToday && scoreView ? excellentStatus(scoreView) : null;
  const starText =
    star === null
      ? null
      : star.kind === 'reached'
        ? t('today:excellentNow')
        : star.kind === 'points_left'
          ? t('today:toExcellentShort', { count: star.points })
          : t('today:excellentLogFirst', { parts: partList(star.parts) });
  const scoreNote = noScore
    ? noScoreText(noScore, selected)
    : starText
      ? [starText, t('today:provisionalShort')].join(' · ')
      : open
        ? t('today:provisional')
        : score !== null
          ? t('today:closed')
          : null;
  const coverageText = coverage !== null ? t('coach:scoreInfo.coverage', { pct: coverage }) : null;

  const scoreA11y = scoreLoading
    ? t('common:loading')
    : score === null
      ? [t('today:dayScoreNone', { date: dateText }), scoreNote].filter(Boolean).join('. ')
      : [
          isToday
            ? t('today:scoreA11y', { score })
            : t(open ? 'today:dayScoreLiveA11y' : 'today:dayScoreA11y', { date: dateText, score }),
          coverageText,
        ]
          .filter(Boolean)
          .join('. ');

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
            onNotifications={() => router.push(NOTIFICATIONS_ROUTE)}
            unread={unread}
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
        {isToday && user && !coachLoading ? (
          <DayNotice key={user.id} userId={user.id} today={today} streak={streak} floorKcal={todayLive.nutrition.floorKcal} />
        ) : null}
        {isToday && user ? <HolidayNotice key={`holiday-${user.id}`} userId={user.id} today={today} /> : null}
        {isToday && user ? <TodayPrompt key={user.id} userId={user.id} today={today} /> : null}

        {/* Compact header (canvas H1): avatar, day score, streak and shields on one row; the coach's
            line under it, about today only. Aura and level live on the Tôi tab. */}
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
          {hide.hideScores ? <View style={styles.flexFill} /> : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={scoreA11y}
            accessibilityHint={t('today:scoreHint')}
            accessibilityState={{ busy: scoreLoading }}
            onFocus={scoreRing.onFocus}
            onBlur={scoreRing.onBlur}
            onPress={() => {
              haptics.selection();
              router.push(isToday ? '/coach/score' : { pathname: '/coach/score', params: { date: selected } });
            }}
            style={({ pressed }) => [styles.scoreButton, { opacity: pressed ? 0.6 : 1 }, scoreRing.style]}>
            <Text variant="footnote" color="secondary">
              {t('today:dayScore')}
            </Text>
            {scoreLoading ? (
              <>
                <Skeleton width={64} height={28} radius={8} style={styles.scoreSkeleton} />
                <SkeletonText variant="caption" width={120} />
              </>
            ) : (
              <FadeIn>
                <View style={styles.scoreRow}>
                  {noScore && !open ? (
                    <Text variant="headline" style={styles.noScore}>
                      {t('coach:scoreInfo.result.incomplete')}
                    </Text>
                  ) : (
                    <Text variant="metric">{score === null ? '–' : String(score)}</Text>
                  )}
                  {score !== null ? (
                    <Text variant="subheadline" color="secondary">
                      {t('today:scoreOutOf')}
                    </Text>
                  ) : null}
                  <SymbolIcon name="chevron.right" size={13} color="tertiary" weight="semibold" style={styles.scoreChevron} />
                </View>
                {scoreNote ? (
                  <Text variant="caption" color={star?.kind === 'reached' ? 'tint' : 'tertiary'} numberOfLines={3}>
                    {scoreNote}
                  </Text>
                ) : null}
                {coverageText ? (
                  <Text variant="caption" color="tertiary">
                    {coverageText}
                  </Text>
                ) : null}
              </FadeIn>
            )}
          </Pressable>
          )}
          {/* Streak and shields sit next to the day score (PRG-05 §3). */}
          {hide.hideScores ? null : (
          <View style={styles.badges}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('coach:streak', { count: streak })}
              onPress={() => router.push('/coach/quests')}
              style={({ pressed }) => [styles.badge, { opacity: pressed ? 0.5 : 1 }]}>
              <LineIcon name="flame.fill" variant="filled" size={18} color={colors.streak} />
              <Text variant="headline" color={colors.streak}>
                {String(streak)}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('coach:shieldsFragments', { shields, fragments: state.data?.shield_fragments ?? 0 })}
              onPress={() => router.push('/coach/quests')}
              style={({ pressed }) => [styles.badge, { opacity: pressed ? 0.5 : 1 }]}>
              <LineIcon name="shield.fill" variant="filled" size={16} color={colors.shield} />
              <Text variant="headline" color={colors.shield}>
                {String(shields)}
              </Text>
            </Pressable>
          </View>
          )}
        </View>

        {/* The coach talks about today only: one short line, no card. */}
        {isToday ? (
          coachLoading ? (
            <SkeletonText variant="footnote" width="80%" />
          ) : (
            <FadeIn>
              <Text variant="footnote" color="secondary" numberOfLines={2} style={styles.coachLine}>
                {t('coach:lineWithName', {
                  name: charName,
                  line:
                    line.situation === 'protein_low'
                      ? t(`coach:lines.${voice}.protein_low`, { grams: line.grams ?? 0 })
                      : t(`coach:lines.${voice}.${line.situation}`),
                })}
              </Text>
            </FadeIn>
          )
        ) : null}

        {isToday && user ? <NotesCard /> : null}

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

        {hide.hideNumbers ? (
          <Card style={styles.hiddenCard}>
            <Text variant="headline">{t('today:hidden.title')}</Text>
            <Text variant="subheadline" color="secondary">
              {t('today:hidden.body')}
            </Text>
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              onPress={() => router.push('/settings/rest-mode' as Href)}
              style={({ pressed }) => [styles.hiddenLink, { opacity: pressed ? 0.6 : 1 }]}>
              <Text variant="subheadline" weight="600" color="tint">
                {t('today:hidden.open')}
              </Text>
              <SymbolIcon name="chevron.right" size={13} color="tint" weight="semibold" />
            </Pressable>
          </Card>
        ) : (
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
          trainingLeft={isTrainingLeft(training)}
          unlogged={unlogged}
          onBackfill={canWrite ? () => router.push({ pathname: '/food/add', params: { date: selected } }) : undefined}
          week={weekView}
          weekLabel={rangeLabel(week.start, week.end, f.dayMonth)}
          loading={day.isLoading || plan.isLoading}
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
        )}

        <MealsCard
          meals={day.meals}
          loading={day.isLoading}
          isToday={isToday}
          canWrite={canWrite}
          onOpenSlot={(slot) => router.push({ pathname: '/diary/slot', params: { date: selected, slot } })}
          onAdd={(slot) => router.push({ pathname: '/food/add', params: { date: selected, slot } })}
          onOpenDiary={() => router.push({ pathname: '/diary', params: { date: selected } })}
          onMoveItem={(itemId, toSlot) => void moveItem.run(day.meals ?? [], itemId, toSlot)}
          onDeleteItem={(itemId) => deleteItem.run(day.meals ?? [], itemId, { hideNumbers: hide.hideNumbers })}
          hideNumbers={hide.hideNumbers}
        />

        {time.compareDates(selected, today) <= 0 ? (
          <MoveCard
            target={move.target}
            trainingDay={move.trainingDay}
            steps={move.steps}
            gymKcal={move.gymKcal}
            cardioKcal={move.cardioKcal}
            walk={move.walk}
            isToday={isToday}
            loading={move.isLoading}
            onDetails={() => router.navigate({ pathname: '/train', params: { date: selected } } as Href)}
            onLogCardio={canWrite ? () => router.push('/health/cardio-log' as Href) : undefined}
          />
        ) : null}

        {hide.hideNumbers ? null : (
        <DeficitCard
          rows={energy.days}
          selected={selected}
          today={today}
          freeDays={new Set((freeDays.data ?? []).map((d) => d.local_date))}
          loading={energy.isLoading}
          onSelect={nav.select}
          onDetails={() => openStats(periodFor('week', selected))}
        />
        )}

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
                  accessibilityLabel={t('today:removeWaterA11y', { ml: WATER_GLASS_ML })}
                  disabled={!canWrite || waterMl <= 0 || removeWater.isPending}
                  hitSlop={6}
                  onPress={() => {
                    haptics.light();
                    removeWater.mutate(WATER_GLASS_ML, { onError: () => haptics.error() });
                  }}
                  style={({ pressed }) => [
                    styles.waterBtn,
                    styles.waterMinus,
                    {
                      backgroundColor: colors.surfaceNested,
                      opacity: !canWrite || waterMl <= 0 ? 0.4 : pressed ? 0.6 : 1,
                    },
                  ]}>
                  <Text variant="subheadline" weight="700">
                    {t('today:removeWater', { ml: WATER_GLASS_ML })}
                  </Text>
                </Pressable>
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
            value={
              weighIns.isLoading
                ? undefined
                : hide.hideNumbers
                  ? t('today:hidden.hiddenValue')
                  : weightKg != null
                    ? t('health:weightTrend.kg', { value: f.num(weightKg, 1) })
                    : t('today:noData')
            }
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
                    : t('coach:readinessInfo.unknown')
            }
            value={energy.isLoading || plan.isLoading ? undefined : trainingText}
            valueTone={
              training.kind === 'planned' || training.kind === 'done' || (training.kind === 'trainingDay' && !training.missed)
                ? 'tint'
                : 'secondary'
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

      <UndoToast bottom={CAPTURE_BUTTON_CLEARANCE} />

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
  hiddenCard: { gap: spacing.sm },
  hiddenLink: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: MIN_TOUCH, alignSelf: 'flex-start' },
  flexFill: { flex: 1 },
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  scoreButton: { flex: 1, minWidth: 0, gap: 1, borderRadius: 12, minHeight: MIN_TOUCH, justifyContent: 'center' },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  noScore: { flexShrink: 1 },
  scoreSkeleton: { marginVertical: 2 },
  scoreChevron: { marginLeft: spacing.xs },
  badges: { flexDirection: 'row', gap: spacing.xs },
  coachLine: { marginTop: -spacing.xs },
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
  waterMinus: { minWidth: 44, paddingHorizontal: spacing.sm, marginRight: spacing.xs },
});
