import { health, time } from '@aurafit/core';
import { useEffect, useMemo, useRef } from 'react';

import { useCoachSettings } from '@/features/coach/api';
import { localNowMin, localToday, timeToMin } from '@/features/coach/lib/clock';
import { useWaterToday, useWeighIns } from '@/features/health/api';
import { useMealsForDay } from '@/features/nutrition/api';
import { useActiveRest, useHideNumbers } from '@/features/rest/api';
import { useHolidayAhead } from '@/features/workout/calendar/useHolidayAhead';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { displaySessionName } from '@/features/workout/split';
import { useAuth } from '@/lib/auth';

import { useInsertReminders, useNotificationPrefs, useNotifications, useUnreadNotificationCount } from './api';
import { REMINDER_KINDS } from './kinds';
import { dueReminders } from './reminders';

const REMINDER_SET = new Set<string>(REMINDER_KINDS);

/**
 * NTF-04 (light): while the app is open, adds today's due reminders (lunch, water, weigh-in,
 * WRK-35 workout start, WRK-48 a holiday tomorrow) to the in-app inbox. Mount it once on a screen that is open often (the Today bell). When the app is closed the
 * server writes the same reminders (send-reminders, same `dueReminders` rules, same dedupe keys)
 * and pushes them to devices with push on.
 */
export function useReminderSync(): void {
  const { user } = useAuth();
  const today = localToday();
  const list = useNotifications();
  const prefs = useNotificationPrefs();
  const settings = useCoachSettings();
  const rest = useActiveRest();
  const { hideNumbers } = useHideNumbers();
  const meals = useMealsForDay(today);
  const water = useWaterToday(today);
  const weighIns = useWeighIns(30);
  // WRK-35: today's session after the user's day changes (WRK-24 / WRK-36), as on the Train tab.
  const calendar = useTrainingCalendar(today, today, today);
  const holiday = useHolidayAhead(today);
  const insert = useInsertReminders();
  const sent = useRef(new Set<string>());

  const ready =
    !!user && list.isSuccess && prefs.isSuccess && settings.isSuccess && !rest.isLoading && meals.isSuccess && water.isSuccess && weighIns.isSuccess;

  const due = useMemo(() => {
    if (!ready) return [];
    const todays = (list.data ?? []).filter((n) => REMINDER_SET.has(n.kind) && n.dedupe_key?.endsWith(today));
    const existing = new Set(todays.map((n) => n.dedupe_key));
    const last = weighIns.data?.at(-1);
    const weightKg = last?.weightKg;
    // Unchanged days: the calendar's session is the plan's own (same weekday / rotation rules as
    // the Train tab's pick). A day already trained needs no reminder.
    const session = calendar.todayDay?.status === 'done' ? null : calendar.todaySession;
    const startMin = session?.startTime ? timeToMin(session.startTime, -1) : -1;
    const workout =
      session && startMin >= 0 && session.remindBeforeMin
        ? { startMin, remindBeforeMin: session.remindBeforeMin, name: displaySessionName(session.name) }
        : null;
    return dueReminders({
      today,
      nowMin: localNowMin(),
      quietStartMin: timeToMin(settings.data?.quiet_start, 22 * 60 + 30),
      quietEndMin: timeToMin(settings.data?.quiet_end, 6 * 60 + 30),
      mutedTopics: prefs.data?.mutedTopics ?? [],
      maxPerDay: prefs.data?.maxRemindersPerDay ?? 3,
      remindersToday: todays.length,
      resting: rest.period !== null,
      hideNumbers,
      lunchLogged: (meals.data ?? []).some((m) => m.meal_slot === 'lunch' && m.meal_items.length > 0),
      waterMl: water.data ?? 0,
      // Same target as the settings water reminders (HLT-01: ≈ 35 ml/kg).
      waterTargetMl: weightKg ? health.waterTargetMl({ weightKg }) : null,
      daysSinceWeighIn: last ? time.diffDays(last.date, today) : null,
      workout,
      holiday,
    }).filter((r) => !existing.has(r.dedupeKey));
  }, [
    ready,
    list.data,
    prefs.data,
    settings.data,
    rest.period,
    hideNumbers,
    meals.data,
    water.data,
    weighIns.data,
    calendar.todayDay,
    calendar.todaySession,
    holiday,
    today,
  ]);

  const { mutate } = insert;
  useEffect(() => {
    // Once per key per app session: the refetch after the insert brings the rows in `existing`.
    const fresh = due.filter((r) => !sent.current.has(r.dedupeKey));
    if (fresh.length === 0) return;
    for (const r of fresh) sent.current.add(r.dedupeKey);
    mutate(fresh);
  }, [due, mutate]);
}

/** Bell badge for the Today header: keeps reminders in sync and returns the unread count. */
export function useNotificationBell(): number {
  useReminderSync();
  return useUnreadNotificationCount();
}
