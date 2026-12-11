/**
 * Short sound effects (assets/sounds, synthesised by scripts/build-sounds.mjs – no third-party audio).
 *
 * - Native: they mix with the user's own music and follow the iPhone silent switch (audio mode below).
 * - Settings → Appearance → "Sound effects" turns them off (`useAppearance().soundEffects`).
 * - Never throws: a sound that cannot load or play is skipped; haptics still carry the feedback.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { useAppearance } from '@/features/appearance/store';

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

const players = new Map<SoundName, AudioPlayer>();
let modeSet = false;

function player(name: SoundName): AudioPlayer | null {
  const existing = players.get(name);
  if (existing) return existing;
  try {
    if (!modeSet) {
      modeSet = true;
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(
        () => {},
      );
    }
    const p = createAudioPlayer(SOURCES[name]);
    p.volume = VOLUME[name];
    players.set(name, p);
    return p;
  } catch {
    return null;
  }
}

export const sfx = {
  play(name: SoundName): void {
    if (!useAppearance.getState().soundEffects) return;
    const p = player(name);
    if (!p) return;
    try {
      void p
        .seekTo(0)
        .then(() => p.play())
        .catch(() => {});
    } catch {
      // ignore – feedback is best-effort
    }
  },
  /** Load the players early (e.g. when a workout starts) so the first sound is not late. */
  preload(...names: SoundName[]): void {
    for (const n of names) player(n);
  },
};
