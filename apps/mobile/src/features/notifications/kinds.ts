import type { SFSymbol } from '@/ui';

/**
 * Notification kinds (NTF-01). Must match the `notifications.kind` check and
 * `private.notification_topic` in supabase/migrations/20261216000000_notifications_rest_mode.sql,
 * and supabase/functions/_shared/notify.ts.
 */
export const NOTIFICATION_KINDS = [
  'meal_reminder',
  'water_reminder',
  'weigh_reminder',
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

/** Kinds the app itself may insert (RLS); everything else is written by the server. */
export const REMINDER_KINDS = ['meal_reminder', 'water_reminder', 'weigh_reminder'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** One switch per topic in the notification settings (NTF-02). */
export const NOTIFICATION_TOPICS = ['meal', 'water', 'weigh', 'achievements', 'boss', 'weekly', 'friends'] as const;
export type NotificationTopic = (typeof NOTIFICATION_TOPICS)[number];

const TOPIC: Record<NotificationKind, NotificationTopic> = {
  meal_reminder: 'meal',
  water_reminder: 'water',
  weigh_reminder: 'weigh',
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

export function topicOf(kind: NotificationKind): NotificationTopic {
  return TOPIC[kind];
}

/** Filter chips of the centre (Notifications.dc.html). */
export const NOTIFICATION_CATEGORIES = ['coach', 'friends', 'reminders'] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export function categoryOf(kind: NotificationKind): NotificationCategory {
  const topic = TOPIC[kind];
  if (topic === 'friends') return 'friends';
  if (topic === 'meal' || topic === 'water' || topic === 'weigh') return 'reminders';
  return 'coach';
}

type IconTone = 'mint' | 'blue' | 'teal' | 'indigo' | 'pink' | 'orange' | 'green';

export const KIND_ICON: Record<NotificationKind, { symbol: SFSymbol; tone: IconTone }> = {
  meal_reminder: { symbol: 'fork.knife', tone: 'orange' },
  water_reminder: { symbol: 'drop.fill', tone: 'blue' },
  weigh_reminder: { symbol: 'scalemass.fill', tone: 'teal' },
  streak_milestone: { symbol: 'flame.fill', tone: 'orange' },
  streak_protected: { symbol: 'shield.fill', tone: 'indigo' },
  level_up: { symbol: 'star.fill', tone: 'mint' },
  badge_earned: { symbol: 'rosette', tone: 'mint' },
  aura_tier_up: { symbol: 'sparkles', tone: 'indigo' },
  perfect_week: { symbol: 'party.popper.fill', tone: 'pink' },
  boss_spawned: { symbol: 'target', tone: 'pink' },
  boss_defeated: { symbol: 'trophy.fill', tone: 'green' },
  target_adjusted: { symbol: 'chart.line.uptrend.xyaxis', tone: 'teal' },
  friend_request: { symbol: 'person.2.fill', tone: 'indigo' },
  friend_accepted: { symbol: 'person.2.fill', tone: 'green' },
};

/** In-app routes a notification may open (the stored `link` must be one of these). */
const SAFE_LINKS = new Set(['/me', '/coach/quests', '/plan', '/friends', '/food/add', '/today', '/progress/weight']);

export function safeLink(link: string | null | undefined): string | null {
  return link && SAFE_LINKS.has(link) ? link : null;
}
