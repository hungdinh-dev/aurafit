/**
 * WRK-17 – one-tap backup exercise ("machine busy") and equipment-profile substitution (WRK-02).
 * Candidates must use available equipment; ranking prefers the same primary muscle and
 * movement pattern, then the same mechanic / group / secondary muscles and a similar level.
 * Swapping keeps sets × reps and target RIR (the load is reset because the implement differs).
 */
import { chestAngle } from './chest';
import { CURATED_EXERCISES, EXERCISES, requireExercise } from './catalog/exercises';
import type { EquipmentCode, Exercise, ExperienceLevel } from './types';

export interface BackupOptions {
  /** Equipment available right now. Bodyweight is always available. */
  availableEquipment?: readonly EquipmentCode[];
  excludeSlugs?: readonly string[];
  catalog?: readonly Exercise[];
  limit?: number;
}

export interface BackupCandidate {
  slug: string;
  score: number;
}

const LEVEL_RANK: Record<ExperienceLevel, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/** Similarity score between an exercise and a candidate replacement (higher = closer). */
export function similarity(a: Exercise, b: Exercise): number {
  let score = 0;
  if (a.primaryMuscle === b.primaryMuscle) score += 4;
  if (a.movementPattern !== null && a.movementPattern === b.movementPattern) score += 3;
  if (a.mechanic === b.mechanic) score += 1.5;
  if (a.groupCode === b.groupCode) score += 1;
  if (a.measure === b.measure) score += 0.5;
  const overlap = a.secondaryMuscles.filter((m) => b.secondaryMuscles.includes(m)).length;
  score += overlap * 0.5;
  score -= Math.abs(LEVEL_RANK[a.level] - LEVEL_RANK[b.level]) * 0.5;
  // "Machine busy": a variation on the same implement is usually the same station, so prefer another one.
  if (a.equipment === b.equipment && a.equipment !== 'bodyweight') score -= 2;
  return score;
}

/** Equivalent exercise = same primary muscle, or same (non-null) movement pattern. */
export function isEquivalent(a: Exercise, b: Exercise): boolean {
  return (
    a.slug !== b.slug &&
    a.measure === b.measure &&
    (a.primaryMuscle === b.primaryMuscle || (a.movementPattern !== null && a.movementPattern === b.movementPattern))
  );
}

export function isAvailable(exercise: Exercise, available?: readonly EquipmentCode[]): boolean {
  if (!available) return true;
  return exercise.equipment === 'bodyweight' || available.includes(exercise.equipment);
}

/** Ranked backup exercises for `slug`. */
export function findBackupExercises(slug: string, opts: BackupOptions = {}): BackupCandidate[] {
  const source = requireExercise(slug);
  const exclude = new Set(opts.excludeSlugs ?? []);
  return (opts.catalog ?? CURATED_EXERCISES)
    .filter((c) => !exclude.has(c.slug) && isEquivalent(source, c) && isAvailable(c, opts.availableEquipment))
    .map((c) => ({ slug: c.slug, score: similarity(source, c) }))
    .sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug))
    .slice(0, opts.limit ?? 5);
}

/** Same bench angle: an incline press is best replaced by another incline press. Our own weights. */
const ANGLE_BONUS = 3;
/** The curated list goes before an equally close exercise of the imported library. */
const LIBRARY_PENALTY = 1;

/** Gym loads in kg; bands, balls and bodyweight are a different kind of set. */
const GYM_LOADS: ReadonlySet<EquipmentCode> = new Set(['barbell', 'dumbbell', 'cable', 'machine', 'smith_machine']);
const KIND_PENALTY = 2;
/** A Smith machine moves a bar on the same path as the barbell. */
const BAR_BONUS = 1;
const isBar = (e: Exercise): boolean => e.equipment === 'barbell' || e.equipment === 'smith_machine';

/** Chest: the angle that loads the chest (a hands-raised push-up is not an incline press). */
const angleOf = (e: Exercise): string | null => {
  if (e.primaryMuscle === 'chest') return chestAngle(e.slug);
  return /(^|_)incline(_|$)/.test(e.slug) ? 'incline' : /(^|_)decline(_|$)/.test(e.slug) ? 'decline' : null;
};

/**
 * Closest exercises of the whole library for the "swap exercise" lists (WRK-17, WRK-39), e.g. the
 * Smith machine incline press for the barbell one. `findBackupExercises` stays on the curated list:
 * programs are built from it. The best exercise of each equipment comes first, so five dumbbell
 * variations do not hide the machine that is free.
 */
export function findSimilarExercises(slug: string, opts: Omit<BackupOptions, 'catalog'> = {}): BackupCandidate[] {
  const source = requireExercise(slug);
  const angle = angleOf(source);
  const curated = new Set(CURATED_EXERCISES.map((e) => e.slug));
  const exclude = new Set(opts.excludeSlugs ?? []);
  const ranked = EXERCISES.filter(
    (c) =>
      c.category === source.category &&
      c.primaryMuscle === source.primaryMuscle &&
      !exclude.has(c.slug) &&
      isEquivalent(source, c) &&
      isAvailable(c, opts.availableEquipment),
  )
    .map((c) => {
      const other = angleOf(c);
      const byAngle = angle === other ? (angle ? ANGLE_BONUS : 0) : -ANGLE_BONUS;
      const byKind = GYM_LOADS.has(source.equipment) === GYM_LOADS.has(c.equipment) ? 0 : -KIND_PENALTY;
      const byBar = isBar(source) && isBar(c) && source.equipment !== c.equipment ? BAR_BONUS : 0;
      return { slug: c.slug, equipment: c.equipment, score: similarity(source, c) + byAngle + byKind + byBar - (curated.has(c.slug) ? 0 : LIBRARY_PENALTY) };
    })
    .sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
  const seen = new Set<EquipmentCode>();
  const first = ranked.filter((c) => !seen.has(c.equipment) && !!seen.add(c.equipment));
  // Only equipment whose best exercise is really close; the rest follows by score.
  const close = first.filter((c) => c.score >= (ranked[0]?.score ?? 0) - ANGLE_BONUS);
  return [...close, ...ranked.filter((c) => !close.includes(c))]
    .slice(0, opts.limit ?? 5)
    .map(({ slug: s, score }) => ({ slug: s, score }));
}

/** Best single backup, or `null`. */
export function pickBackup(slug: string, opts: BackupOptions = {}): string | null {
  return findBackupExercises(slug, { ...opts, limit: 1 })[0]?.slug ?? null;
}

/** Minimal planned-exercise shape used by swaps and the generator. */
export interface PlannedExercise {
  exerciseSlug: string;
  sortOrder: number;
  sets: number;
  repMin: number;
  repMax: number;
  targetRir: number | null;
  restSec: number;
  targetLoadKg: number | null;
  backupExerciseSlug: string | null;
  isExtra: boolean;
}

/** Swap a planned exercise for its backup, keeping sets / reps / RIR / rest (WRK-17). */
export function swapExercise(planned: PlannedExercise, newSlug: string): PlannedExercise {
  requireExercise(newSlug);
  return {
    ...planned,
    exerciseSlug: newSlug,
    targetLoadKg: null,
    backupExerciseSlug: planned.exerciseSlug,
  };
}

/**
 * Replace exercises that need missing equipment with the best available equivalent
 * (WRK-02: picking an equipment profile at session start). Exercises without any
 * equivalent are dropped and reported.
 */
export function adaptToEquipment(
  planned: readonly PlannedExercise[],
  availableEquipment: readonly EquipmentCode[],
): { exercises: PlannedExercise[]; replaced: { from: string; to: string }[]; dropped: string[] } {
  const replaced: { from: string; to: string }[] = [];
  const dropped: string[] = [];
  const used = new Set(planned.map((p) => p.exerciseSlug));
  const exercises: PlannedExercise[] = [];
  for (const p of planned) {
    const ex = requireExercise(p.exerciseSlug);
    if (isAvailable(ex, availableEquipment)) {
      const backupOk =
        p.backupExerciseSlug !== null && isAvailable(requireExercise(p.backupExerciseSlug), availableEquipment);
      exercises.push(
        backupOk ? p : { ...p, backupExerciseSlug: pickBackup(p.exerciseSlug, { availableEquipment, excludeSlugs: [...used] }) },
      );
      continue;
    }
    const to =
      p.backupExerciseSlug !== null &&
      !used.has(p.backupExerciseSlug) &&
      isAvailable(requireExercise(p.backupExerciseSlug), availableEquipment)
        ? p.backupExerciseSlug
        : pickBackup(p.exerciseSlug, { availableEquipment, excludeSlugs: [...used] });
    if (!to) {
      dropped.push(p.exerciseSlug);
      continue;
    }
    used.add(to);
    replaced.push({ from: p.exerciseSlug, to });
    const swapped = swapExercise(p, to);
    exercises.push({
      ...swapped,
      backupExerciseSlug: pickBackup(to, { availableEquipment, excludeSlugs: [...used] }),
    });
  }
  return { exercises: exercises.map((e, i) => ({ ...e, sortOrder: i + 1 })), replaced, dropped };
}
