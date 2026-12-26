/**
 * Session split names (WRK-29, PO 17/12): sessions are called Push / Pull / Legs, Upper / Lower and
 * Full Body in every language, so the week strip says what each day trains. Programs created
 * before this change stored Vietnamese names ("Thân trên A", "Đẩy"); they are shown in English too.
 * Sessions of one body part (Chest, Back …) come from Thiết lập lịch (WRK-40).
 */
import { workout } from '@aurafit/core';

import type { ActiveProgram } from './api';

export type SplitTag = workout.PersonalSplit;

/** Old Vietnamese template session names → English (seed `program-templates.mjs` name_en). */
const OLD_NAMES: Readonly<Record<string, string>> = {
  'Toàn thân A': 'Full Body A',
  'Toàn thân B': 'Full Body B',
  'Thân trên A': 'Upper A',
  'Thân trên B': 'Upper B',
  'Thân dưới A': 'Lower A',
  'Thân dưới B': 'Lower B',
  'Thân dưới A (mông)': 'Lower A (glutes)',
  'Thân dưới B (đùi sau)': 'Lower B (hamstrings)',
  Đẩy: 'Push',
  Kéo: 'Pull',
  Chân: 'Legs',
};

/** Session name to show ("Thân trên A" → "Upper A"); other names unchanged. */
export function displaySessionName(name: string): string {
  return OLD_NAMES[name.trim()] ?? name;
}

const PUSH_MUSCLES: ReadonlySet<workout.MuscleCode> = new Set(['chest', 'front_delts', 'side_delts', 'triceps']);
const PULL_MUSCLES: ReadonlySet<workout.MuscleCode> = new Set(['lats', 'upper_back', 'traps', 'rear_delts', 'biceps', 'forearms']);

/**
 * Split tag of a session: from its name when it is a split name ("Push", "Upper B"), otherwise
 * from its muscles – lower body → Legs / Lower, upper body → Push or Pull when one side clearly
 * leads (PPL programs), else Upper; both → Full Body.
 */
export function splitTag(
  session: { name: string; exercises: readonly workout.PlannedExercise[] },
  split: workout.ProgramSplit | null
): SplitTag {
  const name = displaySessionName(session.name).toLowerCase();
  if (name.startsWith('push')) return 'push';
  if (name.startsWith('pull')) return 'pull';
  if (name.startsWith('legs')) return 'legs';
  if (name.startsWith('upper')) return 'upper';
  if (name.startsWith('lower')) return 'lower';
  if (name.startsWith('full')) return 'full';
  const extra = workout.EXTRA_SPLITS.find((s) => name === s);
  if (extra) return extra;
  const muscles = workout.sessionMuscles(session.exercises.map((e) => e.exerciseSlug));
  const focus = workout.bodyFocus(muscles);
  if (focus === 'lower') return split === 'ppl' ? 'legs' : 'lower';
  if (focus === 'full') return 'full';
  if (split === 'ppl') {
    const push = muscles.filter((m) => PUSH_MUSCLES.has(m)).length;
    const pull = muscles.filter((m) => PULL_MUSCLES.has(m)).length;
    if (push > pull) return 'push';
    if (pull > push) return 'pull';
  }
  return 'upper';
}

/** Short pill text ("Push", "Full"). */
export const SPLIT_SHORT: Readonly<Record<SplitTag, string>> = {
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  upper: 'Upper',
  lower: 'Lower',
  full: 'Full',
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Delts',
  arms: 'Arms',
  glutes: 'Glutes',
  core: 'Core',
};

/** Full name, where there is room; also the name saved for a composed session. */
export const SPLIT_NAME: Readonly<Record<SplitTag, string>> = { ...SPLIT_SHORT, full: 'Full Body', shoulders: 'Shoulders' };

/** Split tag of a suggested day's session focus (pill / label key `calendar.tag.<tag>`). */
export function focusTag(focus: workout.SessionFocus): SplitTag {
  return focus === 'full_body' ? 'full' : focus;
}

/** i18n key of a program's name: "Giáo án của bạn" for one built in Thiết lập lịch, else its split. */
export function programNameKey(program: Pick<ActiveProgram, 'split' | 'generatorVersion'>) {
  return program.generatorVersion === workout.PERSONAL_VERSION ? ('setup.program.own' as const) : (`split.${program.split}` as const);
}
