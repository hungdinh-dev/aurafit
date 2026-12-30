import type { DraftExercise, DraftSet } from '../sessionLogic';
import { hasUnsentSets, lostAnswers, reconcileSession, settleEnded, unsentSets, type ServerSession } from '../sessionReconcile';

const START = '2026-12-28T11:00:00.772464+00:00';
const at = (min: number) => new Date(Date.parse('2026-12-28T11:00:00.000Z') + min * 60_000).toISOString();

const set = (min: number | null, logId: string | null = null): DraftSet => ({
  loadKg: 60,
  reps: 8,
  rir: 2,
  done: min !== null,
  completedAt: min === null ? null : at(min),
  logId,
  addedLoadKg: null,
  side: 'both',
  bands: null,
});
const exercise = (slug: string, sets: DraftSet[]): DraftExercise => ({
  key: `${slug}-k`,
  slug,
  mainSlug: slug,
  sets,
  repMin: 8,
  repMax: 10,
  targetRir: 2,
  restSec: 120,
  backupSlug: null,
  note: null,
});
const device = (...sets: DraftSet[]) => ({ exercises: [exercise('bench-press', sets)] });
const server = (status: string, endedAt: string | null, ...minutes: number[]): ServerSession => ({
  id: 's1',
  status,
  startedAt: START,
  endedAt,
  sets: minutes.map((m) => ({ completedAt: at(m) })),
});

describe('sets the server does not have', () => {
  it('finds ticked sets without a saved row, with their place in the exercise', () => {
    const d = device(set(5, 'a'), set(10), set(null));
    expect(hasUnsentSets(d)).toBe(true);
    expect(unsentSets(d, server('in_progress', null, 5))).toEqual([
      { key: 'bench-press-k', slug: 'bench-press', setNo: 2, set: d.exercises[0]!.sets[1] },
    ]);
  });

  it('knows a set whose row was saved but whose answer got lost, by its time', () => {
    const d = device(set(5), set(10));
    const saved = { sets: [{ completedAt: at(5).replace('Z', '123+00:00') }] };
    expect(unsentSets(d, saved).map((u) => u.setNo)).toEqual([2]);
  });

  it('is quiet when every ticked set has its row', () => {
    expect(hasUnsentSets(device(set(5, 'a'), set(null)))).toBe(false);
  });
});

describe('app start and focus (WRK-26)', () => {
  it('keeps a session that is still open on the server', () => {
    expect(reconcileSession(device(set(5, 'a')), server('in_progress', null, 5))).toBeNull();
  });

  it('takes over the end of a session the server completed, exactly as stored', () => {
    const endedAt = '2026-12-28T11:40:00.000000+00:00';
    expect(reconcileSession(device(set(5, 'a'), set(40, 'b')), server('completed', endedAt, 5, 40))).toEqual({
      status: 'completed',
      endedAt,
      by: 'server',
    });
  });

  it('lets go of a session the server cancelled', () => {
    expect(reconcileSession(device(set(null)), server('cancelled', START))).toMatchObject({ status: 'cancelled', by: 'server' });
  });

  it('keeps the session open while the device has sets the server never got', () => {
    expect(reconcileSession(device(set(5, 'a'), set(40)), server('completed', at(5), 5))).toBeNull();
    expect(reconcileSession(device(set(5)), server('cancelled', START))).toBeNull();
  });

  it('keeps it open when training went on after the server ended it', () => {
    expect(reconcileSession(device(set(5, 'a'), set(240, 'b')), server('completed', at(5), 5, 240))).toBeNull();
  });
});

describe('saving or cancelling a session the server has ended', () => {
  const now = at(600);

  it('leaves the result and the times of the server', () => {
    expect(settleEnded(server('completed', at(40), 5, 40), { status: 'completed', endedAt: now, sent: 0 })).toEqual({
      status: 'completed',
      endedAt: at(40),
      by: 'server',
    });
    // "Huỷ" came too late: the workout counts.
    expect(settleEnded(server('completed', at(40), 5, 40), { status: 'cancelled', endedAt: now, sent: 0 })).toMatchObject({
      status: 'completed',
      endedAt: at(40),
      by: 'server',
    });
    expect(settleEnded(server('cancelled', START), { status: 'completed', endedAt: now, sent: 0 })).toMatchObject({
      status: 'cancelled',
      by: 'server',
    });
  });

  it('does not move the end for a missing set from the middle of the session', () => {
    expect(settleEnded(server('completed', at(40), 5, 20, 40), { status: 'completed', endedAt: now, sent: 1 })).toMatchObject({
      endedAt: at(40),
      by: 'server',
    });
  });

  it('counts a save with sets that came later, ending at the last one', () => {
    expect(settleEnded(server('completed', at(40), 5, 40, 240), { status: 'completed', endedAt: now, sent: 1 })).toEqual({
      status: 'completed',
      endedAt: at(240),
      by: 'extended',
    });
    // Every set was logged offline: the server saw an empty session and cancelled it.
    expect(settleEnded(server('cancelled', START, 5, 40), { status: 'completed', endedAt: now, sent: 2 })).toEqual({
      status: 'completed',
      endedAt: at(40),
      by: 'extended',
    });
  });

  it('takes the times the user corrected in the review', () => {
    const asked = { status: 'completed', endedAt: at(45), sent: 0, corrected: true } as const;
    expect(settleEnded(server('completed', at(240), 5, 40, 240), asked)).toEqual({ status: 'completed', endedAt: at(45), by: 'extended' });
    expect(settleEnded(server('cancelled', START, 5, 40), { ...asked, sent: 2 })).toMatchObject({ endedAt: at(45), by: 'extended' });
    // Cancelled on another device: nothing new was saved here.
    expect(settleEnded(server('cancelled', at(60), 5, 40), asked)).toMatchObject({ status: 'cancelled', by: 'server' });
  });

  it('finds the row of a set whose answer got lost', () => {
    const saved = { sets: [{ id: 'row1', completedAt: at(5).replace('Z', '000+00:00') }] };
    expect(lostAnswers(device(set(5, null), set(40, null)), saved)).toEqual([{ key: expect.any(String), completedAt: at(5), logId: 'row1' }]);
    expect(lostAnswers(device(set(5, 'a')), saved)).toEqual([]);
  });

  it('recognises its own earlier try when the answer got lost', () => {
    const stored = now.replace('Z', '000+00:00');
    expect(settleEnded(server('completed', stored, 5, 40), { status: 'completed', endedAt: now, sent: 0 })).toEqual({
      status: 'completed',
      endedAt: now,
      by: 'device',
    });
  });

  it('keeps a session cancelled on another device cancelled', () => {
    expect(settleEnded(server('cancelled', at(60), 5, 40), { status: 'completed', endedAt: now, sent: 0 })).toMatchObject({
      status: 'cancelled',
      by: 'server',
    });
  });
});
