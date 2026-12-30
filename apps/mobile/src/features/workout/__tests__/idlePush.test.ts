/** WRK-46: when the "still running" push is asked for, moved and taken back. */
import type { TrainingRules } from '@/features/appConfig/training';

import '../idlePush';
import type { DraftSet } from '../sessionLogic';
import { useWorkoutStore, type ActiveSession } from '../store';

const mockSchedule = jest.fn();
const mockCancel = jest.fn();
let mockRules: TrainingRules;
jest.mock('@/features/notifications/timerPush', () => ({
  scheduleTimerPush: (...args: unknown[]) => mockSchedule(...args),
  cancelTimerPush: (...args: unknown[]) => mockCancel(...args),
}));
jest.mock('@/features/appConfig/api', () => ({ currentTrainingRules: () => mockRules }));

const at = (min: number) => new Date(Date.parse('2026-12-29T11:00:00Z') + min * 60_000).toISOString();
const set = (min: number | null): DraftSet => ({
  loadKg: 60,
  reps: 8,
  rir: 2,
  done: min !== null,
  completedAt: min === null ? null : at(min),
  logId: null,
  addedLoadKg: null,
  side: 'both',
  bands: null,
});
const session = (sets: DraftSet[], patch: Partial<ActiveSession> = {}): ActiveSession => ({
  id: 's1',
  local: false,
  title: 'Pull',
  startedAt: at(0),
  programId: 'p1',
  plannedSessionId: 'plan-a',
  rotationIndex: 0,
  rotationCount: 2,
  profileKind: 'gym',
  inventory: undefined,
  exercises: [{ key: 'k', slug: 'lat_pulldown', mainSlug: 'lat_pulldown', sets, repMin: 8, repMax: 10, targetRir: 2, restSec: 120, backupSlug: null, note: null }],
  currentIndex: 0,
  ...patch,
});
const run = (active: ActiveSession | null) => useWorkoutStore.setState({ active });

beforeEach(() => {
  mockRules = { remind: true, remindAfterMin: 45, autoEndHours: 3 };
  run(null);
  jest.clearAllMocks();
});

it('counts from the last ticked set and opens the review', () => {
  run(session([set(5), set(9), set(null)]));
  expect(mockSchedule).toHaveBeenCalledTimes(1);
  expect(mockSchedule).toHaveBeenCalledWith('workout_idle', Date.parse(at(54)), { link: '/workout/summary/s1', params: { minutes: 45, title: 'Pull' } });
});

it('moves with every set and stays put for anything else', () => {
  run(session([set(5), set(null)]));
  run(session([set(5), set(null)], { currentIndex: 0, note: 'x' }));
  expect(mockSchedule).toHaveBeenCalledTimes(1);
  run(session([set(5), set(20)]));
  expect(mockSchedule).toHaveBeenLastCalledWith('workout_idle', Date.parse(at(65)), expect.anything());
  run(session([set(5), set(null)]));
  expect(mockSchedule).toHaveBeenLastCalledWith('workout_idle', Date.parse(at(50)), expect.anything());
});

it('is taken back when the session leaves the device or has no set left', () => {
  run(session([set(5)]));
  run(session([set(null)]));
  expect(mockCancel).toHaveBeenCalledTimes(1);
  run(session([set(8)]));
  run(null);
  expect(mockCancel).toHaveBeenCalledTimes(2);
  expect(mockCancel).toHaveBeenLastCalledWith('workout_idle');
});

it('sends no name for a quick session, and nothing for preview mode or a rule that is off', () => {
  run(session([set(5)], { plannedSessionId: null, title: 'Buổi tập nhanh' }));
  expect(mockSchedule).toHaveBeenCalledWith('workout_idle', expect.any(Number), { link: '/workout/summary/s1', params: { minutes: 45 } });
  run(null);
  mockSchedule.mockClear();
  run(session([set(5)], { id: 'local-1', local: true }));
  mockRules.remind = false;
  run(session([set(5)]));
  expect(mockSchedule).not.toHaveBeenCalled();
});
