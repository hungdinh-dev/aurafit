/**
 * Data of the workout summary (screen 65 · WRK-04 / WRK-07). The session comes from, in order:
 * 1. the running session – review before saving ("Kết thúc buổi tập" → summary → "Lưu buổi tập");
 * 2. a finished session kept on this device (`finished` in the persisted store – survives a web
 *    reload, works offline and in preview mode);
 * 3. Supabase – a past session that is not on this device.
 * PRs compare with bests from before the session (local history in preview, `set_logs` +
 * `personal_records` when signed in); deltas compare with the previous session of the same kind.
 * Score points are only read (server-written `daily_scores`), never computed here.
 */
import { time, workout } from '@aurafit/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { deviceTimeZone } from '@/lib/locale';

import {
  isServerSessionId,
  todayLocal,
  useCanSync,
  useDayScore,
  usePreviousServerSession,
  usePriorBests,
  useTrainingSets,
  useWorkoutSessionDetail,
  type DayScore,
} from './api';
import type { ReviewWindows } from './pastLog';
import { useNow } from './restTimer';
import { setsKey } from './sessionSwap';
import { useWorkoutStore, type SessionReflection } from './store';
import {
  bestsFromHistory,
  compareTotals,
  inputFromActive,
  inputFromFinished,
  inputFromSets,
  moveFinished,
  previousComparable,
  summarizeSession,
  totalsOf,
  withReviewWindow,
  type BestsBySlug,
  type ComparableRef,
  type SessionTotals,
  type SummaryInput,
  type TotalsDelta,
  type WorkoutSummary,
} from './summary';

export interface SummarySession extends ComparableRef {
  /** `review`: still running, not saved yet · `saved`: finished. */
  mode: 'review' | 'saved';
  local: boolean;
  endedAt: string;
  localDate: string;
  profileKind: workout.EquipmentProfileKind | null;
  /** RPE / note, or null when they cannot be edited here (session only on the server). */
  reflection: SessionReflection | null;
  input: SummaryInput;
}

export interface SummaryRecovery {
  /** Current recovery of every head of the muscles trained. */
  heads: Partial<Record<workout.MuscleHeadCode, workout.HeadRecovery>>;
  /** Longest wait (hours) until those muscles are ready again; 0 when all are ready. */
  hoursUntilReady: number;
}

export type SummaryScore = { state: 'pending' | 'incomplete' } | ({ state: 'closed' } & DayScore);

export type SessionSummaryState =
  | { status: 'loading' | 'missing' }
  | { status: 'error'; retry: () => void }
  | {
      status: 'ready';
      session: SummarySession;
      summary: WorkoutSummary;
      /** False while earlier bests are loading (PRs not known yet). */
      recordsReady: boolean;
      /** First fetch of the earlier bests in progress (placeholders; false once it failed). */
      recordsLoading: boolean;
      previous: { startedAt: string; totals: SessionTotals; delta: TotalsDelta } | null;
      /** True once `previous` is known (null then means: first session of this kind). */
      previousReady: boolean;
      /** First fetch of the previous session in progress (placeholders; false once it failed). */
      previousLoading: boolean;
      /** Null when the session is older than the 7-day recovery window or trained no muscle. */
      recovery: SummaryRecovery | null;
      /** Null in preview mode or when the day's score is not relevant any more. */
      score: SummaryScore | null;
    };

const NO_BESTS: BestsBySlug = {};
const DAY_MS = 86_400_000;

/** `review` (useReviewTime): start and end of the running session as they will be saved. */
export function useSessionSummary(sessionId: string | undefined, review: ReviewWindows | null): SessionSummaryState {
  const { t } = useTranslation('workout');
  const canSync = useCanSync();
  const active = useWorkoutStore((s) => (sessionId && s.active?.id === sessionId ? s.active : null));
  const finished = useWorkoutStore((s) => s.finished);
  const localHistory = useWorkoutStore((s) => s.localHistory);
  const record = !active && sessionId ? (finished.find((f) => f.id === sessionId) ?? null) : null;
  const nowMs = useNow(30_000, true);
  // Also read for a synced session kept on this device: its exercises or times may have been changed elsewhere.
  const remote = useWorkoutSessionDetail(!active && !record?.local ? sessionId : undefined);
  const quickTitle = t('session.quickTitle');

  const session = useMemo((): SummarySession | null => {
    const zone = deviceTimeZone();
    if (active && review) {
      const { startedAt, endedAt } = review.window;
      return {
        mode: 'review',
        id: active.id,
        local: active.local,
        title: active.title,
        startedAt,
        endedAt,
        localDate: time.localDate(startedAt, zone),
        plannedSessionId: active.plannedSessionId,
        profileKind: active.profileKind,
        reflection: { rpe: active.rpe ?? null, note: active.note ?? null },
        input: inputFromActive(withReviewWindow(active, review.base, review.window), endedAt),
      };
    }
    if (record) {
      const row = record.local ? undefined : remote.data;
      const server = row?.sets;
      const kept = row?.endedAt ? moveFinished(record, record, { startedAt: row.startedAt, endedAt: row.endedAt }) : record;
      const changed = !!server && server.length > 0 && setsKey(server) !== setsKey(record.exercises.flatMap((e) => e.sets));
      return {
        mode: 'saved',
        id: record.id,
        local: record.local,
        title: record.title,
        startedAt: kept.startedAt,
        endedAt: kept.endedAt,
        localDate: time.localDate(kept.startedAt, zone),
        plannedSessionId: record.plannedSessionId,
        profileKind: record.profileKind,
        reflection: { rpe: record.rpe, note: record.note },
        input: changed ? inputFromSets(kept.startedAt, kept.endedAt, server) : inputFromFinished(kept),
      };
    }
    const d = remote.data;
    if (!d) return null;
    const endedAt = d.endedAt ?? d.sets.at(-1)?.completedAt ?? d.startedAt;
    return {
      mode: 'saved',
      id: d.id,
      local: false,
      title: d.plannedName ?? quickTitle,
      startedAt: d.startedAt,
      endedAt,
      localDate: d.localDate,
      plannedSessionId: d.plannedSessionId,
      profileKind: d.profileKind,
      reflection: null,
      input: inputFromSets(d.startedAt, endedAt, d.sets),
    };
  }, [active, review, record, remote.data, quickTitle]);

  // ---- previous bests (WRK-07)
  const synced = !!session && !session.local;
  const slugs = useMemo(() => [...new Set(session?.input.exercises.map((e) => e.slug) ?? [])], [session]);
  const serverBests = usePriorBests(synced ? slugs : [], synced ? session?.startedAt : undefined);
  const localBests = useMemo(() => {
    if (!session?.local) return NO_BESTS;
    const start = Date.parse(session.startedAt);
    return bestsFromHistory(localHistory.filter((s) => s.sessionId !== session.id && Date.parse(s.completedAt) < start));
  }, [session, localHistory]);
  const bests = synced ? (serverBests.data ?? NO_BESTS) : localBests;
  const recordsReady = !synced || !canSync || slugs.length === 0 || serverBests.isSuccess;
  // `isLoading` (not `isPending`): a disabled query is pending forever.
  const recordsLoading = !recordsReady && serverBests.isLoading;

  const summary = useMemo(() => (session ? summarizeSession(session.input, bests) : null), [session, bests]);

  // ---- previous session of the same kind
  const serverPrevious = usePreviousServerSession(synced ? session : null);
  const previous = useMemo(() => {
    if (!session || !summary) return null;
    let prev: { startedAt: string; totals: SessionTotals } | null = null;
    if (session.local) {
      const match = previousComparable(
        finished.filter((f) => f.local),
        session
      );
      if (match) {
        prev = {
          startedAt: match.startedAt,
          totals: totalsOf(match.startedAt, match.endedAt, match.exercises.flatMap((e) => e.sets)),
        };
      }
    } else {
      prev = serverPrevious.data ?? null;
    }
    return prev ? { ...prev, delta: compareTotals(summary, prev.totals) } : null;
  }, [session, summary, finished, serverPrevious.data]);

  // ---- effect on recovery (WRK-10): current state of the muscles trained
  const training = useTrainingSets(8);
  const recovery = useMemo((): SummaryRecovery | null => {
    if (!session || !summary || summary.muscles.length === 0) return null;
    if (Date.parse(session.endedAt) < nowMs - workout.WHY_WINDOW_DAYS * DAY_MS) return null;
    const own = session.input.exercises.flatMap((e) => e.sets);
    const sets = [...training.sets.filter((s) => s.sessionId !== session.id), ...own];
    const all = workout.computeHeadRecovery(sets, new Date(nowMs).toISOString());
    const heads: SummaryRecovery['heads'] = {};
    let hoursUntilReady = 0;
    for (const m of summary.muscles) {
      for (const h of workout.MUSCLE_HEADS_BY_MUSCLE[m.muscle]) {
        heads[h] = all[h];
        hoursUntilReady = Math.max(hoursUntilReady, all[h].hoursUntilReady);
      }
    }
    return { heads, hoursUntilReady };
  }, [session, summary, training.sets, nowMs]);

  // ---- day score (read-only; written by close-day)
  const scoreQuery = useDayScore(session?.localDate, synced);
  let score: SummaryScore | null = null;
  if (session && synced && canSync && scoreQuery.isSuccess) {
    if (scoreQuery.data) score = scoreQuery.data.result === 'incomplete' ? { state: 'incomplete' } : { state: 'closed', ...scoreQuery.data };
    // Not closed yet: today's (or last night's, before the 03:00 close) session still counts.
    else if (session.localDate >= time.addDays(todayLocal(), -1)) score = { state: 'pending' };
  }

  if (session && summary) {
    const previousReady = !synced || !canSync || serverPrevious.isSuccess;
    const previousLoading = !previousReady && serverPrevious.isLoading;
    return {
      status: 'ready',
      session,
      summary,
      recordsReady,
      recordsLoading,
      previous,
      previousReady,
      previousLoading,
      recovery,
      score,
    };
  }
  if (!canSync || !isServerSessionId(sessionId)) return { status: 'missing' };
  if (remote.isLoading) return { status: 'loading' };
  if (remote.isError) return { status: 'error', retry: () => void remote.refetch() };
  return { status: 'missing' };
}
