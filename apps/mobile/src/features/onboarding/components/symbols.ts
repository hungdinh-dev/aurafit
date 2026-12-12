import type { SFSymbol } from '@/ui';

/** Icons of built-in options (admin-added options have none). Names must exist in ui/symbolMap.ts for web. */
export const OPTION_SYMBOLS: Readonly<Record<string, Readonly<Record<string, SFSymbol>>>> = {
  focus: {
    nutrition: 'fork.knife',
    strength: 'dumbbell.fill',
    cardio: 'heart.fill',
    sleep: 'moon.zzz.fill',
    mind: 'face.smiling',
    habits: 'checkmark.seal.fill',
  },
  goal: {
    lose_fat: 'flame.fill',
    recomp: 'arrow.triangle.2.circlepath',
    maintain: 'scalemass.fill',
    gain_muscle: 'figure.strengthtraining.traditional',
  },
  obstacle: {
    time: 'clock.arrow.circlepath',
    motivation: 'bolt.heart.fill',
    start: 'questionmark.circle',
    emotional: 'party.popper.fill',
    schedule: 'list.bullet.rectangle',
  },
};

/** Activity bars (OnbActivity): 1 = low … 4 = high. */
export const ACTIVITY_BARS: Readonly<Record<string, number>> = { sedentary: 1, light: 2, moderate: 3, active: 4 };

export function optionSymbol(questionKey: string, optionKey: string): SFSymbol | undefined {
  return OPTION_SYMBOLS[questionKey]?.[optionKey];
}
