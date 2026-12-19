import type { NotificationTopic, ReminderKind } from './kinds';

/**
 * NTF-04: the three reminders (lunch, water, weigh-in). The app creates them while it is open
 * (useReminderSync); the `send-reminders` Edge Function creates them for people with a push
 * subscription while the app is closed. Each one fires only when the thing is still not done, at
 * most once a day, never in quiet hours or rest mode (COA-09), and within the user's daily cap
 * (NTF-02, default 3). Pure: the caller passes what it knows; `null` = unknown → no reminder.
 */
export type ReminderFacts = {
  /** Local date, YYYY-MM-DD. */
  today: string;
  /** Minutes after local midnight. */
  nowMin: number;
  /** coach_settings.quiet_start / quiet_end in minutes (the night: no reminder in between). */
  quietStartMin: number;
  quietEndMin: number;
  mutedTopics: readonly NotificationTopic[];
  maxPerDay: number;
  /** Reminder notifications already created today (any of the three kinds). */
  remindersToday: number;
  resting: boolean;
  /** COA-10 hide numbers: no weigh-in nudges for someone who chose not to see their weight. */
  hideNumbers: boolean;
  /** A lunch with at least one item is logged today. */
  lunchLogged: boolean | null;
  waterMl: number | null;
  waterTargetMl: number | null;
  /** Days since the last weigh-in (0 = today); null = no weigh-in in the window or unknown. */
  daysSinceWeighIn: number | null;
  /**
   * True when nobody is looking at the app (server push). A reminder that is no longer timely is
   * dropped instead of arriving hours late: lunch after `LUNCH_PUSH_UNTIL_MIN`, water in the last
   * `WATER_PUSH_STOP_BEFORE_BED_MIN` before bedtime.
   */
  unattended?: boolean;
};

export type DueReminder = {
  kind: ReminderKind;
  params: Record<string, number | string>;
  link: string;
  dedupeKey: string;
};

/** "Đã 14:00 mà chưa thấy bữa trưa" (Notifications.dc.html). */
export const LUNCH_CHECK_MIN = 14 * 60;
/** A pushed lunch reminder after 16:00 is noise: dinner is closer than lunch. */
export const LUNCH_PUSH_UNTIL_MIN = 16 * 60;
/** Water is checked from mid-afternoon, when being behind is meaningful. */
export const WATER_CHECK_MIN = 15 * 60;
/** Behind = more than ~2 glasses under the straight-line pace from wake-up to bedtime. */
export const WATER_BEHIND_ML = 500;
/** No pushed water reminder in the last 2 hours before bedtime (sleep comes first). */
export const WATER_PUSH_STOP_BEFORE_BED_MIN = 120;
/** Weigh-in reminders only in the morning (weigh right after waking for a stable trend). */
export const WEIGH_BEFORE_MIN = 12 * 60;
/** ≥ 3 weigh-ins a week (lifestyle.md §2): remind after 3 days without one. */
export const WEIGH_GAP_DAYS = 3;

const DAY = 1440;
const mod = (n: number) => ((n % DAY) + DAY) % DAY;

/** True when `nowMin` lies in [start, end) of a window that may cross midnight. */
export function inQuietHours(nowMin: number, startMin: number, endMin: number): boolean {
  if (startMin === endMin) return false;
  return startMin < endMin ? nowMin >= startMin && nowMin < endMin : nowMin >= startMin || nowMin < endMin;
}

/** Share of the waking day (quiet end → quiet start) already gone, 0–1. */
export function wakingDayShare(nowMin: number, wakeMin: number, bedMin: number): number {
  const span = mod(bedMin - wakeMin) || DAY;
  return Math.min(1, Math.max(0, mod(nowMin - wakeMin) / span));
}

export function dueReminders(f: ReminderFacts): DueReminder[] {
  if (f.resting) return [];
  if (inQuietHours(f.nowMin, f.quietStartMin, f.quietEndMin)) return [];
  const room = f.maxPerDay - f.remindersToday;
  if (room <= 0) return [];
  const muted = new Set(f.mutedTopics);
  const out: DueReminder[] = [];

  const lunchTimely = !f.unattended || f.nowMin < LUNCH_PUSH_UNTIL_MIN;
  if (!muted.has('meal') && f.nowMin >= LUNCH_CHECK_MIN && lunchTimely && f.lunchLogged === false) {
    out.push({ kind: 'meal_reminder', params: { slot: 'lunch' }, link: '/food/add', dedupeKey: `meal_reminder:lunch:${f.today}` });
  }

  // Minutes until bedtime (quiet start), counted forward from now.
  const waterTimely = !f.unattended || mod(f.quietStartMin - f.nowMin) > WATER_PUSH_STOP_BEFORE_BED_MIN;
  if (!muted.has('water') && f.nowMin >= WATER_CHECK_MIN && waterTimely && f.waterMl !== null && f.waterTargetMl && f.waterTargetMl > 0) {
    const expected = f.waterTargetMl * wakingDayShare(f.nowMin, f.quietEndMin, f.quietStartMin);
    if (f.waterMl < f.waterTargetMl && f.waterMl < expected - WATER_BEHIND_ML) {
      out.push({
        kind: 'water_reminder',
        params: { ml: Math.round(f.waterMl), targetMl: Math.round(f.waterTargetMl) },
        link: '/today',
        dedupeKey: `water_reminder:${f.today}`,
      });
    }
  }

  if (!muted.has('weigh') && !f.hideNumbers && f.nowMin < WEIGH_BEFORE_MIN && f.daysSinceWeighIn !== null && f.daysSinceWeighIn >= WEIGH_GAP_DAYS) {
    out.push({
      kind: 'weigh_reminder',
      params: { days: f.daysSinceWeighIn },
      link: '/progress/weight',
      dedupeKey: `weigh_reminder:${f.today}`,
    });
  }

  return out.slice(0, room);
}
