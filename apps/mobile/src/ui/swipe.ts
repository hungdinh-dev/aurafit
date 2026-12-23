/** Maths of `SwipeRow` (pure, unit tested). Offsets are ≤ 0: the row slides left. */

/** Sideways travel before the row takes the gesture from the page's vertical scroll. */
export const SWIPE_SLOP = 10;
/** A flick this fast (px/ms) opens or closes whatever the distance. */
const FLING = 0.4;

/** Clearly sideways? Diagonal drags stay with the page scroll. */
export function isSwipe(dx: number, dy: number): boolean {
  return Math.abs(dx) > SWIPE_SLOP && Math.abs(dx) > 1.5 * Math.abs(dy);
}

/** Offset while dragging: never past the action button, never to the right. */
export function swipeOffset(startOpen: boolean, dx: number, width: number): number {
  return Math.min(0, Math.max(-width, (startOpen ? -width : 0) + dx));
}

/** Does the row stay open when let go? Past half the button, or a flick to the left. */
export function swipeStaysOpen(startOpen: boolean, dx: number, vx: number, width: number): boolean {
  if (vx <= -FLING) return true;
  if (vx >= FLING) return false;
  return swipeOffset(startOpen, dx, width) < -width / 2;
}
