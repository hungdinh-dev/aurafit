/**
 * Web build of the OS display settings (same contract as systemAccessibility.ts):
 * - `prefers-contrast: more` → increaseContrast
 * - `prefers-reduced-transparency: reduce` → reduceTransparency (Safari has no such query yet,
 *   hence the in-app switch – design-language §3.1.3)
 * - iPhone/iPad Safari text size: `font: -apple-system-body` resolves to the Dynamic Type body
 *   size, which react-native-web's px sizes otherwise ignore (WebKit bug 260880). Touch devices
 *   only – on a Mac the same font is the 13-px desktop body. Re-read when the page comes back to
 *   the foreground (the user may have changed it in Settings meanwhile).
 */
export type SystemAccessibility = {
  reduceTransparency: boolean;
  increaseContrast: boolean;
  textScale: number;
};

const CONTRAST_QUERY = '(prefers-contrast: more)';
const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)';
const BODY_PX = 17;

function media(query: string): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
}

function appleBodyScale(): number {
  try {
    if (typeof document === 'undefined' || !document.body) return 1;
    if (typeof CSS === 'undefined' || !CSS.supports('font', '-apple-system-body')) return 1;
    if (!media('(pointer: coarse)')?.matches) return 1;
    const probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
    probe.style.font = '-apple-system-body';
    document.body.appendChild(probe);
    const px = parseFloat(getComputedStyle(probe).fontSize);
    probe.remove();
    if (!Number.isFinite(px) || px <= 0) return 1;
    return Math.min(2, Math.max(0.8, Math.round((px / BODY_PX) * 100) / 100));
  } catch {
    return 1;
  }
}

function read(): SystemAccessibility {
  return {
    reduceTransparency: !!media(REDUCED_TRANSPARENCY_QUERY)?.matches,
    increaseContrast: !!media(CONTRAST_QUERY)?.matches,
    textScale: appleBodyScale(),
  };
}

let state: SystemAccessibility | null = null;
const listeners = new Set<() => void>();
let started = false;

function refresh() {
  const next = read();
  if (
    state &&
    next.reduceTransparency === state.reduceTransparency &&
    next.increaseContrast === state.increaseContrast &&
    next.textScale === state.textScale
  ) {
    return;
  }
  state = next;
  listeners.forEach((l) => l());
}

function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  [media(CONTRAST_QUERY), media(REDUCED_TRANSPARENCY_QUERY)].forEach((l) => l?.addEventListener('change', refresh));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refresh();
  });
}

const SERVER: SystemAccessibility = { reduceTransparency: false, increaseContrast: false, textScale: 1 };

export function getSystemAccessibility(): SystemAccessibility {
  if (typeof window === 'undefined') return SERVER;
  start();
  state ??= read();
  return state;
}

export function subscribeSystemAccessibility(listener: () => void): () => void {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
