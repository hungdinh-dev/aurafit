/**
 * Plays the short sound effects – native (iOS / Android). The web version is soundOutput.web.ts.
 *
 * The audio mode lets them mix with the user's own music and follow the iPhone silent switch.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import type { SoundOutput } from './soundOutput.types';

const players = new Map<number, AudioPlayer>();
let modeSet = false;

function player(source: number): AudioPlayer | null {
  const existing = players.get(source);
  if (existing) return existing;
  try {
    if (!modeSet) {
      modeSet = true;
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(
        () => {},
      );
    }
    const p = createAudioPlayer(source);
    players.set(source, p);
    return p;
  } catch {
    return null;
  }
}

export const soundOutput: SoundOutput = {
  play(source, volume) {
    const p = player(source);
    if (!p) return;
    try {
      p.volume = volume;
      void p
        .seekTo(0)
        .then(() => p.play())
        .catch(() => {});
    } catch {
      // ignore – feedback is best-effort
    }
  },
  preload(source) {
    player(source);
  },
  start() {
    // Nothing to unlock on native.
  },
};
