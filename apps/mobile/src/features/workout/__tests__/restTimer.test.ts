import * as Notifications from 'expo-notifications';

import { REST_MAX_SEC, adjustRest, restRemainingSec, skipRest, startRest } from '../restTimer';
import { useWorkoutStore } from '../store';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  scheduleNotificationAsync: jest.fn(async () => 'notif-1'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
}));
jest.mock('@/ui', () => ({ haptics: { success: jest.fn() } }));
jest.mock('@/lib/sfx', () => ({ sfx: { play: jest.fn(), preload: jest.fn() } }));
jest.mock('@/i18n', () => ({ __esModule: true, default: { t: (key: string) => key } }));

const notifications = jest.mocked(Notifications);

describe('rest timer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useWorkoutStore.setState({ rest: null });
  });

  it('derives the seconds left from the end timestamp', () => {
    expect(restRemainingSec({ endsAt: 10_000 }, 0)).toBe(10);
    expect(restRemainingSec({ endsAt: 10_000 }, 8_600)).toBe(2);
    expect(restRemainingSec({ endsAt: 10_000 }, 60_000)).toBe(0);
  });

  it('stores an end timestamp and schedules the native notification', async () => {
    const before = Date.now();
    await startRest(REST_MAX_SEC + 100, { exerciseIndex: 1, setIndex: 0 });
    const rest = useWorkoutStore.getState().rest!;
    expect(rest.durationSec).toBe(REST_MAX_SEC);
    expect(rest.endsAt).toBeGreaterThanOrEqual(before + REST_MAX_SEC * 1000);
    expect(rest.endsAt).toBeLessThanOrEqual(Date.now() + REST_MAX_SEC * 1000);
    expect(rest.notificationId).toBe('notif-1');
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });

  it('moves the end time on ±15 s and cancels on skip', async () => {
    await startRest(60, { exerciseIndex: 0, setIndex: 1 });
    const first = useWorkoutStore.getState().rest!;
    await adjustRest(15);
    const adjusted = useWorkoutStore.getState().rest!;
    expect(adjusted.endsAt - first.endsAt).toBeGreaterThanOrEqual(14_000);
    expect(adjusted.durationSec).toBe(75);
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('notif-1');

    await skipRest();
    expect(useWorkoutStore.getState().rest).toBeNull();
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(2);
  });

  it('keeps counting when notifications are not allowed', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false } as never);
    await startRest(90, { exerciseIndex: 0, setIndex: 1 });
    const rest = useWorkoutStore.getState().rest!;
    expect(rest.notificationId).toBeNull();
    expect(restRemainingSec(rest, Date.now())).toBe(90);
  });
});
