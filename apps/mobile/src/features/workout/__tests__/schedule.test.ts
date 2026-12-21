import { workout } from '@aurafit/core';

import en from '@/i18n/en/workout.json';
import vi from '@/i18n/vi/workout.json';

import type { ActiveProgram, PlanSession } from '../api';
import { EXERCISE_NAMES_EN } from '../exerciseNamesEn';
import { LIBRARY_EQUIPMENT, countBy, exercisesInGroup, filterExercises } from '../library';
import {
  moveItem,
  movedCount,
  newPlannedExercise,
  previousIndexes,
  programWeekdays,
  restoreOrder,
  rowKeys,
  scheduleSlots,
  scopeCounts,
  scopeTargets,
  sessionDate,
  slotOfSession,
  slotTargets,
  suggestionState,
  timeTargets,
  useScheduleDraft,
} from '../schedule';
import { displaySessionName, splitTag } from '../split';

const ex = (slug: string): workout.PlannedExercise => newPlannedExercise(slug, 1);

const session = (
  id: string,
  weekNo: number,
  dayOfWeek: number | null,
  rotationIndex: number,
  opts: Partial<PlanSession> = {}
): PlanSession => ({
  id,
  weekNo,
  dayOfWeek,
  name: `S${rotationIndex}`,
  isDeload: false,
  rotationIndex,
  exercises: [ex('barbell_bench_press')],
  startTime: null,
  remindBeforeMin: null,
  ...opts,
});

const weekday: ActiveProgram = {
  id: 'p',
  split: 'upper_lower',
  daysPerWeek: 2,
  totalWeeks: 4,
  startedOn: '2026-11-09', // Monday
  scheduleMode: 'weekday',
  nextRotationIndex: 0,
  sessions: [
    session('w1-mon', 1, 1, 0),
    session('w1-thu', 1, 4, 1),
    session('w2-mon', 2, 1, 0),
    session('w2-thu', 2, 4, 1),
    session('w3-mon', 3, 1, 0, { isDeload: true }),
    session('w3-thu', 3, 4, 1, { isDeload: true }),
  ],
};

describe('scheduleSlots', () => {
  it('lists the 7 weekdays with this week’s sessions and rest days', () => {
    const slots = scheduleSlots(weekday, '2026-11-17'); // week 2
    expect(slots.map((s) => s.key)).toEqual(['dow:1', 'dow:2', 'dow:3', 'dow:4', 'dow:5', 'dow:6', 'dow:7']);
    expect(slots[0]?.session?.id).toBe('w2-mon');
    expect(slots[1]?.session).toBeNull();
    expect(slots[3]?.session?.id).toBe('w2-thu');
  });

  it('skips a deload week for the shown session', () => {
    expect(scheduleSlots(weekday, '2026-11-24')[0]?.session?.id).toBe('w2-mon'); // week 3 is deload
  });

  it('lists rotation sessions in order', () => {
    const rotation: ActiveProgram = {
      ...weekday,
      scheduleMode: 'rotation',
      sessions: [session('b', 1, null, 1), session('a', 1, null, 0)],
    };
    expect(scheduleSlots(rotation, '2026-11-10').map((s) => [s.key, s.session?.id])).toEqual([
      ['rot:0', 'a'],
      ['rot:1', 'b'],
    ]);
  });
});

describe('slotTargets', () => {
  it('changes the same weekday from the current week on, deload weeks included', () => {
    const slot = slotOfSession(weekday, 'w1-mon', '2026-11-17');
    expect(slot?.key).toBe('dow:1');
    expect(slotTargets(weekday, slot!, '2026-11-17').map((s) => s.id)).toEqual(['w2-mon', 'w3-mon']);
  });
});

describe('editor helpers', () => {
  it('adds a library exercise with its defaults and no load', () => {
    const e = newPlannedExercise('dumbbell_fly', 4);
    expect(e).toMatchObject({ exerciseSlug: 'dumbbell_fly', sortOrder: 4, sets: 3, repMin: 10, repMax: 20, targetLoadKg: null });
  });

  it('moves items within bounds', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('keeps one draft for the library picker', () => {
    const d = useScheduleDraft.getState();
    d.start('dow:1', [ex('barbell_bench_press')]);
    useScheduleDraft.getState().add('dumbbell_fly');
    expect(useScheduleDraft.getState().exercises.map((e) => e.exerciseSlug)).toEqual(['barbell_bench_press', 'dumbbell_fly']);
    expect(useScheduleDraft.getState().dirty).toBe(true);
    d.clear();
  });
});

describe('split names', () => {
  it('shows old Vietnamese session names in English', () => {
    expect(displaySessionName('Thân trên A')).toBe('Upper A');
    expect(displaySessionName('Đẩy')).toBe('Push');
    expect(displaySessionName('Buổi A')).toBe('Buổi A');
  });

  it('tags sessions by name, else by muscles', () => {
    const s = (name: string, slugs: string[]) => ({ name, exercises: slugs.map(ex) });
    expect(splitTag(s('Kéo', []), 'ppl')).toBe('pull');
    expect(splitTag(s('Upper B', []), 'upper_lower')).toBe('upper');
    expect(splitTag(s('Buổi A', ['barbell_back_squat', 'romanian_deadlift']), 'ppl')).toBe('legs');
    expect(splitTag(s('Buổi A', ['barbell_bench_press', 'overhead_press']), 'ppl')).toBe('push');
    expect(splitTag(s('Buổi A', ['barbell_bench_press', 'overhead_press']), 'upper_lower')).toBe('upper');
  });
});

describe('English exercise names', () => {
  it('match the English catalog', () => {
    expect(EXERCISE_NAMES_EN).toEqual(en.catalog.exercise);
  });
});

describe('exercise library (WRK-32)', () => {
  it('names every exercise in both languages', () => {
    expect(workout.EXERCISES.length).toBeGreaterThanOrEqual(800);
    for (const e of workout.EXERCISES) {
      expect(vi.catalog.exercise[e.slug as keyof typeof vi.catalog.exercise]).toBeTruthy();
      expect(EXERCISE_NAMES_EN[e.slug]).toBeTruthy();
    }
  });

  it('keeps stretches out of the muscle groups and in their own tile', () => {
    const legs = exercisesInGroup('legs', []);
    const stretch = exercisesInGroup('stretch', []);
    expect(legs.every((e) => e.category === 'strength')).toBe(true);
    expect(stretch.length).toBe(123);
    expect(stretch.every((e) => e.category === 'mobility')).toBe(true);
    expect(countBy('group').stretch).toBe(123);
  });

  it('searches the whole library by English or Vietnamese name, without accents', () => {
    const nameOf = (slug: string) => `${EXERCISE_NAMES_EN[slug]} ${vi.catalog.exercise[slug as keyof typeof vi.catalog.exercise]}`;
    const hits = filterExercises({ group: 'chest', equipment: 'all', query: 'atlas stone', favorites: [] }, nameOf);
    expect(hits.map((e) => e.slug)).toContain('atlas_stones');
    expect(filterExercises({ group: 'all', equipment: 'all', query: 'gian dui sau', favorites: [] }, nameOf).length).toBeGreaterThan(5);
  });

  it('has a chip for every equipment the library uses', () => {
    expect(Object.keys(countBy('equipment')).every((k) => (LIBRARY_EQUIPMENT as readonly string[]).includes(k))).toBe(true);
  });
});

describe('suggested week vs program (WRK-33)', () => {
  it('reads the program weekdays and compares them with the suggestion', () => {
    expect(programWeekdays(weekday, '2026-11-17')).toEqual([1, 4]);
    expect(suggestionState(null, { weekdays: [1, 4] }, '2026-11-17')).toBe('new');
    expect(suggestionState(weekday, { weekdays: [4, 1] }, '2026-11-17')).toBe('same');
    expect(suggestionState(weekday, { weekdays: [1, 2, 3, 5, 6] }, '2026-11-17')).toBe('differs');
    expect(suggestionState({ ...weekday, scheduleMode: 'rotation' }, { weekdays: [1] }, '2026-11-17')).toBe('rotation');
    expect(programWeekdays({ ...weekday, scheduleMode: 'rotation' }, '2026-11-17')).toEqual([]);
  });
});

describe('start time and save scope (WRK-34 L1f2 / L2c)', () => {
  const today = '2026-11-17'; // Tuesday, program week 2
  const monday = scheduleSlots(weekday, today)[0]!;
  const ids = (list: readonly PlanSession[]) => list.map((s) => s.id);

  it('dates a weekday session inside its program week', () => {
    expect(sessionDate(weekday, { weekNo: 2, dayOfWeek: 1 })).toBe('2026-11-16');
    expect(sessionDate(weekday, { weekNo: 1, dayOfWeek: 4 })).toBe('2026-11-12');
    // A program that starts on a Wednesday: week 1 runs Wed–Tue, so its Monday is the 16th.
    expect(sessionDate({ startedOn: '2026-11-11', scheduleMode: 'weekday' }, { weekNo: 1, dayOfWeek: 1 })).toBe('2026-11-16');
    expect(sessionDate({ startedOn: '2026-11-11', scheduleMode: 'rotation' }, { weekNo: 1, dayOfWeek: null })).toBeNull();
  });

  it('sets the time for every session of the slot or only the tapped one', () => {
    expect(timeTargets(weekday, 'w2-thu', today, 'once')).toEqual(['w2-thu']);
    expect(timeTargets(weekday, 'w2-thu', today, 'all')).toEqual(['w2-thu', 'w3-thu']);
    // A session of an earlier week is kept in "all" too.
    expect(timeTargets(weekday, 'w1-thu', today, 'all')).toEqual(['w1-thu', 'w2-thu', 'w3-thu']);
    expect(timeTargets(weekday, 'missing', today, 'all')).toEqual([]);
  });

  it('splits the save into all / from next week / only this one', () => {
    expect(ids(scopeTargets(weekday, monday, today, 'all'))).toEqual(['w2-mon', 'w3-mon']);
    expect(ids(scopeTargets(weekday, monday, today, 'next'))).toEqual(['w3-mon']);
    expect(ids(scopeTargets(weekday, monday, today, 'once'))).toEqual(['w2-mon']);
    expect(ids(scopeTargets(weekday, monday, today, 'once', 'w3-mon'))).toEqual(['w3-mon']);
    // The opened session lies in a past week: "only this one" falls back to this week's.
    expect(ids(scopeTargets(weekday, monday, today, 'once', 'w1-mon'))).toEqual(['w2-mon']);
    expect(scopeCounts(weekday, monday, today)).toEqual({ all: 2, next: 1, once: 1 });
  });

  it('has nothing left in the last week for "from next week"', () => {
    expect(scopeCounts(weekday, monday, '2026-11-24')).toEqual({ all: 1, next: 0, once: 1 });
  });
});

describe('order changes (WRK-34 L2b)', () => {
  it('finds where each row stood before, repeated keys in order', () => {
    expect(previousIndexes(['a', 'b', 'c'], ['a', 'c', 'b'])).toEqual([0, 2, 1]);
    expect(previousIndexes(['a', 'b'], ['b', 'd', 'a'])).toEqual([1, null, 0]);
    expect(previousIndexes(['a', 'a', 'b'], ['b', 'a', 'a'])).toEqual([2, 0, 1]);
  });

  it('counts the moved rows (new rows not counted)', () => {
    expect(movedCount(['a', 'b', 'c', 'd'], ['a', 'c', 'b', 'd'])).toBe(2);
    expect(movedCount(['a', 'b'], ['a', 'b', 'c'])).toBe(0);
  });

  it('keys repeated slugs apart', () => {
    expect(rowKeys(['a', 'b', 'a', 'a'])).toEqual(['a', 'b', 'a#2', 'a#3']);
  });

  it('undoes the order but keeps each row’s edits, new rows last', () => {
    const list = [
      { slug: 'c', sets: 5 },
      { slug: 'd', sets: 3 },
      { slug: 'a', sets: 3 },
      { slug: 'b', sets: 4 },
    ];
    expect(restoreOrder(['a', 'b', 'c'], list, (x) => x.slug)).toEqual([
      { slug: 'a', sets: 3 },
      { slug: 'b', sets: 4 },
      { slug: 'c', sets: 5 },
      { slug: 'd', sets: 3 },
    ]);
  });
});
