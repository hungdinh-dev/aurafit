/** How a sound file reaches the speaker: soundOutput.ts (native) and soundOutput.web.ts. Never throws. */
export type SoundOutput = {
  /** `source` is a bundled asset (`require('….wav')`), `volume` 0–1. */
  play(source: number, volume: number): void;
  /** Load a file early so its first play is not late. */
  preload(source: number): void;
  /** Call once at startup. `enabled` is read on every tap: no audio is opened while it is false. */
  start(enabled: () => boolean): void;
};
