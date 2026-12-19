/**
 * NTF-04 reminder rules. They live in `@aurafit/core` (packages/core/src/notifications/reminders.ts,
 * tests there) because the `send-reminders` Edge Function applies the same rules while the app is
 * closed. This file keeps the feature's import paths.
 */
import { notifications } from '@aurafit/core';

export type ReminderFacts = notifications.ReminderFacts;
export type DueReminder = notifications.DueReminder;

export const { dueReminders, inQuietHours, wakingDayShare } = notifications;
