import { notifications } from '@aurafit/core';

import type { SFSymbol } from '@/ui';

/**
 * Notification kinds and topics (NTF-01, NTF-02) come from `@aurafit/core`
 * (packages/core/src/notifications/kinds.ts) – one list for the app, the Edge Functions and the
 * push text. This file adds what only the app needs: filter chips, icons and safe links.
 */
const { NOTIFICATION_KINDS, REMINDER_KINDS, NOTIFICATION_TOPICS, isNotificationKind, topicOf } = notifications;
export { NOTIFICATION_KINDS, REMINDER_KINDS, NOTIFICATION_TOPICS, isNotificationKind, topicOf };
/** Where a type goes (NTF-02): push + inbox, inbox only, or off. */
export const { NOTIFICATION_CHANNELS, channelOf, withChannel, timerPushOn, withTimerPush, isPushMutable } = notifications;
export type NotificationChannel = notifications.NotificationChannel;
export type PushMutable = notifications.PushMutable;
export type NotificationKind = notifications.NotificationKind;
export type ReminderKind = notifications.ReminderKind;
export type NotificationTopic = notifications.NotificationTopic;

/** Filter chips of the centre (Notifications.dc.html). */
export const NOTIFICATION_CATEGORIES = ['coach', 'friends', 'reminders'] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export function categoryOf(kind: NotificationKind): NotificationCategory {
  const topic = topicOf(kind);
  if (topic === 'friends') return 'friends';
  if (topic === 'meal' || topic === 'water' || topic === 'weigh' || topic === 'workout' || topic === 'notes') return 'reminders';
  return 'coach';
}

type IconTone = 'mint' | 'blue' | 'teal' | 'indigo' | 'pink' | 'orange' | 'green';

export const KIND_ICON: Record<NotificationKind, { symbol: SFSymbol; tone: IconTone }> = {
  meal_reminder: { symbol: 'fork.knife', tone: 'orange' },
  intake_check: { symbol: 'fork.knife', tone: 'orange' },
  water_reminder: { symbol: 'drop.fill', tone: 'blue' },
  weigh_reminder: { symbol: 'scalemass.fill', tone: 'teal' },
  workout_reminder: { symbol: 'dumbbell.fill', tone: 'green' },
  note_reminder: { symbol: 'note.text', tone: 'blue' },
  streak_milestone: { symbol: 'flame.fill', tone: 'orange' },
  streak_protected: { symbol: 'shield.fill', tone: 'indigo' },
  level_up: { symbol: 'star.fill', tone: 'mint' },
  badge_earned: { symbol: 'rosette', tone: 'mint' },
  aura_tier_up: { symbol: 'sparkles', tone: 'indigo' },
  perfect_week: { symbol: 'party.popper.fill', tone: 'pink' },
  boss_spawned: { symbol: 'target', tone: 'pink' },
  boss_defeated: { symbol: 'trophy.fill', tone: 'green' },
  target_adjusted: { symbol: 'chart.line.uptrend.xyaxis', tone: 'teal' },
  tdee_proposed: { symbol: 'chart.line.uptrend.xyaxis', tone: 'teal' },
  weekly_meeting: { symbol: 'clock.arrow.circlepath', tone: 'indigo' },
  friend_request: { symbol: 'person.2.fill', tone: 'indigo' },
  friend_accepted: { symbol: 'person.2.fill', tone: 'green' },
};

/** In-app routes a notification may open (the stored `link` must be one of these). */
const SAFE_LINKS = new Set([
  '/me',
  '/coach/quests',
  '/plan',
  '/plan/meeting',
  '/friends',
  '/food/add',
  '/today',
  '/progress/weight',
  '/train',
  '/notes',
  '/calendar',
]);

export function safeLink(link: string | null | undefined): string | null {
  // The holiday reminder opens its first session's day (WRK-48).
  return link && (SAFE_LINKS.has(link) || /^\/train\?date=\d{4}-\d{2}-\d{2}$/.test(link)) ? link : null;
}
