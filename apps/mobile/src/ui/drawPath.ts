/** Geometry for `DrawLine` (shared by the native and web builds, so neither imports the other). */
export type DrawPoint = { x: number; y: number };

/** Total length of the polyline (what the dash pattern has to cover). */
export function polylineLength(points: readonly DrawPoint[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}

/** `points` attribute of an SVG polyline. */
export function polylinePoints(points: readonly DrawPoint[]): string {
  return points.map((p) => `${p.x},${p.y}`).join(' ');
}

/**
 * One dash as long as the line, then a gap a little longer. Offset `hidden` pushes the dash (and its
 * round cap) just before the start, so nothing shows; offset 0 shows the whole line.
 */
export function drawDash(points: readonly DrawPoint[], strokeWidth: number): { dash: number; gap: number; hidden: number } {
  const dash = Math.max(1, polylineLength(points));
  return { dash, gap: dash + 2 * strokeWidth, hidden: dash + strokeWidth };
}
