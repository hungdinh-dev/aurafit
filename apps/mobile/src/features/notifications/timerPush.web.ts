/**
 * Timer pushes (WRK-22 rest, TSK-02 focus, WRK-46 forgotten workout) – web build. Same exports as timerPush.ts.
 *
 * A web app cannot schedule a local notification, and its JavaScript stops when the phone locks.
 * So when a timer starts on a device with push on, the end time goes to `scheduled_pushes`
 * (one row per user and kind); the `send-push` Edge Function pushes at that moment and deletes the
 * row. Cancelling (pause, skip, session ended) deletes the row.
 *
 * While the app stays in front, the in-app sound and haptic already tell the user: the push is
 * taken back a few seconds before it would fire. That timeout only runs when the page is alive and
 * visible – exactly the case where the push is not needed. Not so for a forgotten workout: the session
 * screen stays on by itself, so a page in front does not mean that anybody looks at it.
 *
 * Best effort: nothing here may break a timer. Requests run one after another per kind, so a
 * quick "+15 s" after starting cannot be overtaken by the older request.
 */
import { kv } from '@/lib/storage';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { isPushActive } from './push';
import { timerLink } from './pushLogic';
import type { TimerPushKind, TimerPushOptions } from './timerPush';

/** The server works on a one-minute tick: a push for a timer this short would come too late to matter. */
const MIN_LEAD_MS = 10_000;
/** How long before the end the push is taken back when the app is in front. */
const TAKE_BACK_MS = 4000;

const keyOf = (kind: TimerPushKind) => `aurafit.push.timer.${kind}`;
/** Remembered across reloads: timers start before the settings are loaded again. */
const offKeyOf = (kind: TimerPushKind) => `aurafit.push.timer-off.${kind}`;
const takeBack = new Map<TimerPushKind, ReturnType<typeof setTimeout>>();
const queues = new Map<TimerPushKind, Promise<void>>();

function enqueue(kind: TimerPushKind, work: () => Promise<void>): void {
  const next = (queues.get(kind) ?? Promise.resolve()).then(work).catch(() => {});
  queues.set(kind, next);
}

function clearTakeBack(kind: TimerPushKind) {
  const timer = takeBack.get(kind);
  if (timer) clearTimeout(timer);
  takeBack.delete(kind);
}

export function scheduleTimerPush(kind: TimerPushKind, fireAtMs: number, { link: route, params }: TimerPushOptions = {}): void {
  clearTakeBack(kind);
  if (!isSupabaseConfigured || !isPushActive() || typeof window === 'undefined') return;
  const lead = fireAtMs - Date.now();
  // Switched off in the notification settings (the server drops such a row as well).
  if (lead < MIN_LEAD_MS || kv.getString(offKeyOf(kind))) {
    cancelTimerPush(kind); // an older, longer timer of this kind must not fire instead
    return;
  }
  const link = route ? timerLink(route, '') : timerLink(window.location.pathname, window.location.search);
  enqueue(kind, async () => {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;
    const { error } = await supabase
      .from('scheduled_pushes')
      .upsert(
        { user_id: userId, kind, fire_at: new Date(fireAtMs).toISOString(), link, ...(params && { params: { ...params } }) },
        { onConflict: 'user_id,kind' }
      );
    if (!error) kv.setString(keyOf(kind), String(fireAtMs));
  });
  if (kind === 'workout_idle') return;
  takeBack.set(
    kind,
    setTimeout(() => {
      takeBack.delete(kind);
      if (document.visibilityState === 'visible') cancelTimerPush(kind);
    }, lead - TAKE_BACK_MS),
  );
}

export function cancelTimerPush(kind: TimerPushKind): void {
  clearTakeBack(kind);
  if (!isSupabaseConfigured) return;
  enqueue(kind, async () => {
    // Only when a row may exist (remembered across reloads): no request for every finished set.
    if (!kv.getString(keyOf(kind))) return;
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;
    const { error } = await supabase.from('scheduled_pushes').delete().eq('user_id', userId).eq('kind', kind);
    if (!error) kv.remove(keyOf(kind));
  });
}

export function setTimerPushEnabled(kind: TimerPushKind, on: boolean): void {
  const wasOff = !!kv.getString(offKeyOf(kind));
  if (on === !wasOff) return;
  if (on) kv.remove(offKeyOf(kind));
  else {
    kv.setString(offKeyOf(kind), '1');
    cancelTimerPush(kind); // a timer that is running right now stays silent too
  }
}
