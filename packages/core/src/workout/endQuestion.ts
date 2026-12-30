/**
 * WRK-46 – "When did you finish?" Someone who forgets to end a workout presses "finish" hours later,
 * often after ticking the last sets in one go. From the times of the sets this finds the long silence
 * and estimates the real end. An estimate by our own rule (PO 2026-12-30); the user can change it.
 */
const MIN_MS = 60_000;

/** After a long silence, sets ticked closer together than this were not trained one by one. */
const BURST_PACE_MIN = 1;
/** Minutes per set when the pace before the silence is not known (one set only). */
const FALLBACK_PACE_MIN = 5;
/** The estimate is rounded up to the step of the time wheels: it is not exact to the minute. */
export const END_ROUND_MIN = 5;

export interface EndQuestion {
  /**
   * `late_ticks`: the last sets were ticked in one go after the silence · `idle`: no set at all since
   * then · `break`: training went on normally after it, so the end is most likely right.
   */
  reason: 'late_ticks' | 'idle' | 'break';
  /** The silence in minutes (whole), and when it began: the set before it. */
  gapMin: number;
  gapFrom: string;
  /** First set after the silence; `null` for `idle`. */
  gapTo: string | null;
  /** Sets after the silence (`idle`: 0). */
  setsAfter: number;
  /** Minutes per set before the silence; only for `late_ticks`. */
  paceMin: number | null;
  /** Preselected end: the estimate, or `pressedAt` for `break`. Never later than `pressedAt`. */
  suggestedEnd: string;
}

/** Longest time without a set, in whole minutes: between two sets, or from the last one to `endedAt`. */
export function longestSetGapMin(setTimes: readonly string[], endedAt: string): number | null {
  const times = sorted(setTimes);
  const end = Date.parse(endedAt);
  if (times.length === 0 || Number.isNaN(end)) return null;
  const points = [...times, Math.max(end, times.at(-1)!)];
  return Math.floor(Math.max(...points.slice(1).map((t, i) => t - points[i]!)) / MIN_MS);
}

/**
 * The question to ask when "finish" is pressed at `pressedAt`, or `null`: never more than
 * `remindAfterMin` minutes without a set. The time before the first set does not count.
 */
export function endQuestion(input: {
  setTimes: readonly string[];
  startedAt: string;
  pressedAt: string;
  remindAfterMin: number;
}): EndQuestion | null {
  const pressed = Date.parse(input.pressedAt);
  const limit = input.remindAfterMin * MIN_MS;
  // A set ticked after the press (clock change) does not take part.
  const times = sorted(input.setTimes).filter((t) => t <= pressed);
  if (times.length === 0 || Number.isNaN(pressed)) return null;

  // Blocks of sets with a silence between them.
  const blocks: number[][] = [];
  for (const t of times) {
    const last = blocks.at(-1);
    if (last && t - last.at(-1)! < limit) last.push(t);
    else blocks.push([t]);
  }

  let kept = blocks.length;
  while (kept > 1 && isBurst(blocks[kept - 1]!)) kept -= 1;
  const lastKept = blocks[kept - 1]!.at(-1)!;
  const late = blocks.slice(kept).flat();

  if (late.length > 0) {
    const pace = paceMs(blocks.slice(0, kept), Date.parse(input.startedAt));
    return {
      reason: 'late_ticks',
      gapMin: Math.floor((late[0]! - lastKept) / MIN_MS),
      gapFrom: iso(lastKept),
      gapTo: iso(late[0]!),
      setsAfter: late.length,
      paceMin: Math.round((pace / MIN_MS) * 10) / 10,
      suggestedEnd: iso(roundUp(lastKept + late.length * pace, pressed)),
    };
  }
  if (pressed - lastKept >= limit) {
    return {
      reason: 'idle',
      gapMin: Math.floor((pressed - lastKept) / MIN_MS),
      gapFrom: iso(lastKept),
      gapTo: null,
      setsAfter: 0,
      paceMin: null,
      suggestedEnd: iso(roundUp(lastKept, pressed)),
    };
  }
  if (blocks.length === 1) return null;

  // The longest silence between two blocks of real sets.
  let at = 1;
  for (let i = 2; i < blocks.length; i++) if (silence(blocks, i) > silence(blocks, at)) at = i;
  return {
    reason: 'break',
    gapMin: Math.floor(silence(blocks, at) / MIN_MS),
    gapFrom: iso(blocks[at - 1]!.at(-1)!),
    gapTo: iso(blocks[at]![0]!),
    setsAfter: blocks.slice(at).flat().length,
    paceMin: null,
    suggestedEnd: input.pressedAt,
  };
}

const iso = (ms: number) => new Date(ms).toISOString();

const sorted = (setTimes: readonly string[]) =>
  setTimes
    .map((s) => Date.parse(s))
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => a - b);

const silence = (blocks: readonly number[][], i: number) => blocks[i]![0]! - blocks[i - 1]!.at(-1)!;

/** One set alone after a long silence counts too: it is ticked, then "finish" is pressed. */
const isBurst = (block: readonly number[]) =>
  block.length === 1 || (block.at(-1)! - block[0]!) / (block.length - 1) < BURST_PACE_MIN * MIN_MS;

/** Average time from set to set, the silences left out. */
function paceMs(blocks: readonly number[][], startedAt: number): number {
  const steps = blocks.reduce((n, b) => n + b.length - 1, 0);
  const span = blocks.reduce((ms, b) => ms + b.at(-1)! - b[0]!, 0);
  if (steps > 0) return span / steps;
  const first = blocks[0]![0]! - startedAt;
  return first > 0 ? Math.min(first, FALLBACK_PACE_MIN * MIN_MS) : FALLBACK_PACE_MIN * MIN_MS;
}

const roundUp = (ms: number, max: number) => Math.min(max, Math.ceil(ms / (END_ROUND_MIN * MIN_MS)) * END_ROUND_MIN * MIN_MS);
