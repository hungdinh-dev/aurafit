/** Where a dragged row lands (DragList). Pure – tested in `__tests__/dragOrder.test.ts`. */
export interface RowBox {
  y: number;
  h: number;
}

/**
 * Index the row at `from` takes when it is dragged by `dy`. It passes a neighbour once its leading
 * edge is over it by half the smaller of the two heights: half a row for equal rows, so putting a row
 * right on the first place is enough, and an open card that is much taller is passed as easily.
 */
export function dropIndex(rows: readonly (RowBox | undefined)[], from: number, dy: number): number {
  const me = rows[from];
  if (!me) return from;
  const top = me.y + dy;
  const bottom = top + me.h;
  let to = from;
  rows.forEach((r, i) => {
    if (i === from || !r) return;
    const overlap = Math.min(r.h, me.h) / 2;
    if (i > from && bottom > r.y + overlap) to = Math.max(to, i);
    if (i < from && top < r.y + r.h - overlap) to = Math.min(to, i);
  });
  return to;
}
