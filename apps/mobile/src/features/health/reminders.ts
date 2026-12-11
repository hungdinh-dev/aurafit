import { health, time } from '@aurafit/core';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { kv } from '@/lib/storage';

const IDS_KEY = 'aurafit.water-reminder-ids';

/**
 * Whether this build can deliver reminders. Native: local notifications. Web: not yet – browsers
 * cannot schedule local notifications, and Web Push (server-sent, iPhone only once the PWA is on
 * the Home Screen) arrives in W4. Until then the web functions below are silent no-ops (no
 * permission prompt); settings can use this flag to say reminders come later on the web.
 */
export const remindersAvailable = Platform.OS !== 'web';

/** Cancels the water reminders scheduled earlier today. */
export async function cancelWaterReminders(): Promise<void> {
  if (!remindersAvailable) return;
  const raw = kv.getString(IDS_KEY);
  kv.remove(IDS_KEY);
  if (!raw) return;
  try {
    const ids = JSON.parse(raw) as string[];
    await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
  } catch {
    // ignore corrupt value
  }
}

/** Converts plan times (minutes after the wake day's midnight, may be ≥ 1440) to dates. */
export function reminderDates(times: readonly number[], now: Date, nowMin: number): Date[] {
  return times
    .map((t) => new Date(now.getTime() + (t - nowMin) * 60_000))
    .filter((d) => d.getTime() > now.getTime() + 30_000);
}

/**
 * Re-plans today's smart water reminders (HLT-01) with `health.waterReminderSchedule`:
 * only while awake (quiet hours = night), denser when behind, none once the target is met.
 */
export async function scheduleWaterReminders(input: {
  enabled: boolean;
  nowMin: number;
  consumedMl: number;
  targetMl: number;
  strictness: health.Strictness;
  quietStartMin: number;
  quietEndMin: number;
  title: string;
  body: string;
}): Promise<number> {
  await cancelWaterReminders();
  if (!input.enabled || !remindersAvailable) return 0;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) {
    const asked = await Notifications.requestPermissionsAsync();
    if (!asked.granted) return 0;
  }
  const plan = health.waterReminderSchedule({
    nowMin: input.nowMin,
    wakeMin: input.quietEndMin,
    bedMin: input.quietStartMin,
    consumedMl: input.consumedMl,
    targetMl: input.targetMl,
    strictness: input.strictness,
  });
  const dates = reminderDates(plan.times, new Date(), input.nowMin);
  const ids = await Promise.all(
    dates.map((date) =>
      Notifications.scheduleNotificationAsync({
        content: { title: input.title, body: input.body, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
      }),
    ),
  );
  kv.setString(IDS_KEY, JSON.stringify(ids));
  return ids.length;
}

const SUPP_IDS_KEY = 'aurafit.supplement-reminder-ids';

/** expo-notifications weekday: 1 = Sunday … 7 = Saturday; ISO: 1 = Monday … 7 = Sunday. */
export const expoWeekday = (iso: number) => (iso % 7) + 1;

/** Repeating reminders for every dose of every supplement with `remind` on (native only). */
export async function scheduleSupplementReminders(
  rows: readonly {
    name: string;
    remind: boolean;
    doses: unknown;
    weekdays: number[] | null;
    dose_amount: number;
    dose_unit: string;
    archived_at: string | null;
  }[],
  text: (
    row: { name: string; dose_amount: number; dose_unit: string },
    anchor: health.DoseAnchor,
  ) => { title: string; body: string },
): Promise<number> {
  if (!remindersAvailable) return 0;
  const raw = kv.getString(SUPP_IDS_KEY);
  kv.remove(SUPP_IDS_KEY);
  if (raw) {
    try {
      const old = JSON.parse(raw) as string[];
      await Promise.all(old.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
    } catch {
      // ignore corrupt value
    }
  }
  const active = rows.filter((r) => r.remind && !r.archived_at);
  if (active.length === 0) return 0;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) {
    const asked = await Notifications.requestPermissionsAsync();
    if (!asked.granted) return 0;
  }
  const ids: string[] = [];
  for (const row of active) {
    const days = health.normalizeWeekdays(row.weekdays);
    for (const dose of health.parseDoses(row.doses)) {
      const minutes = time.parseTimeOfDay(dose.time);
      const hour = Math.floor(minutes / 60);
      const minute = minutes % 60;
      const content = { ...text(row, dose.anchor), sound: true };
      if (!days) {
        ids.push(
          await Notifications.scheduleNotificationAsync({
            content,
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
          }),
        );
      } else {
        for (const d of days) {
          ids.push(
            await Notifications.scheduleNotificationAsync({
              content,
              trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: expoWeekday(d), hour, minute },
            }),
          );
        }
      }
    }
  }
  kv.setString(SUPP_IDS_KEY, JSON.stringify(ids));
  return ids.length;
}
