import { getExercise } from './catalog/exercises';
import { generateProgram } from './generator';
import { BASE_SPLITS, PERSONAL_SPLITS } from './personal';
import { composeSession, suggestExercises, unknownPicks } from './sessionSuggest';
import type { EquipmentCode } from './types';

const GYM: EquipmentCode[] = ['barbell', 'dumbbell', 'cable', 'machine', 'smith_machine', 'pullup_bar', 'bodyweight'];

describe('sessionSuggest (WRK-40)', () => {
  it('offers only exercises of the catalogue', () => {
    expect(unknownPicks()).toEqual([]);
  });

  it('finds the missing shoulders of a chest and triceps Push day', () => {
    const current = ['incline_barbell_bench_press', 'machine_chest_press', 'pec_deck_fly', 'rope_pushdown'];
    const s = suggestExercises({ split: 'push', current, equipment: GYM });
    expect(s.filter((x) => x.gap).map((x) => x.muscle)).toEqual(['front_delts', 'side_delts']);
    expect(s).toHaveLength(5);
    expect(s.some((x) => current.includes(x.slug))).toBe(false);
    expect(new Set(s.map((x) => x.slug)).size).toBe(5);
  });

  it('offers what the user already trains first', () => {
    const s = suggestExercises({ split: 'push', current: [], equipment: GYM, known: ['machine_shoulder_press'] });
    expect(s.find((x) => x.muscle === 'front_delts')!.slug).toBe('machine_shoulder_press');
  });

  it('has no gap once every suggestion of a gap is added', () => {
    for (const split of PERSONAL_SPLITS) {
      const full = composeSession(split, GYM);
      expect(full.length).toBeGreaterThanOrEqual(4);
      expect(suggestExercises({ split, current: full, equipment: GYM }).some((x) => x.gap)).toBe(false);
    }
  });

  it('agrees with the AuraFit week: its sessions have no gap', () => {
    const week = generateProgram({ goal: 'gain_muscle', level: 'intermediate', daysPerWeek: 5, availableEquipment: GYM, templateSlug: 'ppl_upper_lower' }).weeks[0]!;
    const gaps = BASE_SPLITS.map((split) => {
      const current = week.sessions.find((s) => s.code === split)!.exercises.filter((e) => !e.isExtra).map((e) => e.exerciseSlug);
      return [split, suggestExercises({ split, current, equipment: GYM }).filter((x) => x.gap).map((x) => x.muscle)];
    });
    expect(gaps).toEqual(BASE_SPLITS.map((s) => [s, []]));
  });

  it('respects the equipment', () => {
    for (const split of PERSONAL_SPLITS) {
      for (const slug of composeSession(split, [])) expect(getExercise(slug)!.equipment).toBe('bodyweight');
    }
  });
});
