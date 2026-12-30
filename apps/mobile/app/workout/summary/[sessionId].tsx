import { coach, time, workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { GymEnergyLine } from '@/features/energy/components/GymEnergyLine';
import { Legend } from '@/features/recovery/components/Legend';
import { MuscleMap, type MuscleMapValue } from '@/features/recovery/components/MuscleMap';
import { BODY_ORDER, useRecoveryColors } from '@/features/recovery/useRecovery';
import { useSessionMeta } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { EndQuestionCard } from '@/features/workout/components/EndQuestionCard';
import { SessionTimeSheet } from '@/features/workout/components/SessionTimeSheet';
import { SummaryHeader } from '@/features/workout/components/SummaryHeader';
import { SwapSavedSheet } from '@/features/workout/components/SwapSavedSheet';
import { LoggedLaterPill } from '@/features/workout/components/PastLogParts';
import { formatLongDate, formatShortDate, formatTime } from '@/features/workout/format';
import { NOTE_MAX_LENGTH, useWorkoutStore, type SessionReflection } from '@/features/workout/store';
import { cleanNote, type ExerciseSummary } from '@/features/workout/summary';
import { useReviewTime, type ReviewTime } from '@/features/workout/useReviewTime';
import { useSessionSummary, type SessionSummaryState } from '@/features/workout/useSessionSummary';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import { useFinishWorkout } from '@/features/workout/useWorkoutActions';
import {
  Button,
  FadeIn,
  GroupedList,
  ListRow,
  MIN_TOUCH,
  ProgressBar,
  Screen,
  SkeletonGroup,
  SkeletonRows,
  SkeletonText,
  SymbolIcon,
  Text,
  TextField,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
  type SemanticColor,
} from '@/ui';

type Ready = Extract<SessionSummaryState, { status: 'ready' }>;
type Delta = { arrow: string | null; text: string; color?: SemanticColor };
type DeltaKey = `workout:summary.delta.${'faster' | 'slower' | 'fewerSets' | 'moreSets'}`;

const RPE_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const RECOVERY_BANDS: readonly workout.RecoveryBand[] = ['heavy', 'moderate', 'light', 'ready'];
const UP = '▲';
const DOWN = '▼';

/**
 * Tóm tắt buổi tập – WorkoutSummary mockup (screen 65 · WRK-04 / WRK-07).
 * Opened by "Kết thúc buổi tập": the session is reviewed here, then saved ("Lưu buổi tập") or
 * resumed ("Tập nốt"). The same route shows a past session (`/workout/summary/<id>`), from the
 * device's finished list or from Supabase, with "Xong" back to the Train tab.
 */
export default function WorkoutSummaryScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { t } = useTranslation('workout');
  // WRK-46: the times "Save" will write while the session is still running; null once it is saved.
  const liveTime = useReviewTime(sessionId);
  const live = useSessionSummary(sessionId, liveTime);
  const finisher = useFinishWorkout();
  // Keeps the summary on screen while it closes after "Save" / "Cancel" (the store forgets the
  // running session before the navigation finishes).
  const [pinned, setPinned] = useState<{ data: Ready; time: ReviewTime | null } | null>(null);
  const state = pinned?.data ?? live;
  const reviewTime = pinned ? pinned.time : liveTime;
  // A past session fetched from the server: its content fades in over the placeholders.
  const [waited, setWaited] = useState(false);
  if (state.status === 'loading' && !waited) setWaited(true);

  if (state.status === 'loading') return <SummarySkeleton />;
  if (state.status !== 'ready') {
    return (
      <Screen>
        <PushedHeader />
        {state.status === 'error' ? (
          <ErrorCard onRetry={state.retry} />
        ) : (
          <EmptyCard symbol="figure.strengthtraining.traditional" body={t('summary.notFound')}>
            <Button title={t('summary.backToTrain')} variant="gray" onPress={() => router.dismissTo('/train')} />
          </EmptyCard>
        )}
      </Screen>
    );
  }

  const leave = async (status: 'completed' | 'cancelled') => {
    setPinned({ data: state, time: reviewTime });
    const saved = status === 'completed' ? finisher.finish(status, reviewTime ?? undefined) : finisher.finish(status);
    if (!(await saved)) setPinned(null);
  };

  return (
    <SummaryBody
      data={state}
      reviewTime={reviewTime}
      busy={finisher.isPending}
      saveError={finisher.error}
      fadeIn={waited}
      onLeave={(s) => void leave(s)}
    />
  );
}

/** First load of a past session: title, the four stat tiles and the exercise list as placeholders. */
function SummarySkeleton() {
  return (
    <Screen gap={spacing.xl}>
      <PushedHeader />
      <SkeletonGroup style={styles.skeleton}>
        <View style={styles.titleSkeleton}>
          <SkeletonText variant="footnote" width="55%" />
          <SkeletonText variant="largeTitle" width="75%" />
        </View>
        <View style={styles.block}>
          <View style={styles.grid}>
            <StatTileSkeleton />
            <StatTileSkeleton />
          </View>
          <View style={styles.grid}>
            <StatTileSkeleton />
            <StatTileSkeleton />
          </View>
        </View>
      </SkeletonGroup>
      <SkeletonRows rows={3} subtitle value header />
    </Screen>
  );
}

function StatTileSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.surface }]}>
      <SkeletonText variant="footnote" width="55%" />
      <SkeletonText variant="metric" width="40%" />
      <SkeletonText variant="footnote" width="75%" />
    </View>
  );
}

/** Fades content in when it arrives after a fetch; renders it as is when it was there at once. */
function Reveal({ fade, style, children }: { fade: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return fade ? <FadeIn style={style}>{children}</FadeIn> : <>{children}</>;
}

function SummaryBody({
  data,
  reviewTime,
  busy,
  saveError,
  fadeIn,
  onLeave,
}: {
  data: Ready;
  reviewTime: ReviewTime | null;
  busy: boolean;
  saveError: boolean;
  /** The body replaces the first-load placeholders. */
  fadeIn: boolean;
  onLeave: (status: 'completed' | 'cancelled') => void;
}) {
  const { t } = useTranslation(['workout', 'common']);
  const { colors } = useTheme();
  const names = useCatalogNames();
  const recoveryColors = useRecoveryColors();
  const fmt = useWorkoutFormat();
  const setReflection = useWorkoutStore((s) => s.setReflection);
  const updateFinished = useWorkoutStore((s) => s.updateFinished);
  const setText = useSetText();
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [editingTime, setEditingTime] = useState(false);

  const { session, summary, previous } = data;
  const review = session.mode === 'review';
  // WRK-26: "Ghi bù" label and "Sửa thời gian" for a saved server session (read from Supabase).
  const meta = useSessionMeta(!review && !session.local ? session.id : undefined);
  const canEditTime = meta.data?.status === 'completed';
  const swappable = summary.exercises.filter((e) => e.setsDone > 0).map((e) => ({ slug: e.slug, sets: e.setsDone }));
  const lang = fmt.language;
  const quickTitles = [
    t('workout:session.quickTitle'),
    t('workout:session.quickTitle', { lng: 'vi' }),
    t('workout:session.quickTitle', { lng: 'en' }),
  ];
  const isQuick = session.plannedSessionId === null && quickTitles.includes(session.title);
  const title = isQuick ? t('workout:summary.titleQuick') : t('workout:summary.title', { name: session.title });
  const date = formatLongDate(session.startedAt, lang);
  const from = formatTime(session.startedAt, lang);
  const to = formatTime(session.endedAt, lang);
  const when = t('workout:summary.when', { date, from, to });

  // The time line: the wheels sheet before saving, "Sửa thời gian" after.
  const openEditTime = () => router.push(`/workout/edit-time?sessionId=${encodeURIComponent(session.id)}` as Href);
  const editTime = review && reviewTime ? () => setEditingTime(true) : canEditTime ? openEditTime : undefined;

  // "Saving as 18:39 – 20:30 · 111 min", above the save button.
  const range = `${from} – ${to}`;

  // ---- reflection (RPE / note)
  const saveReflection = (patch: { rpe?: number | null; note?: string }) => {
    if (review) {
      setReflection(patch);
      return;
    }
    const next: Partial<SessionReflection> = {};
    if (patch.rpe !== undefined) next.rpe = patch.rpe;
    if (patch.note !== undefined) next.note = cleanNote(patch.note);
    updateFinished(session.id, next);
  };
  const commitNote = () => {
    if (noteDraft !== null) saveReflection({ note: noteDraft });
  };
  const rpe = RPE_VALUES.find((n) => n === session.reflection?.rpe) ?? null;

  // ---- actions
  const keepTraining = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/workout/[sessionId]', params: { sessionId: session.id } });
  };
  const save = () => {
    commitNote();
    onLeave('completed');
  };
  const confirmCancel = async () => {
    haptics.warning();
    const ok = await dialog.confirm({
      title: t('workout:session.cancelTitle'),
      message: t('workout:session.cancelBody'),
      confirmLabel: t('workout:summary.cancel'),
      cancelLabel: t('workout:summary.keep'),
      destructive: true,
    });
    if (ok) onLeave('cancelled');
  };

  // ---- banner: unfinished sets (review only)
  let banner: string | null = null;
  if (review && summary.setsDone === 0) banner = t('workout:summary.noSets');
  else if (review && summary.skipped.length === 1) {
    banner = t('workout:summary.skippedOne', { count: summary.skippedSets, name: names.exerciseEn(summary.skipped[0]!.slug) });
  } else if (review && summary.skipped.length > 1) {
    banner = t('workout:summary.skippedMany', { count: summary.skippedSets, exercises: summary.skipped.length });
  }

  // ---- stat tiles with deltas versus the previous session of the same kind
  const d = previous?.delta;
  const delta = (value: number, down: DeltaKey, up: DeltaKey): Delta =>
    value === 0
      ? { arrow: null, text: t('workout:summary.delta.same') }
      : { arrow: value < 0 ? DOWN : UP, text: t(value < 0 ? down : up, { value: fmt.num(Math.abs(value), 0) }) };
  const durationMin = summary.durationSec === null ? 0 : Math.round(summary.durationSec / 60);
  // After a real break the preselected end is the pressed time: nothing was estimated.
  const estimated = reviewTime?.choice === 'suggested' && reviewTime.question?.reason !== 'break';
  const savedMinutes = t(estimated ? 'workout:sessionTime.saveMinutesEstimated' : 'workout:pastLog.minutes', {
    value: fmt.num(durationMin, 0),
  });
  const saveLead = `${t('workout:sessionTime.saveWith')} `;
  const saveTail = ` · ${savedMinutes}`;
  const durationDelta =
    d?.durationSec != null
      ? delta(Math.round(d.durationSec / 60), 'workout:summary.delta.faster', 'workout:summary.delta.slower')
      : null;
  const setsDelta = d ? delta(d.setsDone, 'workout:summary.delta.fewerSets', 'workout:summary.delta.moreSets') : null;
  const volumeDelta: Delta | null =
    d && d.volumePct !== null
      ? Math.round(d.volumeKg) === 0
        ? { arrow: null, text: t('workout:summary.delta.same') }
        : {
            arrow: d.volumeKg < 0 ? DOWN : UP,
            text: t(d.volumeKg < 0 ? 'workout:summary.delta.volumeDown' : 'workout:summary.delta.volumeUp', {
              value: fmt.kg(Math.round(Math.abs(d.volumeKg))),
              pct: fmt.num(Math.abs(d.volumePct), 1),
            }),
            color: d.volumeKg > 0 ? 'success' : undefined,
          }
      : null;
  const prNames = summary.prExercises.map((e) => names.exerciseEn(e.slug));
  const prDetail: Delta = !data.recordsReady
    ? { arrow: null, text: t('workout:summary.records.loading') }
    : { arrow: null, text: prNames.length ? prNames.slice(0, 2).join(' · ') + (prNames.length > 2 ? ' …' : '') : t('workout:summary.records.none') };
  // First fetch of the previous session (synced sessions): placeholder lines for the deltas.
  const comparing = data.previousLoading;
  /** Content that arrives from the server after the body is on screen. */
  const fromServer = !session.local;

  // ---- recovery map values (read-only)
  const trained = new Set(summary.muscles.map((m) => m.muscle));
  const recoveryMuscles = BODY_ORDER.filter((m) => trained.has(m));
  const recoveryValues: Partial<Record<workout.MuscleHeadCode, MuscleMapValue>> = {};
  const worstOf = (m: workout.MuscleCode): workout.HeadRecovery | undefined =>
    workout.MUSCLE_HEADS_BY_MUSCLE[m]
      .map((h) => data.recovery?.heads[h])
      .filter((h): h is workout.HeadRecovery => !!h)
      .sort((a, b) => a.recoveryPct - b.recoveryPct)[0];
  for (const [head, h] of Object.entries(data.recovery?.heads ?? {}) as [workout.MuscleHeadCode, workout.HeadRecovery][]) {
    recoveryValues[head] = { percent: h.recoveryPct, color: recoveryColors[h.band] };
  }
  const muscleScale = Math.max(10, summary.muscles[0]?.sets ?? 0);

  const bestLine = (e: ExerciseSummary): string => {
    if (!e.best) return t('workout:summary.exercises.none');
    const set = setText(e.best);
    return e.best.oneRmKg
      ? t('workout:summary.exercises.bestOneRm', { set, oneRm: fmt.kg(e.best.oneRmKg) })
      : t('workout:summary.exercises.best', { set });
  };

  return (
    <Screen gap={spacing.xl}>
      <PushedHeader />
      <SummaryHeader
        title={title}
        date={date}
        range={range}
        place={session.profileKind ? t(`workout:equipmentKind.${session.profileKind}`) : null}
        onEdit={editTime}
      />
      <Reveal fade={fadeIn} style={styles.body}>
        {review && reviewTime?.question ? (
          <EndQuestionCard question={reviewTime.question} review={reviewTime} onPickTime={() => setEditingTime(true)} />
        ) : null}
        {session.local ? <PreviewNote /> : null}
        {meta.data?.loggedLater ? <LoggedLaterPill /> : null}

        {banner ? (
          <View style={[styles.notice, { backgroundColor: colors.surface }]}>
            <SymbolIcon name="exclamationmark.circle" size={20} color="secondary" />
            <Text variant="subheadline" style={styles.flex}>
              {banner}
            </Text>
            <Pressable accessibilityRole="button" onPress={keepTraining} hitSlop={4} style={styles.link}>
              <Text variant="subheadline" weight="600" color="tint">
                {t('workout:summary.keepTraining')}
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.block}>
          <View style={styles.grid}>
            <StatTile
              label={t('workout:summary.stats.duration')}
              value={fmt.num(durationMin, 0)}
              unit={t('workout:summary.stats.minutes')}
              details={durationDelta ? [durationDelta] : []}
              detailLoading={comparing}
            />
            <StatTile
              label={t('workout:summary.stats.sets')}
              value={fmt.num(summary.setsDone, 0)}
              unit={summary.setsPlanned !== null ? t('workout:summary.stats.of', { total: summary.setsPlanned }) : ''}
              details={[{ arrow: null, text: t('workout:summary.stats.reps', { count: summary.reps }) }, ...(setsDelta ? [setsDelta] : [])]}
              detailLoading={comparing}
            />
          </View>
          <View style={styles.grid}>
            <StatTile
              label={t('workout:summary.stats.volume')}
              value={fmt.num(summary.volumeKg, 0)}
              unit={t('workout:summary.stats.kg')}
              details={volumeDelta ? [volumeDelta] : []}
              detailLoading={comparing}
            />
            <StatTile
              label={t('workout:summary.stats.records')}
              value={data.recordsReady ? fmt.num(summary.prExercises.length, 0) : data.recordsLoading ? null : '–'}
              unit={t('workout:summary.stats.recordsUnit')}
              details={data.recordsLoading ? [] : [prDetail]}
              detailLoading={data.recordsLoading}
            />
          </View>
          {previous ? (
            <Reveal fade={fromServer}>
              <Text variant="footnote" color="secondary" style={styles.caption}>
                {t('workout:summary.compare', {
                  name: isQuick ? t('workout:session.quickTitle') : session.title,
                  date: formatShortDate(previous.startedAt, lang),
                  volume: fmt.kg(Math.round(previous.totals.volumeKg)),
                  sets: previous.totals.setsDone,
                  minutes: previous.totals.durationSec === null ? '–' : fmt.num(previous.totals.durationSec / 60, 0),
                })}
              </Text>
            </Reveal>
          ) : data.previousReady ? (
            <Reveal fade={fromServer}>
              <Text variant="footnote" color="secondary" style={styles.caption}>
                {t('workout:summary.firstTime')}
              </Text>
            </Reveal>
          ) : comparing ? (
            <SkeletonText variant="footnote" width="80%" style={styles.caption} />
          ) : null}
          <GymEnergyLine durationMin={durationMin} />
        </View>

        {data.score ? (
          // Read from the server (synced sessions only).
          <FadeIn style={[styles.notice, { backgroundColor: colors.surface }]}>
            <SymbolIcon name="sparkles" size={18} color="tint" />
            <View style={[styles.flex, { gap: 1, paddingVertical: spacing.xs }]}>
              <Text variant="subheadline" weight="600">
                {data.score.state === 'closed'
                  ? t('workout:summary.score.closed', { points: data.score.trainingPts, total: data.score.total })
                  : t(`workout:summary.score.${data.score.state}`)}
              </Text>
              <Text variant="footnote" color="secondary">
                {data.score.state === 'closed'
                  ? t('workout:summary.score.closedBody', { date: formatShortDate(`${session.localDate}T12:00:00`, lang) })
                  : data.score.state === 'incomplete'
                    ? t('workout:summary.score.incompleteBody', {
                        date: formatShortDate(`${session.localDate}T12:00:00`, lang),
                        days: coach.BACKFILL_DAYS,
                      })
                    : t('workout:summary.score.pendingBody', { hour: time.CLOSE_DAY_HOUR })}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('workout:summary.score.viewA11y')}
              onPress={() => router.push({ pathname: '/coach/score', params: { date: session.localDate } })}
              hitSlop={4}
              style={styles.link}>
              <Text variant="subheadline" weight="600" color="tint">
                {t('workout:summary.score.view')}
              </Text>
            </Pressable>
          </FadeIn>
        ) : null}

        {data.recordsReady && summary.prExercises.length > 0 ? (
          <Reveal fade={fromServer}>
            <GroupedList header={t('workout:summary.records.title')}>
              {summary.prExercises.map((e) => (
                <RecordRow key={e.slug} exercise={e} />
              ))}
            </GroupedList>
          </Reveal>
        ) : null}

        {summary.exercises.length > 0 ? (
          <GroupedList header={t('workout:summary.exercises.title')}>
            {summary.exercises.map((e) => (
              <ListRow
                key={e.slug}
                title={names.exerciseEn(e.slug)}
                subtitle={names.exerciseSub(e.slug, bestLine(e))}
                value={
                  e.setsPlanned !== null
                    ? t('workout:summary.exercises.sets', { done: e.setsDone, total: e.setsPlanned })
                    : t('workout:summary.exercises.setsDone', { count: e.setsDone })
                }
                onPress={() => router.push({ pathname: '/exercises/[slug]', params: { slug: e.slug } })}
              />
            ))}
          </GroupedList>
        ) : null}

        {summary.muscles.length > 0 ? (
          <GroupedList header={t('workout:summary.muscles.title')} footer={t('workout:summary.muscles.note')}>
            <View style={styles.muscles}>
              {summary.muscles.map((m) => {
                const name = m.secondaryOnly
                  ? t('workout:summary.muscles.secondary', { name: names.muscle(m.muscle) })
                  : names.muscle(m.muscle);
                const sets = fmt.num(m.sets, 1);
                return (
                  <View
                    key={m.muscle}
                    accessible
                    accessibilityLabel={t('workout:summary.muscles.rowA11y', { name, sets })}
                    style={styles.muscleRow}>
                    <Text variant="subheadline" numberOfLines={2} style={styles.muscleName}>
                      {name}
                    </Text>
                    <ProgressBar
                      progress={m.sets / muscleScale}
                      height={8}
                      color={colors.tint}
                      accessibilityLabel={name}
                      style={styles.flex}
                    />
                    <Text variant="subheadline" weight="700" align="right" style={styles.muscleSets}>
                      {sets}
                    </Text>
                  </View>
                );
              })}
            </View>
            <ListRow title={t('workout:summary.recovery.open')} onPress={() => router.push('/recovery')} />
          </GroupedList>
        ) : null}

        {data.recovery && recoveryMuscles.length > 0 ? (
          <View style={styles.block}>
            <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.caption}>
              {t('workout:summary.recovery.title')}
            </Text>
            <View
              style={styles.figures}
              accessible
              accessibilityRole="image"
              accessibilityLabel={recoveryMuscles
                .map((m) => {
                  const r = worstOf(m);
                  return r
                    ? t('workout:recovery.headA11y', {
                        name: names.muscle(m),
                        pct: Math.round(r.recoveryPct),
                        band: t(`workout:recovery.band.${r.band}`),
                      })
                    : names.muscle(m);
                })
                .join('. ')}>
              <MuscleMap view="front" muscles={recoveryMuscles} values={recoveryValues} height={250} />
              <MuscleMap view="back" muscles={recoveryMuscles} values={recoveryValues} height={250} />
            </View>
            <View style={styles.caption}>
              <Legend
                items={RECOVERY_BANDS.map((b) => ({
                  key: b,
                  color: recoveryColors[b],
                  label: `${t(`workout:recovery.band.${b}`)} ${t(`workout:recovery.bandRange.${b}`)}`,
                }))}
              />
            </View>
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {data.recovery.hoursUntilReady > 0
                ? t('workout:summary.recovery.eta', { hours: fmt.num(Math.ceil(data.recovery.hoursUntilReady), 0) })
                : t('workout:summary.recovery.ready')}
            </Text>
          </View>
        ) : null}

        {session.reflection ? (
          <>
            <View style={styles.block}>
              <Text variant="footnote" color="secondary" style={styles.caption}>
                {t('workout:summary.rpe.legend')}
              </Text>
              <View accessibilityRole="radiogroup" accessibilityLabel={t('workout:summary.rpe.legend')} style={styles.rpeGrid}>
                {RPE_VALUES.map((n) => {
                  const on = rpe === n;
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      // react-native-web 0.21 drops `accessibilityState`; the ARIA prop reaches both.
                      aria-checked={on}
                      accessibilityLabel={t('workout:summary.rpe.a11y', { value: n, desc: t(`workout:summary.rpe.desc.${n}`) })}
                      onPress={() => {
                        haptics.selection();
                        saveReflection({ rpe: on ? null : n });
                      }}
                      style={({ pressed }) => [
                        styles.rpe,
                        { backgroundColor: on ? colors.tint : colors.fill, opacity: pressed ? 0.7 : 1 },
                      ]}>
                      <Text variant="headline" color={on ? 'onTint' : 'label'} style={styles.rpeLabel}>
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text variant="subheadline" color="secondary" accessibilityLiveRegion="polite" style={styles.caption}>
                {rpe ? t('workout:summary.rpe.value', { value: rpe, desc: t(`workout:summary.rpe.desc.${rpe}`) }) : t('workout:summary.rpe.none')}
              </Text>
            </View>

            <TextField
              label={t('workout:summary.note.label')}
              placeholder={t('workout:summary.note.placeholder')}
              value={noteDraft ?? session.reflection.note ?? ''}
              onChangeText={setNoteDraft}
              onBlur={commitNote}
              multiline
              maxLength={NOTE_MAX_LENGTH}
              message={session.local ? undefined : t('workout:summary.note.deviceOnly')}
              style={styles.note}
            />
          </>
        ) : null}

        {canEditTime ? (
          <GroupedList>
            {swappable.length > 0 ? (
              <ListRow
                icon="arrow.triangle.2.circlepath"
                title={t('workout:summary.swap.row')}
                subtitle={t('workout:summary.swap.rowSub')}
                chevron
                onPress={() => setSwapping(true)}
              />
            ) : null}
            <ListRow
              icon="clock"
              title={t('workout:pastLog.edit.row')}
              subtitle={when}
              accessibilityLabel={t('workout:pastLog.edit.rowA11y')}
              chevron
              onPress={openEditTime}
            />
          </GroupedList>
        ) : null}

        <View style={styles.block}>
          {saveError ? (
            <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
              {t('workout:summary.saveError')}
            </Text>
          ) : null}
          {review ? (
            <>
              {reviewTime ? (
                <Text variant="subheadline" align="center">
                  {saveLead}
                  <Text variant="subheadline" weight="700">
                    {range}
                  </Text>
                  {saveTail}
                </Text>
              ) : null}
              <Button
                title={t('workout:summary.save')}
                symbol="checkmark"
                loading={busy}
                disabled={summary.setsDone === 0}
                onPress={save}
              />
              <Button
                title={t('workout:summary.cancel')}
                variant="plain"
                size="medium"
                block
                destructive
                disabled={busy}
                onPress={() => void confirmCancel()}
              />
            </>
          ) : (
            <Button title={t('workout:summary.done')} onPress={() => router.dismissTo('/train')} />
          )}
        </View>
      </Reveal>
      {review && reviewTime ? (
        <SessionTimeSheet
          visible={editingTime}
          name={session.title}
          window={reviewTime.window}
          base={reviewTime.base}
          setTimes={reviewTime.setTimes}
          onClose={() => setEditingTime(false)}
          onDone={reviewTime.setWindow}
        />
      ) : null}
      {canEditTime ? (
        <SwapSavedSheet visible={swapping} sessionId={session.id} exercises={swappable} onClose={() => setSwapping(false)} />
      ) : null}
    </Screen>
  );
}

/** "62,5 kg × 9" (loaded set) or "12 rep" (bodyweight). */
function useSetText() {
  const { t } = useTranslation('workout');
  const fmt = useWorkoutFormat();
  return (set: { loadKg?: number | null; addedLoadKg?: number | null; reps: number | null }): string => {
    const load = (set.loadKg ?? 0) + (set.addedLoadKg ?? 0);
    const reps = set.reps ?? 0;
    return load > 0 ? `${fmt.kg(load)} × ${reps}` : t('units.reps', { value: reps });
  };
}

function RecordRow({ exercise }: { exercise: ExerciseSummary }) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const setText = useSetText();
  const hit = exercise.records[0]!;
  const name = names.exerciseEn(exercise.slug);
  const fmtValue = (v: number) => (hit.kind === 'est_1rm' || hit.kind === 'max_load' ? fmt.kg(v) : fmt.num(v, 0));
  const detail = t(`summary.records.detail.${hit.kind}`, {
    set: setText(hit.set),
    value: fmtValue(hit.value),
    previous: hit.previous === null ? '–' : fmtValue(hit.previous),
  });
  const kind = t(`summary.records.kind.${hit.kind}`);
  return (
    <View accessible accessibilityLabel={`${name}. ${detail}. ${kind}`} style={styles.recordRow}>
      <View style={[styles.iconTile, { backgroundColor: colors.tintSoft }]}>
        <SymbolIcon name="rosette" size={18} color="tint" />
      </View>
      <View style={[styles.flex, { gap: 2 }]}>
        <Text variant="body">{name}</Text>
        <Text variant="footnote" color="secondary">
          {names.exerciseSub(exercise.slug, detail)}
        </Text>
      </View>
      <View style={[styles.badge, { backgroundColor: colors.tintSoft }]}>
        <Text variant="caption" weight="700" color="tint">
          {kind}
        </Text>
      </View>
    </View>
  );
}

/**
 * `value` null: still loading (placeholder number). `detailLoading`: a comparison line is still
 * loading (placeholder line after the known ones).
 */
function StatTile({
  label,
  value,
  unit,
  details,
  detailLoading = false,
}: {
  label: string;
  value: string | null;
  unit: string;
  details: Delta[];
  detailLoading?: boolean;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const a11y = [
    value === null ? `${label}: ${t('state.loading')}` : t('summary.stats.a11y', { label, value, unit }),
    ...details.map((x) => x.text),
    ...(detailLoading && value !== null ? [t('state.loading')] : []),
  ].join('. ');
  return (
    <View accessible accessibilityLabel={a11y} style={[styles.tile, { backgroundColor: colors.surface }]}>
      <Text variant="footnote" color="secondary">
        {label}
      </Text>
      <View style={styles.tileValue}>
        {value === null ? <SkeletonText variant="metric" width={36} /> : <Text variant="metric">{value}</Text>}
        {unit ? (
          <Text variant="subheadline" color="secondary">
            {unit}
          </Text>
        ) : null}
      </View>
      {details.map((x) => (
        <Text key={x.text} variant="footnote" color={x.color ?? 'secondary'}>
          {x.arrow ? `${x.arrow} ${x.text}` : x.text}
        </Text>
      ))}
      {detailLoading ? <SkeletonText variant="footnote" width="75%" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  figures: { flexDirection: 'row', justifyContent: 'center', gap: spacing.lg },
  /** Same gap as the Screen's children (`gap={spacing.xl}`). */
  body: { gap: spacing.xl },
  skeleton: { gap: spacing.xl },
  /** Screen header: eyebrow + large title. */
  titleSkeleton: { gap: 2 },
  block: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.lg },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingVertical: 6,
    paddingLeft: 14,
    paddingRight: 6,
    borderRadius: 18,
  },
  link: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, minWidth: 0, borderRadius: 22, paddingVertical: 14, paddingHorizontal: spacing.lg, gap: 2 },
  tileValue: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.xs },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: spacing.lg,
  },
  iconTile: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  badge: { minHeight: 24, paddingHorizontal: 9, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  muscles: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  muscleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 28 },
  muscleName: { width: 112 },
  muscleSets: { width: 48 },
  rpeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  rpe: { flexGrow: 1, flexBasis: '18%', height: 48, borderRadius: radii.field, alignItems: 'center', justifyContent: 'center' },
  rpeLabel: { fontVariant: ['tabular-nums'] },
  note: { minHeight: 64, textAlignVertical: 'top' },
});
