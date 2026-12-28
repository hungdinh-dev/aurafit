/**
 * Short sound effects (assets/sounds, synthesised by scripts/build-sounds.mjs – no third-party audio).
 *
 * - They mix with the user's own music and follow the iPhone silent switch, on native and on web
 *   (soundOutput.ts / soundOutput.web.ts – do not play sounds any other way).
 * - Settings → Appearance → "Sound effects" turns them off (`useAppearance().soundEffects`).
 * - Never throws: a sound that cannot load or play is skipped; haptics still carry the feedback.
 */
import { useAppearance } from '@/features/appearance/store';

import { soundOutput } from './soundOutput';

export type SoundName = 'tick' | 'pop' | 'undo' | 'chime' | 'fanfare' | 'error';

const SOURCES: Readonly<Record<SoundName, number>> = {
  tick: require('../../assets/sounds/tick.wav') as number,
  pop: require('../../assets/sounds/pop.wav') as number,
  undo: require('../../assets/sounds/undo.wav') as number,
  chime: require('../../assets/sounds/chime.wav') as number,
  fanfare: require('../../assets/sounds/fanfare.wav') as number,
  error: require('../../assets/sounds/error.wav') as number,
};

const VOLUME: Readonly<Record<SoundName, number>> = { tick: 0.6, pop: 0.55, undo: 0.5, chime: 0.8, fanfare: 0.8, error: 0.6 };

const isOn = () => useAppearance.getState().soundEffects;

export const sfx = {
  play(name: SoundName): void {
    if (isOn()) soundOutput.play(SOURCES[name], VOLUME[name]);
  },
  /** Load the sounds early (e.g. when a workout starts) so the first one is not late. */
  preload(...names: SoundName[]): void {
    if (!isOn()) return;
    for (const n of names) soundOutput.preload(SOURCES[n]);
  },
  /** Once at startup (app/_layout.tsx): web opens its audio on the first tap. */
  start(): void {
    soundOutput.start(isOn);
  },
};
