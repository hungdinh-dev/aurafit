/**
 * Where a notification type goes (NTF-02). Stored as two lists in `notification_preferences`:
 *   muted_topics       – the type is off: nothing is created;
 *   push_muted_topics  – the type stays in the inbox but is not pushed to the device.
 * The timer pushes (WRK-22 rest, TSK-02 focus, WRK-46 forgotten workout) never reach the inbox, so they
 * are only on or off: `rest_timer` / `focus_timer` / `finish_workout` in push_muted_topics.
 * Must match the checks in supabase/migrations/20261230090000_training_rules.sql (the last one to restate them).
 */
import { NOTIFICATION_TOPICS, type NotificationTopic, type TimerPushKind } from './kinds';

export const NOTIFICATION_CHANNELS = ['push', 'inbox', 'off'] as const;
/** push = inbox + the device's lock screen · inbox = in the app only · off = not created. */
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const TIMER_PUSH_SWITCHES = ['rest_timer', 'focus_timer', 'finish_workout'] as const;
export type TimerPushSwitch = (typeof TIMER_PUSH_SWITCHES)[number];

/** Every value `push_muted_topics` may hold. */
export const PUSH_MUTABLE = [...NOTIFICATION_TOPICS, ...TIMER_PUSH_SWITCHES] as const;
export type PushMutable = NotificationTopic | TimerPushSwitch;

export function isPushMutable(value: string): value is PushMutable {
  return (PUSH_MUTABLE as readonly string[]).includes(value);
}

const TIMER_SWITCH: Record<TimerPushKind, TimerPushSwitch> = {
  rest_done: 'rest_timer',
  focus_done: 'focus_timer',
  workout_idle: 'finish_workout',
};

export function timerSwitchOf(kind: TimerPushKind): TimerPushSwitch {
  return TIMER_SWITCH[kind];
}

export type ChannelLists = { mutedTopics: readonly NotificationTopic[]; pushMutedTopics: readonly PushMutable[] };

/** The channel of one topic. "Off" wins over "inbox only". */
export function channelOf(topic: NotificationTopic, lists: ChannelLists): NotificationChannel {
  if (lists.mutedTopics.includes(topic)) return 'off';
  return lists.pushMutedTopics.includes(topic) ? 'inbox' : 'push';
}

/**
 * Both lists after one topic moved to `channel`. A topic that is off keeps no "inbox only" mark,
 * so switching it back on starts from the default (push).
 */
export function withChannel(
  lists: ChannelLists,
  topic: NotificationTopic,
  channel: NotificationChannel,
): { mutedTopics: NotificationTopic[]; pushMutedTopics: PushMutable[] } {
  const muted = lists.mutedTopics.filter((t) => t !== topic);
  const pushMuted = lists.pushMutedTopics.filter((t) => t !== topic);
  if (channel === 'off') muted.push(topic);
  if (channel === 'inbox') pushMuted.push(topic);
  return { mutedTopics: muted, pushMutedTopics: pushMuted };
}

export function timerPushOn(kind: TimerPushKind, pushMutedTopics: readonly PushMutable[]): boolean {
  return !pushMutedTopics.includes(timerSwitchOf(kind));
}

/** `push_muted_topics` after one timer push was switched on or off. */
export function withTimerPush(pushMutedTopics: readonly PushMutable[], kind: TimerPushKind, on: boolean): PushMutable[] {
  const key = timerSwitchOf(kind);
  const rest = pushMutedTopics.filter((t) => t !== key);
  return on ? rest : [...rest, key];
}
