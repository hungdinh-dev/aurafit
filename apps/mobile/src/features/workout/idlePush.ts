/**
 * WRK-46: one push when the running workout has had no new set for a while ("Quên kết thúc buổi
 * tập"). Every ticked or unticked set moves it, and it goes when the session leaves this device. The
 * waiting time is a rule of the admin page (ADM-22). Web only: timerPush does nothing on native.
 */
import { currentTrainingRules } from '@/features/appConfig/api';
import { cancelTimerPush, scheduleTimerPush } from '@/features/notifications/timerPush';

import { useWorkoutStore, type ActiveSession } from './store';
import { tickedSetTimes } from './summary';

const TITLE_MAX = 60;

const lastSetAt = (active: ActiveSession | null) => (active && !active.local ? (tickedSetTimes(active).at(-1) ?? null) : null);

useWorkoutStore.subscribe(({ active }, previous) => {
  if (active === previous.active) return;
  const last = lastSetAt(active);
  if (last === lastSetAt(previous.active) && active?.id === previous.active?.id) return;
  const { remind, remindAfterMin } = currentTrainingRules();
  if (!active || !last || !remind) {
    cancelTimerPush('workout_idle');
    return;
  }
  scheduleTimerPush('workout_idle', Date.parse(last) + remindAfterMin * 60_000, {
    link: `/workout/summary/${active.id}`,
    // A quick session has no name of its own.
    params: { minutes: remindAfterMin, ...(active.plannedSessionId ? { title: active.title.slice(0, TITLE_MAX) } : {}) },
  });
});
