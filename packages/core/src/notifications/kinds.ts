/**
 * Notification kinds and topics (NTF-01, NTF-02). The single list for the app, the Edge Functions
 * and the push text. Must match the `notifications.kind` check and `private.notification_topic`
 * in supabase/migrations/20261216000000_notifications_rest_mode.sql (`workout_reminder` and the
 * `workout` topic: WRK-35, added by a later migration).
 */
export const NOTIFICATION_KINDS = [
  'meal_reminder',
  'water_reminder',
  'weigh_reminder',
  'workout_reminder',
  'streak_milestone',
  'streak_protected',
  'level_up',
  'badge_earned',
  'aura_tier_up',
  'perfect_week',
  'boss_spawned',
  'boss_defeated',
  'target_adjusted',
  'friend_request',
  'friend_accepted',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Kinds the app itself may insert (RLS); the server creates them too when the app is closed. */
export const REMINDER_KINDS = ['meal_reminder', 'water_reminder', 'weigh_reminder', 'workout_reminder'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** One switch per topic in the notification settings (NTF-02). */
export const NOTIFICATION_TOPICS = ['meal', 'water', 'weigh', 'workout', 'achievements', 'boss', 'weekly', 'friends'] as const;
export type NotificationTopic = (typeof NOTIFICATION_TOPICS)[number];

const TOPIC: Record<NotificationKind, NotificationTopic> = {
  meal_reminder: 'meal',
  water_reminder: 'water',
  weigh_reminder: 'weigh',
  workout_reminder: 'workout',
  streak_milestone: 'achievements',
  streak_protected: 'achievements',
  level_up: 'achievements',
  badge_earned: 'achievements',
  aura_tier_up: 'achievements',
  perfect_week: 'achievements',
  boss_spawned: 'boss',
  boss_defeated: 'boss',
  target_adjusted: 'weekly',
  friend_request: 'friends',
  friend_accepted: 'friends',
};

export function isNotificationKind(value: string): value is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(value);
}

export function isReminderKind(value: string): value is ReminderKind {
  return (REMINDER_KINDS as readonly string[]).includes(value);
}

export function topicOf(kind: NotificationKind): NotificationTopic {
  return TOPIC[kind];
}

/**
 * Timers that end while the phone is locked (WRK-22, TSK-02). They are pushed at a moment the app
 * chose (`scheduled_pushes`) and never stored in the inbox. Must match the `scheduled_pushes.kind`
 * check in supabase/migrations/20261219000000_web_push.sql.
 */
export const TIMER_PUSH_KINDS = ['rest_done', 'focus_done'] as const;
export type TimerPushKind = (typeof TIMER_PUSH_KINDS)[number];

export function isTimerPushKind(value: string): value is TimerPushKind {
  return (TIMER_PUSH_KINDS as readonly string[]).includes(value);
}
