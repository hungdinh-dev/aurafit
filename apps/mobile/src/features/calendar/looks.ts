/**
 * Shared calendar (NOT-03, board LC1): which lines fit into a block or a chip, so no text is cut in half
 * or drawn over another. Sizes are px at the grid's fixed 56 px an hour. Pure, tested in
 * `__tests__/looks.test.ts`.
 */
export interface Line {
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
}

export interface Box {
  width: number;
  height: number;
}

/** Free space under a block, so two in a row never touch. */
export const BLOCK_GAP = 2;
/** Edge of a training block: dashed at an estimated time, else see-through. */
export const BLOCK_BORDER = 1;

/** A column of the week view, or two blocks side by side in the 3-day view. */
const NARROW_PX = 64;
/** A column of the week view on a 320-px phone. */
const TINY_PX = 36;
/** Side by side in the week view: no word fits, an icon says what it is. */
const ICON_ONLY_PX = 28;
const ICON_PX = 14;
/** "18:30 – 19:30" fits; "~18:30 – 19:30" needs a little more. */
const RANGE_PX = 92;
const ESTIMATED_RANGE_PX = 100;
/** The 1-day view: a session also says its muscles and sets, a note stands on one line. */
const WIDE_PX = 200;

const TEXT = {
  normal: { name: { fontSize: 13, lineHeight: 17 }, time: { fontSize: 11.5, lineHeight: 15 } },
  narrow: { name: { fontSize: 11, lineHeight: 14, letterSpacing: -0.2 }, time: { fontSize: 10, lineHeight: 13 } },
  /** Under about 45 minutes (a note has 30) the normal lines do not fit: both get smaller. */
  short: { name: { fontSize: 11, lineHeight: 12, letterSpacing: -0.2 }, time: { fontSize: 10, lineHeight: 12 } },
  tiny: { name: { fontSize: 9.5, lineHeight: 12, letterSpacing: -0.25 }, time: { fontSize: 9, lineHeight: 12 } },
} as const satisfies Record<string, { name: Line; time: Line }>;

/** Size of the icon that stands for the words of a very narrow block; null where words fit. */
export function iconOnlyPx(width: number): number | null {
  return width < ICON_ONLY_PX ? Math.min(ICON_PX, Math.floor(width) - 2 * BLOCK_BORDER) : null;
}

export interface SessionLook {
  name: Line;
  nameLines: number;
  /** A long name ends without "…", which would take half of a narrow column. */
  isClipped: boolean;
  time: Line;
  /** "18:30 – 19:30", else only the start. */
  hasEnd: boolean;
  /** "~" before an estimated time; where it does not fit the dashed edge says it alone. */
  hasTilde: boolean;
  /** Lines left for the muscles and sets; 0 = not shown. */
  detailLines: number;
  paddingTop: number;
  paddingHorizontal: number;
}

/** Name and time of a training block. */
export function sessionLook({ width, height }: Box, isEstimated: boolean): SessionLook {
  const inner = height - 2 * BLOCK_BORDER;
  const isNarrow = width < NARROW_PX;
  const isTiny = width < TINY_PX;
  const roomy = isTiny ? TEXT.tiny : isNarrow ? TEXT.narrow : TEXT.normal;
  const top = isNarrow ? 3 : 5;
  const text = roomy.name.lineHeight + roomy.time.lineHeight;
  const isShort = inner < top + text;
  // In a session of one hour the third line needs the room of the padding.
  const detailLines = width < WIDE_PX || isShort ? 0 : Math.min(2, Math.max(0, Math.floor((inner - 2 - text) / roomy.time.lineHeight)));
  return {
    ...(isShort && !isTiny ? TEXT.short : roomy),
    // A long name ("Chạy bộ") goes over two lines in a narrow column when there is room.
    nameLines: isNarrow && inner >= top + text + roomy.name.lineHeight ? 2 : 1,
    isClipped: isNarrow,
    hasEnd: width >= (isEstimated ? ESTIMATED_RANGE_PX : RANGE_PX),
    hasTilde: isEstimated && !isTiny,
    detailLines,
    paddingTop: isShort ? 0 : detailLines > 0 ? 2 : top,
    paddingHorizontal: isNarrow ? 2 : 6,
  };
}

export interface NoteLook {
  name: Line;
  nameLines: number;
  /** Null in a narrow column: the place on the grid says it. */
  time: Line | null;
  /** The time stands under the name, else in front of it on the same line. */
  isTimeBelow: boolean;
  paddingHorizontal: number;
}

/**
 * A note is half an hour high. 1 day: one line, "17:30 Đón con". 3 days: the name over the time like a
 * short session, because one line would leave half a word of the name. Narrower: only the name.
 */
export function noteLook(width: number): NoteLook {
  if (width >= WIDE_PX) {
    return { name: { fontSize: 12, lineHeight: 16 }, nameLines: 1, time: TEXT.normal.time, isTimeBelow: false, paddingHorizontal: 5 };
  }
  // A note has no edge of its own: with it, its text starts where that of a session does.
  if (width >= NARROW_PX) return { ...TEXT.short, nameLines: 1, isTimeBelow: true, paddingHorizontal: 6 + BLOCK_BORDER };
  return { name: { fontSize: 9.5, lineHeight: 11.5, letterSpacing: -0.25 }, nameLines: 2, time: null, isTimeBelow: false, paddingHorizontal: 2 };
}

export interface ChipLook {
  text: Line;
  /** "Hẹn" and "2" instead of "Hẹn tuần" and "2 việc". */
  isShort: boolean;
  paddingHorizontal: number;
}

/** A chip above the hours, in a column of `width` px. */
export function chipLook(width: number): ChipLook {
  if (width >= NARROW_PX) return { text: { fontSize: 12, lineHeight: 16 }, isShort: false, paddingHorizontal: 2 };
  const text = width >= TINY_PX ? { fontSize: 11, lineHeight: 14, letterSpacing: -0.1 } : { fontSize: 9.5, lineHeight: 12, letterSpacing: -0.25 };
  return { text, isShort: true, paddingHorizontal: 1 };
}
