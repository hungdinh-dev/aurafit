/** WRK-46: the summary and the device's copy follow the times the user corrected. */
import type { DraftSet } from '../sessionLogic';
import type { ActiveSession } from '../store';
import { finishedFromActive, inputFromActive, moveFinished, summarizeSession, tickedSetTimes, withReviewWindow } from '../summary';

const at = (hhmm: string) => `2026-12-29T${hhmm}:00.000Z`;
const set = (hhmm: string | null): DraftSet => ({
  loadKg: 60,
  reps: 10,
  rir: 2,
  done: hhmm !== null,
  completedAt: hhmm === null ? null : at(hhmm),
  logId: null,
  addedLoadKg: null,
  side: 'both',
  bands: null,
});
const exercise = (slug: string, sets: DraftSet[]) => ({ key: slug, slug, mainSlug: slug, sets, repMin: 8, repMax: 12, targetRir: 2, restSec: 120, backupSlug: null, note: null });
const active: ActiveSession = {
  id: 'local-1',
  local: true,
  title: 'Pull',
  startedAt: at('11:40'),
  programId: null,
  plannedSessionId: null,
  rotationIndex: null,
  rotationCount: null,
  profileKind: 'gym',
  inventory: undefined,
  exercises: [exercise('lat_pulldown', [set('11:50'), set('12:54')]), exercise('dumbbell_curl', [set('15:31'), set(null)])],
  currentIndex: 0,
};
const ran = { startedAt: at('11:40'), endedAt: at('15:32') };
const kept = { startedAt: at('11:40'), endedAt: at('13:30') };

it('counts the corrected duration and keeps every set', () => {
  const before = summarizeSession(inputFromActive(active, ran.endedAt));
  const after = summarizeSession(inputFromActive(withReviewWindow(active, ran, kept), kept.endedAt));
  expect([before.durationSec, after.durationSec]).toEqual([232 * 60, 110 * 60]);
  expect(after).toMatchObject({ setsDone: 3, setsPlanned: 4, volumeKg: before.volumeKg });
});

it('moves only the late set, on the running session and on the saved copy', () => {
  const corrected = withReviewWindow(active, ran, kept);
  expect(tickedSetTimes(corrected)).toEqual([at('11:50'), at('12:54'), at('13:30')]);
  expect(corrected.exercises[1]!.sets[1]!.completedAt).toBeNull();

  const saved = moveFinished(finishedFromActive(active, ran.endedAt), ran, kept);
  expect(saved).toMatchObject(kept);
  expect(saved.exercises.map((e) => e.sets.map((s) => s.completedAt))).toEqual([[at('11:50'), at('12:54')], [at('13:30')]]);
  expect(saved.exercises.map((e) => e.plannedSets)).toEqual([2, 2]);
});
