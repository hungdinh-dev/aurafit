/**
 * Shared motion choreography (WRK-25 FR-6, applied to every screen). One place for durations,
 * stagger and easing, so screens, numbers, bars, lines and sheets move as one system.
 * Every animated component also honours Reduce Motion / `prefers-reduced-motion` (WRK-25 FR-7).
 */

/** Gap between two items that enter one after another (cards, tiles, rows). */
export const STAGGER_STEP_MS = 45;
/** Later items wait at most this long, so long lists do not crawl in. */
export const STAGGER_MAX_MS = 360;

/** Delay for the `index`-th item of a staggered entrance (0, 45, 90 … capped at 360 ms). */
export function staggerDelay(index: number, step: number = STAGGER_STEP_MS, max: number = STAGGER_MAX_MS): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(max, Math.round(index) * step);
}

/** Screen content entrance (fade + 10-pt lift). */
export const ENTER_DURATION_MS = 420;
export const ENTER_LIFT = 10;

/** Odometer digits (`RollingNumber`): one roll and the extra wait per digit column, left to right. */
export const ROLL_DURATION_MS = 900;
export const ROLL_DIGIT_STAGGER_MS = 40;

/** Bars and fills that grow from their base (`GrowIn`). */
export const GROW_DURATION_MS = 600;

/** Chart lines that draw themselves (`DrawLine`). */
export const DRAW_DURATION_MS = 900;

/** Press feedback (`PressScale`, `Button`). */
export const PRESS_SCALE = 0.97;
export const PRESS_IN_MS = 90;
export const PRESS_OUT_MS = 220;

/** In-page bottom sheet (`BottomSheet`): open, close, and the drag distance that closes it. */
export const SHEET_OPEN_MS = 550;
export const SHEET_CLOSE_MS = 260;
export const SHEET_SNAP_MS = 300;
export const SHEET_DRAG_CLOSE_PX = 110;
/** Downward fling speed (px/ms) that closes the sheet even below the distance threshold. */
export const SHEET_FLING_VELOCITY = 0.9;

/** CSS easings; the native files use the same curves through `Easing.bezier`. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const EASE_SHEET = [0.32, 0.72, 0, 1] as const;
export const EASE_IN = [0.4, 0, 1, 1] as const;

/** `[x1, y1, x2, y2]` → `cubic-bezier(x1, y1, x2, y2)` for web styles. */
export function cssBezier(curve: readonly [number, number, number, number]): string {
  return `cubic-bezier(${curve.join(', ')})`;
}
