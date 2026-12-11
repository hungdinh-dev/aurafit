import { time, workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { CAPTURE_BUTTON_CLEARANCE } from '@/features/capture/CaptureButton';
import { useTodayReadiness } from '@/features/coach/useTodayReadiness';
import {
  lastLoadBySlug,
  todayLocal,
  useActiveProgram,
  useCanSync,
  useGymProfile,
  useTrainingSets,
  useWorkoutSessions,
} from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { ErrorCard, PreviewNote } from '@/features/workout/components/common';
import { formatWeekday } from '@/features/workout/format';
import { adaptSession, pickTodaySession, sampleSession, weekStrip } from '@/features/workout/plan';
import { useWorkoutStore } from '@/features/workout/store';
import { useStartWorkout } from '@/features/workout/useWorkoutActions';
import { useLanguage } from '@/i18n';
import {
  Button,
  Card,
  Chip,
  FadeIn,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  Skeleton,
  SkeletonCard,
  SkeletonRows,
  SkeletonText,
  Text,
  radii,
  spacing,
  useTheme,
} from '@/ui';
import { useFocusRing } from '@/ui/glass';

const KINDS: readonly workout.EquipmentProfileKind[] = ['gym', 'home', 'bodyweight'];

/** Tập – TrainPlan mockup: equipment profile, today's session, readiness, week schedule (WRK-02/06/15). */
export default function TrainScreen() {
  const { t } = useTranslation(['workout', 'coach']);
  const { colors } = useTheme();
  const [language] = useLanguage();
  const names = useCatalogNames();
  const canSync = useCanSync();
  const today = todayLocal();
  const weekFrom = time.startOfWeek(today);

  const kind = useWorkoutStore((s) => s.profileKind);
  const setKind = useWorkoutStore((s) => s.setProfileKind);
  const lighter = useWorkoutStore((s) => s.lighter);
  const setLighter = useWorkoutStore((s) => s.setLighter);
  const active = useWorkoutStore((s) => s.active);

  const gym = useGymProfile(kind);
  const profile = gym.profile;
  const program = useActiveProgram();
  const sessions = useWorkoutSessions(time.addDays(weekFrom, -14));
  const training = useTrainingSets(14);
  const readinessRing = useFocusRing(colors.tint);
  const starter = useStartWorkout();

  const plan = useMemo(() => {
    const done = sessions.data ?? [];
    if (program.data) {
      const pick = pickTodaySession(program.data, today, done);
      return { pick, strip: weekStrip(program.data, today, done) };
    }
    return { pick: null, strip: weekStrip(null, today, done) };
  }, [program.data, sessions.data, today]);

  const sample = useMemo(() => sampleSession(profile.equipment), [profile.equipment]);
  const planned = plan.pick?.session ?? null;
  const isRestDay = !!program.data && !planned;
  const target = planned ?? plan.pick?.next ?? null;
  const exercises = useMemo(
    () => (target ? adaptSession(target.exercises, profile.equipment) : { exercises: sample.exercises, replaced: sample.replaced }),
    [target, profile.equipment, sample]
  );

  // Shared with Today and the readiness explanation (screen 66) so all three show the same number.
  const readinessToday = useTodayReadiness(today, exercises.exercises);
  const readiness = readinessToday.result;

  // First load only (isLoading is false for disabled queries – the signed-out preview keeps the
  // sample session). Today's card needs the program, this week's sessions and the gym profile.
  const weekLoading = program.isLoading || sessions.isLoading;
  const planLoading = weekLoading || gym.isLoading;

  const title = target
    ? target.name
    : names.templateSession(sample.templateSlug, sample.rotationIndex);
  const weekday = formatWeekday(new Date(), language);
  const program_ = program.data;
  const weekNo = plan.pick?.weekNo ?? 1;
  const nextDeload = program_?.sessions.find((s) => s.isDeload && s.weekNo >= weekNo)?.weekNo ?? null;

  const startNow = () =>
    void starter.start({
      title: target ? target.name : t('session.quickTitle'),
      exercises: exercises.exercises,
      profile,
      plannedSessionId: target?.id ?? null,
      programId: program_?.id ?? null,
      rotationIndex: target?.rotationIndex ?? null,
      rotationCount: program_ ? new Set(program_.sessions.map((s) => s.rotationIndex)).size : null,
      readiness: readiness.score,
      lastLoadBySlug: lastLoadBySlug(training.sets),
    });

  const links = [
    { key: 'recovery', label: t('plan.links.recovery'), href: '/recovery' as const, symbol: 'bolt.heart.fill' as const },
    { key: 'map', label: t('plan.links.map'), href: '/recovery/map' as const, symbol: 'figure.arms.open' as const },
    { key: 'report', label: t('plan.links.report'), href: '/progress/strength' as const, symbol: 'chart.line.uptrend.xyaxis' as const },
    { key: 'library', label: t('plan.links.library'), href: '/exercises' as const, symbol: 'books.vertical.fill' as const },
    { key: 'templates', label: t('plan.links.templates'), href: '/workout/templates' as const, symbol: 'list.bullet.rectangle' as const },
  ];

  return (
    <Screen title={t('title')} bottomInset={CAPTURE_BUTTON_CLEARANCE}>
      <View className="flex-row flex-wrap" style={{ gap: spacing.sm }}>
        {links.map((l) => (
          <Chip key={l.key} label={l.label} symbol={l.symbol} onPress={() => router.push(l.href)} />
        ))}
      </View>

      {!canSync ? <PreviewNote /> : null}

      {active ? (
        <Card style={{ gap: spacing.md }}>
          <Text variant="headline">{t('plan.inProgress')}</Text>
          <Text variant="subheadline" color="secondary">
            {active.title}
          </Text>
          <Button
            title={t('plan.resume')}
            symbol="play.fill"
            onPress={() => router.push({ pathname: '/workout/[sessionId]', params: { sessionId: active.id } })}
          />
        </Card>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <View className="flex-row items-center justify-between">
          <Text variant="headline">{t('plan.where')}</Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => router.push('/workout/gym')}
            style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text variant="subheadline" color="tint">
              {t('plan.gear')} ›
            </Text>
          </Pressable>
        </View>
        <SegmentedControl
          accessibilityLabel={t('plan.where')}
          options={KINDS.map((k) => ({ value: k, label: t(`equipmentKind.${k}`) }))}
          value={kind}
          onChange={setKind}
        />
      </View>

      {program.isError ? <ErrorCard onRetry={() => void program.refetch()} /> : null}

      {planLoading ? (
        <TodayCardSkeleton label={t('plan.today', { weekday })} />
      ) : (
        <FadeIn>
          <Card style={{ gap: spacing.md }}>
            <View className="flex-row items-center justify-between">
              <Text variant="footnote" color="secondary">
                {t('plan.today', { weekday })}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  readinessToday.isLoading
                    ? t('state.loading')
                    : readiness.score === null
                      ? t('plan.readinessNone')
                      : t('plan.readinessA11y', { score: readiness.score })
                }
                accessibilityHint={t('coach:readinessInfo.hint')}
                accessibilityState={{ busy: readinessToday.isLoading }}
                hitSlop={12}
                onFocus={readinessRing.onFocus}
                onBlur={readinessRing.onBlur}
                onPress={() => router.push('/coach/readiness')}
                style={({ pressed }) => [
                  { minHeight: 44, justifyContent: 'center', borderRadius: 8, opacity: pressed ? 0.6 : 1 },
                  readinessRing.style,
                ]}>
                {readinessToday.isLoading ? (
                  <SkeletonText variant="footnote" width={READINESS_WIDTH} />
                ) : (
                  <FadeIn>
                    <Text variant="footnote" weight="600" color={readiness.band === 'low' ? 'warning' : 'tint'}>
                      {readiness.score === null ? t('plan.readinessNone') : `${t('plan.readiness')} ${readiness.score}`} ›
                    </Text>
                  </FadeIn>
                )}
              </Pressable>
            </View>

            {isRestDay && !target ? null : (
              <View style={{ gap: spacing.xs }}>
                <Text variant="title">
                  {title} · {t(`equipmentKind.${kind}`)}
                </Text>
                <Text variant="subheadline" color="secondary">
                  {exercises.exercises.map((e) => names.exercise(e.exerciseSlug)).join(' · ')}
                </Text>
                {exercises.replaced.length > 0 ? (
                  <Text variant="footnote" color="secondary">
                    {t('plan.replaced', { count: exercises.replaced.length })}
                  </Text>
                ) : null}
              </View>
            )}

            {isRestDay ? (
              <View style={{ gap: spacing.xs }}>
                <Text variant="headline">{t('plan.restDay')}</Text>
                <Text variant="footnote" color="secondary">
                  {t('plan.restDayBody')}
                </Text>
              </View>
            ) : null}

            {readiness.score !== null ? (
              <FadeIn style={{ gap: spacing.sm }}>
                <Text variant="footnote" color="secondary">
                  {t(`plan.advice.${readiness.recommendation}`)}
                </Text>
                {readiness.recommendation === 'lighter_session' ? (
                  <Chip
                    label={lighter ? t('plan.lighterOn') : t('plan.applyLighter')}
                    selected={lighter}
                    symbol="minus.circle"
                    onPress={() => setLighter(!lighter)}
                  />
                ) : null}
              </FadeIn>
            ) : null}

            {starter.error ? (
              <Text variant="footnote" color="destructive">
                {t('plan.startError')}
              </Text>
            ) : null}

            <Button
              title={isRestDay ? t('plan.trainAnyway') : t('start')}
              symbol="figure.strengthtraining.traditional"
              variant={isRestDay ? 'tinted' : 'filled'}
              loading={starter.isPending}
              disabled={!!active || exercises.exercises.length === 0}
              onPress={startNow}
            />

            {program_ ? (
              <Text variant="footnote" color="secondary">
                {t('plan.programMeta', { weeks: program_.totalWeeks, split: t(`split.${program_.split}`), week: weekNo })}
                {nextDeload ? ` · ${t('plan.deloadAt', { week: nextDeload })}` : ''}
              </Text>
            ) : (
              <View style={{ gap: spacing.sm }}>
                <Text variant="footnote" color="secondary">
                  {t('plan.noProgramBody')}
                </Text>
                <Button
                  title={t('plan.pickTemplate')}
                  variant="gray"
                  size="medium"
                  onPress={() => router.push('/workout/templates')}
                />
              </View>
            )}
          </Card>
        </FadeIn>
      )}

      {/* Section caption drawn here (GroupedList's own style), so it stays put while the week loads. */}
      <View style={{ gap: 6 }}>
        <Text variant="footnote" color="secondary" style={{ paddingHorizontal: spacing.lg }} accessibilityRole="header">
          {t('plan.week')}
        </Text>
        {weekLoading ? (
          <SkeletonRows rows={7} icon value />
        ) : (
          <FadeIn>
            <GroupedList>
              {plan.strip.map((d) => (
                <ListRow
                  key={d.date}
                  title={`${t(`weekdayShort.${d.dayOfWeek}` as 'weekdayShort.1')} · ${d.name ?? t('plan.status.rest')}`}
                  value={
                    d.status === 'done'
                      ? t('plan.status.done')
                      : d.status === 'today'
                        ? t('plan.status.today')
                        : undefined
                  }
                  icon={d.status === 'done' ? 'checkmark.circle.fill' : d.status === 'today' ? 'star.fill' : 'circle'}
                  iconColor={d.status === 'done' ? colors.icon.mint : d.status === 'today' ? colors.icon.orange : colors.icon.gray}
                />
              ))}
            </GroupedList>
          </FadeIn>
        )}
      </View>
    </Screen>
  );
}

const READINESS_WIDTH = 96;

/**
 * First load of today's session card: the "Today, <weekday>" label stays, the readiness pill,
 * session title, exercise line, start button and program line pulse in their places.
 */
function TodayCardSkeleton({ label }: { label: string }) {
  return (
    <SkeletonCard style={{ gap: spacing.md }}>
      <View className="flex-row items-center justify-between">
        <Text variant="footnote" color="secondary">
          {label}
        </Text>
        <View style={{ minHeight: 44, justifyContent: 'center' }}>
          <SkeletonText variant="footnote" width={READINESS_WIDTH} />
        </View>
      </View>
      <View style={{ gap: spacing.xs }}>
        <SkeletonText variant="title" width="65%" />
        <SkeletonText variant="subheadline" lines={2} lastWidth="45%" />
      </View>
      {/* Large Button: 56 pt pill. */}
      <Skeleton height={56} radius={radii.pill} />
      <SkeletonText variant="footnote" width="55%" />
    </SkeletonCard>
  );
}
