import type { workout } from '@aurafit/core';

import { pickLift } from '../lift';

const set = (sessionId: string, exerciseSlug: string, loadKg: number, reps = 8, setNo = 1): workout.SetLog => ({
  sessionId,
  exerciseSlug,
  setNo,
  loadKg,
  reps,
  completedAt: '2026-12-29T10:00:00Z',
});

const sessions = [
  { id: 's1', date: '2026-12-08' },
  { id: 's2', date: '2026-12-22' },
  { id: 's3', date: '2026-12-29' },
];
const bench = 'leg_press';
const input = { week: '2026-12-28', planStart: '2026-12-08', sessions };

describe('pickLift', () => {
  it('shows this week next to the time before and to the first week', () => {
    const sets = [set('s1', bench, 60), set('s2', bench, 65), set('s3', bench, 67.5)];
    expect(pickLift({ ...input, sets })).toEqual({ slug: bench, metric: 'load', now: 67.5, before: 65, first: 60 });
  });

  it('starts at the first week of the plan in which the exercise was trained', () => {
    const withEarlier = { ...input, sessions: [{ id: 's0', date: '2026-12-01' }, ...sessions] };
    const sets = [set('s0', bench, 55), set('s1', bench, 60), set('s2', bench, 65), set('s3', bench, 67.5)];
    // What was lifted before the plan is not its start.
    expect(pickLift({ ...withEarlier, sets })?.first).toBe(60);
    expect(pickLift({ ...withEarlier, planStart: '2026-12-01', sets })?.first).toBe(55);
  });

  it('does not say the same thing twice: the first week can be the time before', () => {
    const sets = [set('s2', bench, 65), set('s3', bench, 67.5)];
    expect(pickLift({ ...input, sets })).toMatchObject({ before: 65, first: null });
  });

  it('is null when nothing can be compared', () => {
    expect(pickLift({ ...input, sets: [] })).toBeNull();
    expect(pickLift({ ...input, sets: [set('s3', bench, 60)] })).toBeNull();
  });

  it('has no first value when the plan began this week', () => {
    const sets = [set('s1', bench, 60), set('s3', bench, 67.5)];
    expect(pickLift({ ...input, planStart: '2026-12-28', sets })).toMatchObject({ before: 60, first: null });
  });
});
