import * as Notifications from 'expo-notifications';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Platform, StyleSheet, View } from 'react-native';

import { useCoachSettings } from '@/features/coach/api';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday, shortTime } from '@/features/coach/lib/clock';
import { cancelTimerPush, scheduleTimerPush } from '@/features/notifications/timerPush';
import { useFinishFocusSession, useSetTaskLog, useStartFocusSession, useTaskLogs } from '@/features/tasks/api';
import {
  clearFocusSession,
  focusSessionRemainingMs,
  focusSessionStatus,
  loadFocusSession,
  pauseFocusSession,
  restorableFocusSession,
  resumeFocusSession,
  saveFocusSession,
  updateStoredFocusSession,
  type FocusSession,
} from '@/features/tasks/focusSession';
import { DEFAULT_FOCUS_MIN, formatCountdown } from '@/features/tasks/logic';
import { useKeepScreenAwake } from '@/features/workout/useKeepScreenAwake';
import { useAuth } from '@/lib/auth';
import {
  Button,
  GroupedList,
  GlassButton,
  ListRow,
  MIN_TOUCH,
  ProgressRing,
  Screen,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Text,
  haptics,
  radii,
  spacing,
} from '@/ui';
import { sfx } from '@/lib/sfx';

const LENGTHS = ['25', '50', '90'] as const;
/**
 * Local notifications exist only in the native app. On web the screen stays on, and on a device
 * with push on the server pushes the end of the session (TSK-02, features/notifications/timerPush).
 */
const CAN_NOTIFY = Platform.OS !== 'web';

const cancelNotification = (id: string | null | undefined) => {
  if (id) void Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  // Web: the end is a server push without a local id – paused, stopped or finished here: take it back.
  if (!CAN_NOTIFY) cancelTimerPush('focus_done');
};

/**
 * Làm việc tập trung (TSK-02): focus timer with a local notification at the end. Time left is
 * always derived from timestamps, so it is right after the app / browser tab was in the background.
 * The running session is persisted (features/tasks/focusSession.ts): leaving the screen, reloading
 * the page or killing the app keeps it, and opening the screen again restores it – completing it
 * right away when its time ran out meanwhile. One session at a time: a stored one wins over params.
 */
export default function FocusScreen() {
  const { t } = useTranslation(['tasks', 'common']);
  const router = useRouter();
  const params = useLocalSearchParams<{ taskId?: string; title?: string; done?: string; target?: string }>();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const settings = useCoachSettings();
  const start = useStartFocusSession();
  const finish = useFinishFocusSession();
  const today = localToday();

  const [session, setSession] = useState<FocusSession | null>(() => restorableFocusSession(userId, Date.now()));
  const [finished, setFinished] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [length, setLength] = useState<(typeof LENGTHS)[number]>(String(DEFAULT_FOCUS_MIN) as '50');
  /** startedAt of the session already completed (guards against a double tick). */
  const completedAt = useRef<number | null>(null);
  /** Set by "End session": late async results must not store the session again. */
  const closed = useRef(false);
  /** Bumped on every start / pause / stop: a notification scheduled for an older segment is cancelled. */
  const segment = useRef(0);

  const setLog = useSetTaskLog(session?.day ?? today);
  const todayLogs = useTaskLogs(today);

  const taskId = session ? session.taskId : (params.taskId ?? null);
  const title = session ? session.title : (params.title ?? null);
  const target = session ? session.target : Number(params.target ?? 1) || 1;
  const loggedToday = taskId ? todayLogs.data?.find((l) => l.task_id === taskId)?.value : undefined;
  /** Sessions done before the next start (today's log when loaded, else what the tasks list passed). */
  const doneBefore = loggedToday != null ? Number(loggedToday) : Number(params.done ?? 0) || 0;
  const plannedMin = session && !finished ? session.plannedMin : Number(length);
  const remaining = session ? focusSessionRemainingMs(session, now) : plannedMin * 60_000;
  const paused = session?.pausedAt != null;
  const running = session != null && !paused && !finished;
  useKeepScreenAwake(running);

  // Persist every change of the active session.
  useEffect(() => {
    if (session && !finished && !closed.current) saveFocusSession(session);
  }, [session, finished]);

  // Drop an abandoned session (paused for many hours) instead of restoring it.
  useEffect(() => {
    const stored = loadFocusSession(userId);
    if (!stored || focusSessionStatus(stored, Date.now()) !== 'stale') return;
    clearFocusSession();
    cancelNotification(stored.notificationId);
    if (stored.sessionId) finish.mutate({ sessionId: stored.sessionId, completed: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scheduleEnd = async (startedAt: number, ms: number) => {
    // Web: no local scheduling (and no permission prompt here) – the server pushes when push is on.
    if (!CAN_NOTIFY) {
      scheduleTimerPush('focus_done', Date.now() + ms);
      return;
    }
    const mine = ++segment.current;
    try {
      const perm = await Notifications.getPermissionsAsync();
      const granted = perm.granted || (await Notifications.requestPermissionsAsync()).granted;
      if (!granted) return;
      const id = await Notifications.scheduleNotificationAsync({
        content: { title: t('tasks:notifTitle'), body: t('tasks:notifBody'), sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(ms / 1000)) },
      });
      if (segment.current !== mine) {
        cancelNotification(id); // paused, stopped or finished meanwhile
        return;
      }
      setSession((cur) => (cur && cur.startedAt === startedAt ? { ...cur, notificationId: id } : cur));
      updateStoredFocusSession(startedAt, { notificationId: id }); // also when the screen is already gone
    } catch {
      // notifications are best-effort (simulator / permissions)
    }
  };

  /** Time is up – while open, in the background, or before a reload / app kill. */
  const complete = (s: FocusSession) => {
    if (completedAt.current === s.startedAt) return;
    completedAt.current = s.startedAt;
    segment.current++;
    setFinished(true);
    clearFocusSession();
    cancelNotification(s.notificationId);
    haptics.heavy();
    sfx.play('fanfare');
    if (s.sessionId) finish.mutate({ sessionId: s.sessionId, completed: true });
    if (s.taskId) {
      const value = s.doneBefore + 1;
      setLog.mutate({ taskId: s.taskId, value, completed: value >= s.target, source: 'timer' });
    }
  };

  useEffect(() => {
    if (!running || !session) return;
    const tick = () => {
      const ts = Date.now();
      setNow(ts);
      if (focusSessionRemainingMs(session, ts) <= 0) complete(session);
    };
    // A restored session may already be over: catch up immediately, not after the first second.
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    // Timers are throttled or paused in the background: catch up as soon as the screen is back.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      clearTimeout(first);
      clearInterval(id);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, session]);

  const onStart = () => {
    const ts = Date.now();
    const minutes = Number(length);
    const next: FocusSession = {
      v: 1,
      userId,
      taskId,
      title,
      day: today,
      doneBefore,
      target,
      plannedMin: minutes,
      startedAt: ts,
      pausedMs: 0,
      pausedAt: null,
      sessionId: null,
      notificationId: null,
    };
    closed.current = false;
    completedAt.current = null;
    setSession(next);
    setNow(ts);
    setFinished(false);
    void scheduleEnd(ts, minutes * 60_000);
    start
      .mutateAsync({ taskId, plannedMin: minutes })
      .then((rowId) => {
        if (!rowId) return;
        if (closed.current) {
          finish.mutate({ sessionId: rowId, completed: false });
          return;
        }
        setSession((cur) => (cur && cur.startedAt === ts ? { ...cur, sessionId: rowId } : cur));
        updateStoredFocusSession(ts, { sessionId: rowId });
      })
      .catch(() => {
        // the timer works without the server row
      });
  };

  const onToggle = () => {
    if (!session) return;
    const ts = Date.now();
    if (session.pausedAt == null) {
      segment.current++;
      cancelNotification(session.notificationId);
      setSession(pauseFocusSession(session, ts));
    } else {
      const next = resumeFocusSession(session, ts);
      setSession(next);
      setNow(ts);
      void scheduleEnd(next.startedAt, focusSessionRemainingMs(next, ts));
    }
  };

  const onStop = () => {
    closed.current = true;
    segment.current++;
    clearFocusSession();
    if (session) {
      cancelNotification(session.notificationId);
      if (session.sessionId) finish.mutate({ sessionId: session.sessionId, completed: false });
    }
    // A restored page (web reload) may have no screen to go back to.
    if (router.canGoBack()) router.back();
    else router.replace('/tasks');
  };

  const stateText = finished
    ? t('tasks:finished')
    : session == null
      ? t('tasks:ready')
      : paused
        ? t('tasks:paused')
        : t('tasks:running');
  const work = settings.data?.work_start && settings.data.work_end
    ? `${shortTime(settings.data.work_start)}–${shortTime(settings.data.work_end)}`
    : null;
  const countdown = formatCountdown(remaining);
  const sessionNumber = session ? session.doneBefore + 1 : doneBefore + 1;
  const totalMs = (session?.plannedMin ?? plannedMin) * 60_000;

  return (
    <>
      <BackHeader />
      <Screen title={title ?? t('tasks:focus')} eyebrow={t('tasks:focusSession', { n: Math.min(sessionNumber, target), total: target })}>
        {session == null || finished ? (
          <View style={{ gap: 6 }}>
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('tasks:length')}
            </Text>
            <SegmentedControl
              accessibilityLabel={t('tasks:length')}
              value={length}
              onChange={setLength}
              options={LENGTHS.map((l) => ({ value: l, label: t('tasks:minutes', { count: Number(l) }) }))}
            />
          </View>
        ) : null}

        <View style={styles.center}>
          <ProgressRing
            size={240}
            strokeWidth={14}
            progress={1 - remaining / totalMs}
            accessibilityLabel={t('tasks:timerA11y', { time: countdown })}>
            <Text variant="metricLarge">{countdown}</Text>
            <Text variant="subheadline" color={paused && !finished ? 'warning' : 'tint'}>
              {stateText}
            </Text>
          </ProgressRing>
        </View>

        <View style={styles.controls}>
          {session == null || finished ? (
            <Button title={t('tasks:begin')} symbol="play.fill" onPress={onStart} />
          ) : (
            <>
              <GlassButton
                size={72}
                symbol={paused ? 'play.fill' : 'pause.fill'}
                prominent
                accessibilityLabel={paused ? t('tasks:resume') : t('tasks:pause')}
                onPress={onToggle}
              />
              <Button title={t('tasks:stop')} variant="gray" size="medium" onPress={onStop} />
            </>
          )}
        </View>

        {settings.isLoading || work || CAN_NOTIFY ? (
          <GroupedList footer={t('tasks:lockNote')}>
            {settings.isLoading ? (
              // Work hours come from the coach settings: placeholder row until they are loaded.
              <SkeletonGroup style={styles.skeletonRow}>
                <Skeleton width={30} height={30} radius={radii.tile} />
                <SkeletonText width="55%" style={styles.flex} />
              </SkeletonGroup>
            ) : work ? (
              <ListRow icon="moon.fill" title={t('tasks:workHours', { range: work })} />
            ) : null}
            {CAN_NOTIFY ? <ListRow icon="bell.fill" title={t('tasks:notifyOnEnd')} /> : null}
          </GroupedList>
        ) : (
          <Text variant="footnote" color="secondary" style={styles.caption}>
            {t('tasks:lockNote')}
          </Text>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  caption: { paddingHorizontal: spacing.lg },
  center: { alignItems: 'center', paddingVertical: spacing.lg },
  controls: { alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  /** Same box as a `ListRow` with an icon. */
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: MIN_TOUCH + 8,
  },
});
