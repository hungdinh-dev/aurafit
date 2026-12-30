import type { notifications } from '@aurafit/core';

/**
 * Timer pushes (WRK-22 rest, TSK-02 focus, WRK-46 forgotten workout) – native build: nothing to do,
 * the app schedules a local notification itself (expo-notifications). The web build is timerPush.web.ts.
 */
export type TimerPushKind = notifications.TimerPushKind;

export interface TimerPushOptions {
  /** Route a tap opens; without it, the screen the user is on now. */
  link?: string;
  /** Values for the text (`timerPushText`). */
  params?: { title?: string; minutes?: number };
}

/** Asks the server to push when the timer ends (`fireAtMs` = epoch ms). Replaces an earlier one. */
export function scheduleTimerPush(_kind: TimerPushKind, _fireAtMs: number, _options?: TimerPushOptions): void {}

/** The timer was paused, skipped or finished in the app: no push. */
export function cancelTimerPush(_kind: TimerPushKind): void {}

/** The user's switch for this timer push (NTF-02). Off: nothing is scheduled. */
export function setTimerPushEnabled(_kind: TimerPushKind, _on: boolean): void {}
