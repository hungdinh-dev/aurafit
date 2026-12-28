/**
 * Plays the short sound effects – web and the installed web app.
 *
 * Never an `<audio>` element (which is what expo-audio uses on web, where its `mixWithOthers` mode is
 * an empty function): iPhone treats one as media playback and stops the music of other apps. Web Audio
 * is treated as "ambient" sound, which mixes with that music and follows the silent switch, like the
 * native app (WebKit bug 252746, comment by a WebKit engineer). `navigator.audioSession` (Safari 16.4+)
 * asks for the same thing explicitly, for the whole page.
 *
 * Browsers only open audio during a tap, while most sounds play later (meal saved, rest over). So the
 * first tap opens the context and it stays open; a tap also reopens it after a call or a screen lock.
 */
import { Asset } from 'expo-asset';

import type { SoundOutput } from './soundOutput.types';

/** A sound that could not start within this time is dropped: late feedback is worse than none. */
const MAX_DELAY_MS = 600;

const buffers = new Map<number, Promise<AudioBuffer>>();
let context: AudioContext | null = null;
let started = false;

function mixWithOtherApps(): void {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== 'ambient') session.type = 'ambient';
  } catch {
    // not supported: Web Audio alone is already ambient on iPhone
  }
}

function getContext(): AudioContext | null {
  if (context && context.state !== 'closed') return context;
  if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return null;
  try {
    mixWithOtherApps();
    context = new window.AudioContext();
    return context;
  } catch {
    return null;
  }
}

function load(ctx: AudioContext, source: number): Promise<AudioBuffer> {
  const cached = buffers.get(source);
  if (cached) return cached;
  const loading = (async () => {
    const response = await fetch(Asset.fromModule(source).uri);
    if (!response.ok) throw new Error(`sound ${response.status}`);
    return ctx.decodeAudioData(await response.arrayBuffer());
  })();
  buffers.set(source, loading);
  // Offline on the first try: load it again next time.
  loading.catch(() => buffers.delete(source));
  return loading;
}

async function playNow(source: number, volume: number): Promise<void> {
  const ctx = getContext();
  if (!ctx) return;
  const askedAt = Date.now();
  const [buffer] = await Promise.all([load(ctx, source), ctx.state === 'running' ? undefined : ctx.resume()]);
  if (Date.now() - askedAt > MAX_DELAY_MS) return;
  const node = ctx.createBufferSource();
  const gain = ctx.createGain();
  node.buffer = buffer;
  gain.gain.value = volume;
  node.connect(gain).connect(ctx.destination);
  node.start();
}

export const soundOutput: SoundOutput = {
  play(source, volume) {
    playNow(source, volume).catch(() => {});
  },
  preload(source) {
    const ctx = getContext();
    if (ctx) load(ctx, source).catch(() => {});
  },
  start(enabled) {
    if (started || typeof document === 'undefined') return;
    started = true;
    mixWithOtherApps();
    const open = () => {
      if (!enabled()) return;
      const ctx = getContext();
      if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    };
    // `click` and `keydown` count as a user action in every browser; capture = before the app's handler.
    document.addEventListener('click', open, true);
    document.addEventListener('keydown', open, true);
  },
};
