/**
 * Notification kinds and topics (NTF-01, NTF-02). The single list for the app, the Edge Functions
 * and the push text. Must match the `notifications.kind` check, `private.notification_topic` and the
 * muted-topics checks in supabase/migrations/20261229110000_notes.sql (the last one to restate them).
 */
export const NOTIFICATION_KINDS = [
  'meal_reminder',
  'intake_check',
  'water_reminder',
  'weigh_reminder',
  'workout_reminder',
  'note_reminder',
  'streak_milestone',
  'streak_protected',
  'level_up',
  'badge_earned',
  'aura_tier_up',
  'perfect_week',
  'boss_spawned',
  'boss_defeated',
  /** Until 2026-12-29 the server changed targets by itself; kept for the rows already in inboxes. */
  'target_adjusted',
  'tdee_proposed',
  'weekly_meeting',
  'friend_request',
  'friend_accepted',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Kinds the app itself may insert (RLS); the server creates them too when the app is closed. */
export const REMINDER_KINDS = ['meal_reminder', 'water_reminder', 'weigh_reminder', 'workout_reminder'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/**
 * A time the user set themself (NOT-01). It is pushed in quiet hours too, one push per note, never
 * merged into a digest, and not counted in the daily cap of reminders.
 */
export const EXACT_TIME_KINDS = ['note_reminder'] as const;
export type ExactTimeKind = (typeof EXACT_TIME_KINDS)[number];

/** One switch per topic in the notification settings (NTF-02). */
export const NOTIFICATION_TOPICS = ['meal', 'water', 'weigh', 'workout', 'notes', 'achievements', 'boss', 'weekly', 'friends'] as const;
export type NotificationTopic = (typeof NOTIFICATION_TOPICS)[number];

const TOPIC: Record<NotificationKind, NotificationTopic> = {
  meal_reminder: 'meal',
  intake_check: 'meal',
  water_reminder: 'water',
  weigh_reminder: 'weigh',
  workout_reminder: 'workout',
  note_reminder: 'notes',
  streak_milestone: 'achievements',
  streak_protected: 'achievements',
  level_up: 'achievements',
  badge_earned: 'achievements',
  aura_tier_up: 'achievements',
  perfect_week: 'achievements',
  boss_spawned: 'boss',
  boss_defeated: 'boss',
  target_adjusted: 'weekly',
  tdee_proposed: 'weekly',
  weekly_meeting: 'weekly',
  friend_request: 'friends',
  friend_accepted: 'friends',
};

export function isNotificationKind(value: string): value is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(value);
}

export function isReminderKind(value: string): value is ReminderKind {
  return (REMINDER_KINDS as readonly string[]).includes(value);
}

export function isExactTimeKind(value: string): value is ExactTimeKind {
  return (EXACT_TIME_KINDS as readonly string[]).includes(value);
}

export function topicOf(kind: NotificationKind): NotificationTopic {
  return TOPIC[kind];
}

/**
 * Timers that end while the phone is locked (WRK-22, TSK-02) and the reminder of a workout nobody
 * ended (WRK-46 `workout_idle`: minutes after the last set). They are pushed at a moment the app
 * chose (`scheduled_pushes`) and never stored in the inbox. Must match the `scheduled_pushes.kind`
 * check in the last migration that restates it (20261230090000_training_rules.sql).
 */
export const TIMER_PUSH_KINDS = ['rest_done', 'focus_done', 'workout_idle'] as const;
export type TimerPushKind = (typeof TIMER_PUSH_KINDS)[number];

export function isTimerPushKind(value: string): value is TimerPushKind {
  return (TIMER_PUSH_KINDS as readonly string[]).includes(value);
}

/** The user waits for the end of a rest or a focus session; a forgotten workout can wait: not in quiet hours. */
export function timerWaitsForQuietHours(kind: TimerPushKind): boolean {
  return kind === 'workout_idle';
}
