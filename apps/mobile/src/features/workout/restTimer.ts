/**
 * WRK-16 rest timer: in-app countdown + a local notification so the user is pinged when the
 * rest ends while the app is in the background. Notification failures never block the timer.
 *
 * The countdown is always derived from `rest.endsAt` (a timestamp kept in the persisted store),
 * never from counting ticks: background tabs throttle or pause timers, so the value is re-read on
 * every tick and as soon as the app / tab is visible again. The web app has no local
 * notifications: it keeps the screen awake, and on a device with push on the end of the rest is
 * pushed by the server (WRK-22, features/notifications/timerPush) – see the store subscription below.
 */
import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { cancelTimerPush, scheduleTimerPush } from '@/features/notifications/timerPush';
import i18n from '@/i18n';
import { haptics } from '@/ui';

import { useWorkoutStore, type RestState } from './store';
import { sfx } from '@/lib/sfx';

export const REST_STEP_SEC = 15;
export const REST_MIN_SEC = 15;
export const REST_MAX_SEC = 600;

/** Local notifications exist only in the native app (web: no API without a push server). */
const canNotify = Platform.OS !== 'web';

let permissionAsked = false;

async function scheduleRestEnd(seconds: number): Promise<string | null> {
  if (!canNotify) return null;
  try {
    if (!permissionAsked) {
      permissionAsked = true;
      const current = await Notifications.getPermissionsAsync();
      if (!current.granted && current.canAskAgain) await Notifications.requestPermissionsAsync();
    }
    const status = await Notifications.getPermissionsAsync();
    if (!status.granted) return null;
    return await Notifications.scheduleNotificationAsync({
      content: {
        title: i18n.t('workout:session.notification.title'),
        body: i18n.t('workout:session.notification.body'),
        sound: true,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, seconds) },
    });
  } catch {
    return null;
  }
}

async function cancel(id: string | null | undefined): Promise<void> {
  if (!id || !canNotify) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // already fired / unavailable
  }
}

/**
 * Web (WRK-22): every change of the running rest – start, ± 15 s, skip, workout ended, reload with
 * a rest still running – moves or removes the server push. No-op on native (local notification above).
 */
useWorkoutStore.subscribe((state, previous) => {
  const endsAt = state.rest?.endsAt ?? null;
  if (endsAt === (previous.rest?.endsAt ?? null)) return;
  if (endsAt !== null) scheduleTimerPush('rest_done', endsAt);
  else cancelTimerPush('rest_done');
});

const clampRest = (sec: number) => Math.min(REST_MAX_SEC, Math.max(REST_MIN_SEC, Math.round(sec)));

/** Whole seconds left on a rest at `now` (0 once it has ended). */
export function restRemainingSec(rest: Pick<RestState, 'endsAt'>, now: number): number {
  return Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
}

export async function startRest(durationSec: number, target: Pick<RestState, 'exerciseIndex' | 'setIndex'>) {
  const { rest, setRest } = useWorkoutStore.getState();
  await cancel(rest?.notificationId);
  const duration = clampRest(durationSec);
  const endsAt = Date.now() + duration * 1000;
  setRest({ endsAt, durationSec: duration, notificationId: null, ...target });
  const notificationId = await scheduleRestEnd(duration);
  if (!notificationId) return;
  const latest = useWorkoutStore.getState().rest;
  if (latest && latest.endsAt === endsAt) setRest({ ...latest, notificationId });
  else await cancel(notificationId);
}

/** ±15 s on a running timer (reschedules the notification). */
export async function adjustRest(deltaSec: number) {
  const { rest, setRest } = useWorkoutStore.getState();
  if (!rest) return;
  const remaining = Math.max(0, (rest.endsAt - Date.now()) / 1000) + deltaSec;
  if (remaining <= 0) return skipRest();
  await cancel(rest.notificationId);
  const endsAt = Date.now() + remaining * 1000;
  setRest({ ...rest, endsAt, durationSec: Math.max(REST_MIN_SEC, rest.durationSec + deltaSec), notificationId: null });
  const notificationId = await scheduleRestEnd(remaining);
  if (!notificationId) return;
  const latest = useWorkoutStore.getState().rest;
  if (latest && latest.endsAt === endsAt) setRest({ ...latest, notificationId });
  else await cancel(notificationId);
}

export async function skipRest() {
  const { rest, setRest } = useWorkoutStore.getState();
  setRest(null);
  await cancel(rest?.notificationId);
}

/**
 * `Date.now()`, refreshed every `intervalMs` while `enabled` and right when the app / tab comes
 * back to the foreground (React Native Web maps `AppState` to `visibilitychange`).
 */
export function useNow(intervalMs: number, enabled: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => setNow(Date.now());
    const tick = setInterval(refresh, intervalMs);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(tick);
      sub.remove();
    };
  }, [intervalMs, enabled]);
  return now;
}

/** Seconds left on the rest timer (null when no rest). Fires a success haptic at zero. */
export function useRestRemaining(): number | null {
  const rest = useWorkoutStore((s) => s.rest);
  const now = useNow(250, !!rest);
  useEffect(() => {
    if (!rest) return;
    const msLeft = Math.max(0, rest.endsAt - Date.now());
    const done = setTimeout(() => {
      haptics.success();
      sfx.play('chime');
    }, msLeft);
    const clear = setTimeout(() => {
      if (useWorkoutStore.getState().rest?.endsAt === rest.endsAt) useWorkoutStore.getState().setRest(null);
    }, msLeft + 1500);
    return () => {
      clearTimeout(done);
      clearTimeout(clear);
    };
  }, [rest]);
  if (!rest) return null;
  return restRemainingSec(rest, now);
}

/** Elapsed seconds since an ISO start time, ticking every second. */
export function useElapsed(startIso: string | undefined): number {
  const now = useNow(1000, !!startIso);
  return startIso ? Math.max(0, Math.floor((now - Date.parse(startIso)) / 1000)) : 0;
}
