/**
 * WRK-40 – which exercises a session still needs. Each session type has muscle slots (Push: chest,
 * shoulders, triceps) with a number of exercises; a slot below its number is a gap. Suggestions fill
 * the gaps first, then offer one more per slot.
 *
 * Our own rules (not from a source): the slots per session type (`SESSION_SLOTS`) and the order in
 * which exercises are offered (`PICKS`). Exercises the user already trains come before the list.
 */
import { EXERCISES, getExercise } from './catalog/exercises';
import type { PersonalSplit } from './personal';
import type { EquipmentCode, Exercise, MuscleCode } from './types';

export interface SessionSlot {
  muscles: readonly MuscleCode[];
  /** Exercises whose main muscle is one of `muscles`. */
  count: number;
}

const slot = (count: number, ...muscles: MuscleCode[]): SessionSlot => ({ muscles, count });

export const SESSION_SLOTS: Readonly<Record<PersonalSplit, readonly SessionSlot[]>> = {
  push: [slot(2, 'chest'), slot(2, 'front_delts', 'side_delts'), slot(1, 'triceps')],
  pull: [slot(1, 'lats'), slot(1, 'upper_back'), slot(1, 'rear_delts'), slot(1, 'biceps')],
  legs: [slot(2, 'quads'), slot(2, 'hamstrings', 'glutes'), slot(1, 'calves')],
  upper: [slot(1, 'chest'), slot(2, 'lats', 'upper_back'), slot(1, 'side_delts', 'front_delts'), slot(1, 'biceps'), slot(1, 'triceps')],
  lower: [slot(2, 'quads'), slot(2, 'hamstrings', 'glutes'), slot(1, 'calves')],
  full: [slot(1, 'quads'), slot(1, 'chest'), slot(1, 'lats', 'upper_back'), slot(1, 'hamstrings', 'glutes'), slot(1, 'front_delts', 'side_delts'), slot(1, 'abs')],
  chest: [slot(4, 'chest'), slot(1, 'triceps')],
  back: [slot(2, 'lats'), slot(2, 'upper_back'), slot(1, 'rear_delts')],
  shoulders: [slot(1, 'front_delts'), slot(2, 'side_delts'), slot(1, 'rear_delts'), slot(1, 'traps')],
  arms: [slot(2, 'biceps'), slot(2, 'triceps'), slot(1, 'forearms')],
  glutes: [slot(3, 'glutes'), slot(1, 'hamstrings'), slot(1, 'quads')],
  core: [slot(2, 'abs'), slot(1, 'obliques'), slot(1, 'lower_back')],
};

/** Offered in this order when the equipment is there: gym first, then dumbbells, bands, bodyweight. */
export const PICKS: Readonly<Partial<Record<MuscleCode, readonly string[]>>> = {
  chest: ['barbell_bench_press', 'incline_dumbbell_press', 'pec_deck_fly', 'cable_crossover', 'machine_chest_press', 'incline_barbell_bench_press', 'dumbbell_bench_press', 'dumbbell_fly', 'band_chest_press', 'push_up', 'decline_push_up', 'incline_push_up'],
  front_delts: ['dumbbell_shoulder_press', 'machine_shoulder_press', 'overhead_press', 'smith_machine_shoulder_press', 'arnold_press', 'kettlebell_overhead_press', 'pike_push_up'],
  side_delts: ['dumbbell_lateral_raise', 'cable_lateral_raise', 'machine_lateral_raise', 'band_lateral_raise', 'upright_row'],
  rear_delts: ['face_pull', 'reverse_pec_deck', 'dumbbell_rear_delt_fly'],
  triceps: ['rope_pushdown', 'overhead_cable_extension', 'skull_crusher', 'cable_pushdown', 'overhead_dumbbell_extension', 'dumbbell_kickback', 'band_pushdown', 'bench_dip', 'diamond_push_up'],
  biceps: ['dumbbell_curl', 'hammer_curl', 'barbell_curl', 'cable_curl', 'machine_preacher_curl', 'incline_dumbbell_curl', 'band_curl'],
  forearms: ['dumbbell_wrist_curl', 'farmers_walk', 'barbell_wrist_curl', 'dead_hang'],
  traps: ['dumbbell_shrug', 'barbell_shrug'],
  lats: ['lat_pulldown', 'one_arm_dumbbell_row', 'close_grip_lat_pulldown', 'pull_up', 'straight_arm_pulldown', 'chin_up', 'band_lat_pulldown'],
  upper_back: ['seated_cable_row', 'machine_row', 'barbell_row', 'chest_supported_dumbbell_row', 't_bar_row', 'inverted_row', 'band_pull_apart'],
  lower_back: ['back_extension', 'good_morning', 'deadlift'],
  quads: ['barbell_back_squat', 'leg_press', 'leg_extension', 'hack_squat', 'smith_machine_squat', 'walking_lunge', 'dumbbell_reverse_lunge', 'goblet_squat', 'bodyweight_squat', 'wall_sit'],
  hamstrings: ['romanian_deadlift', 'seated_leg_curl', 'lying_leg_curl', 'dumbbell_romanian_deadlift', 'nordic_curl'],
  glutes: ['barbell_hip_thrust', 'bulgarian_split_squat', 'hip_abduction_machine', 'smith_machine_hip_thrust', 'cable_glute_kickback', 'dumbbell_step_up', 'banded_glute_bridge', 'glute_bridge', 'single_leg_glute_bridge'],
  calves: ['seated_calf_raise', 'calf_raise'],
  abs: ['cable_crunch', 'hanging_leg_raise', 'plank', 'machine_crunch', 'crunch', 'lying_leg_raise', 'dead_bug'],
  obliques: ['pallof_press', 'russian_twist', 'side_plank', 'cable_woodchop'],
};

export interface ExerciseSuggestion {
  slug: string;
  muscle: MuscleCode;
  /** Fills a gap (false = one more for a muscle that is already covered). */
  gap: boolean;
}

export interface SuggestInput {
  split: PersonalSplit;
  /** Exercises in the session now. */
  current: readonly string[];
  equipment: readonly EquipmentCode[];
  /** Exercises trained lately, offered first. */
  known?: readonly string[];
  /** Most suggestions returned (gaps are never cut). */
  limit?: number;
}

const available = (ex: Exercise, equipment: readonly EquipmentCode[]) => ex.equipment === 'bodyweight' || equipment.includes(ex.equipment);

/** Exercises to add, the gaps first. */
export function suggestExercises({ split, current, equipment, known = [], limit = 5 }: SuggestInput): ExerciseSuggestion[] {
  const used = new Set(current);
  const perMuscle = new Map<MuscleCode, number>();
  const add = (muscle: MuscleCode) => perMuscle.set(muscle, (perMuscle.get(muscle) ?? 0) + 1);
  for (const slug of current) {
    const muscle = getExercise(slug)?.primaryMuscle;
    if (muscle) add(muscle);
  }
  /** Next exercise of a slot: the muscle with the fewest exercises first. */
  const next = (s: SessionSlot): { slug: string; muscle: MuscleCode } | null => {
    const muscles = [...s.muscles].sort((a, b) => (perMuscle.get(a) ?? 0) - (perMuscle.get(b) ?? 0));
    for (const muscle of muscles) {
      const mine = known.filter((slug) => {
        const ex = getExercise(slug);
        return ex?.primaryMuscle === muscle && ex.category === 'strength';
      });
      const slug = [...mine, ...(PICKS[muscle] ?? [])].find((x) => {
        const ex = getExercise(x);
        return !!ex && !used.has(x) && available(ex, equipment);
      });
      if (slug) return { slug, muscle };
    }
    return null;
  };
  const out: ExerciseSuggestion[] = [];
  const take = (s: SessionSlot, gap: boolean): boolean => {
    const pick = next(s);
    if (!pick) return false;
    used.add(pick.slug);
    add(pick.muscle);
    out.push({ ...pick, gap });
    return true;
  };
  const slots = SESSION_SLOTS[split];
  for (const s of slots) {
    let have = s.muscles.reduce((n, m) => n + (perMuscle.get(m) ?? 0), 0);
    while (have < s.count && take(s, true)) have++;
  }
  for (const s of slots) if (out.length < limit) take(s, false);
  return out;
}

/** A complete session from nothing: every slot filled with what the equipment allows. */
export function composeSession(split: PersonalSplit, equipment: readonly EquipmentCode[]): string[] {
  return suggestExercises({ split, current: [], equipment, limit: 0 }).map((s) => s.slug);
}

/** Every slug in `PICKS` that the catalogue does not have (checked by the tests). */
export function unknownPicks(): string[] {
  const all = new Set(EXERCISES.map((e) => e.slug));
  return Object.values(PICKS).flatMap((list) => (list ?? []).filter((slug) => !all.has(slug)));
}
