/**
 * Reading a body-composition sheet from OCR words (HLT-16). Pure; the OCR itself is in `device.ts`.
 *
 * OCR finds the printed names well and the thin numbers badly: it splits "31. 5" and swaps digits.
 * So a sheet is read in two steps: `findSpots` pairs each name with the number beside or under it by
 * position, then every spot is enlarged, reduced to the strokes of its number (`isolateValue`) and
 * read several times. `decideReport` keeps a number only when the sheet itself confirms it; anything else stays empty. The limits below are
 * AuraFit's own rules, set on real InBody 270 photos.
 */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Word extends Box {
  text: string;
}

export const REPORT_KEYS = ['weightKg', 'fatKg', 'fatPct', 'leanKg', 'muscleKg'] as const;
export type ReportKey = (typeof REPORT_KEYS)[number];
export type Report = Record<ReportKey, number | null>;

export interface Spot {
  key: ReportKey;
  /** Left edge and middle of the number, in the pixels of the words. */
  x: number;
  y: number;
  /** Height of a printed name there. */
  unit: number;
}

const RANGE: Record<ReportKey, readonly [number, number]> = {
  weightKg: [25, 350],
  fatKg: [1, 250],
  fatPct: [1, 75],
  leanKg: [10, 250],
  muscleKg: [5, 150],
};

const mid = (b: Box) => (b.y0 + b.y1) / 2;
const bare = (w: Word) => w.text.replace(/[^\p{L}\p{N}]/gu, '');
const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

/** Pairs the printed names with the numbers that belong to them. Words of several OCR passes may be mixed. */
export function findSpots(words: readonly Word[]): Spot[] {
  const named = words.filter((w) => /^(weight|mass|body|smm|pbf)$/i.test(bare(w)));
  /** Height of a printed name: the unit of every distance below. */
  const unit = median(named.map((w) => w.y1 - w.y0));
  if (unit <= 0) return [];
  const is = (w: Word, name: string) => bare(w).toLowerCase() === name;
  /** The word right after `w` on the same line. */
  const after = (w: Word, name: string) =>
    words.find((n) => is(n, name) && n.x0 >= w.x1 - unit * 0.5 && n.x0 - w.x1 < unit * 1.5 && Math.abs(mid(n) - mid(w)) < unit * 0.8);
  const before = (w: Word, name: string) =>
    words.some((p) => is(p, name) && w.x0 >= p.x1 - unit * 0.5 && w.x0 - p.x1 < unit * 1.5 && Math.abs(mid(p) - mid(w)) < unit * 0.8);
  // Tall enough to be a value: the marks of the rulers are printed much smaller.
  const numbers = words.filter((w) => /^\D{0,2}\d{1,3}(\D|$)/.test(w.text) && !/^\W*\(/.test(w.text) && w.y1 - w.y0 > unit * 0.7 && w.y1 - w.y0 < unit * 2.6);
  // The history repeats the names beside older reports, so nothing is read under its heading.
  const history = Math.min(...words.filter((w) => is(w, 'history')).map((w) => w.y0), Infinity);

  const spots: Spot[] = [];
  const add = (key: ReportKey, label: Box, mode: 'row' | 'bar') => {
    if (label.y0 > history) return 0;
    const reach = mode === 'row' ? 16 : 42;
    const [up, down] = mode === 'row' ? [-1.1, 1.1] : [-0.4, 2.3];
    const found = numbers
      .filter((n) => {
        const dx = n.x0 - label.x1;
        const dy = mid(n) - mid(label);
        return dx > 0 && dx < unit * reach && dy > unit * up && dy < unit * down;
      })
      .sort((a, b) => a.x0 - b.x0);
    // A row holds its value first; a bar holds a single value.
    for (const n of mode === 'row' ? found.slice(0, 1) : found) {
      const y = mid(n);
      const same = spots.some((s) => s.key === key && Math.abs(s.x - n.x0) < unit * 0.8 && Math.abs(s.y - y) < unit * 0.8);
      if (!same) spots.push({ key, x: n.x0, y, unit });
    }
    return found.length;
  };

  for (const w of words) {
    if (is(w, 'smm')) add('muscleKg', w, 'bar');
    else if (is(w, 'pbf')) add('fatPct', w, 'bar');
    else if (is(w, 'weight') && !before(w, 'target') && !after(w, 'control')) add('weightKg', w, 'row') || add('weightKg', w, 'bar');
    else if (is(w, 'fat')) {
      const free = after(w, 'free');
      const mass = after(free ?? w, 'mass');
      if (free && mass) add('leanKg', mass, 'row');
      else if (mass && before(w, 'body')) add('fatKg', mass, 'row') || add('fatKg', mass, 'bar');
    }
  }
  return spots;
}

/** The part of the photo to enlarge for a spot: wide enough for "104. 3" even when only its last digit was found. */
export const spotBox = ({ x, y, unit }: Spot): Box => ({ x0: x - unit * 3.2, x1: x + unit * 4.8, y0: y - unit * 1.6, y1: y + unit * 1.6 });

/** Brightness against the paper around each pixel, so shadows and folds disappear. 0 is ink, 255 is paper. */
export function flatten(gray: ArrayLike<number>, w: number, h: number, radius: number): Uint8ClampedArray {
  const row = w + 1;
  const sums = new Float64Array(row * (h + 1));
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = 0; x < w; x++) {
      s += gray[y * w + x]!;
      sums[(y + 1) * row + x + 1] = sums[y * row + x + 1]! + s;
    }
  }
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const top = Math.max(0, y - radius);
    const bottom = Math.min(h, y + radius + 1);
    for (let x = 0; x < w; x++) {
      const left = Math.max(0, x - radius);
      const right = Math.min(w, x + radius + 1);
      const sum = sums[bottom * row + right]! - sums[top * row + right]! - sums[bottom * row + left]! + sums[top * row + left]!;
      const mean = sum / ((bottom - top) * (right - left)) || 1;
      out[y * w + x] = ((gray[y * w + x]! / mean - 0.45) / 0.47) * 255;
    }
  }
  return out;
}

export interface IsolatedValue {
  /** Only the digits, the decimal point removed; 255 is paper. */
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  /** Digits before the decimal point; exactly one follows it. */
  whole: number;
}

/**
 * Keeps the strokes of the one number at (`cx`, `cy`): ruler marks above it, lines and the unit after
 * it are erased. The decimal point is found by its place, so it cannot be lost or misread. Null
 * when the strokes do not look like "31.5".
 */
export function isolateValue(flat: Uint8ClampedArray, w: number, h: number, unit: number, cx: number, cy: number): IsolatedValue | null {
  const ink = (i: number) => flat[i]! < 170;
  const label = new Int32Array(w * h);
  type Part = Box & { ids: number[] };
  const parts: Part[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (label[i] || !ink(i)) continue;
    const id = parts.length + 1;
    const p: Part = { x0: w, y0: h, x1: 0, y1: 0, ids: [id] };
    label[i] = id;
    stack.push(i);
    while (stack.length > 0) {
      const at = stack.pop()!;
      const x = at % w;
      const y = (at - x) / w;
      p.x0 = Math.min(p.x0, x);
      p.x1 = Math.max(p.x1, x + 1);
      p.y0 = Math.min(p.y0, y);
      p.y1 = Math.max(p.y1, y + 1);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const n = ny * w + nx;
          if (label[n] || !ink(n)) continue;
          label[n] = id;
          stack.push(n);
        }
      }
    }
    parts.push(p);
  }
  // A faint digit falls apart into strokes above or beside each other: put them together again.
  const merged = parts.filter((p) => p.x1 - p.x0 < unit * 1.2 && p.y1 - p.y0 < unit * 1.8 && p.y0 > 0 && p.y1 < h);
  const oneDigit = (a: Part, b: Part) => {
    const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
    const between = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
    const narrow = Math.min(a.x1 - a.x0, b.x1 - b.x0);
    return (
      (overlap > narrow * 0.3 || (overlap > -unit * 0.06 && between < -unit * 0.05)) &&
      between < unit * 0.4 &&
      Math.max(a.y1, b.y1) - Math.min(a.y0, b.y0) < unit * 1.3 &&
      Math.max(a.x1, b.x1) - Math.min(a.x0, b.x0) < unit * 0.8
    );
  };
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < merged.length; i++) {
      for (let j = merged.length - 1; j > i; j--) {
        const p = merged[i]!;
        const q = merged[j]!;
        if (!oneDigit(p, q)) continue;
        merged[i] = {
          x0: Math.min(p.x0, q.x0),
          x1: Math.max(p.x1, q.x1),
          y0: Math.min(p.y0, q.y0),
          y1: Math.max(p.y1, q.y1),
          ids: [...p.ids, ...q.ids],
        };
        merged.splice(j, 1);
        again = true;
      }
    }
  }

  const tall = merged.filter((p) => p.y1 - p.y0 > unit * 0.72);
  const far = (p: Part) => Math.max(0, p.x0 - cx, cx - p.x1) + Math.abs(mid(p) - cy);
  const first = tall.filter((p) => far(p) < unit).sort((a, b) => far(a) - far(b))[0];
  if (!first) return null;
  const size = first.y1 - first.y0;
  const digits = [first];
  const dots = merged.filter((p) => p.y1 - p.y0 < size * 0.4 && p.x1 - p.x0 < size * 0.4 && p.y1 - p.y0 > size * 0.06);
  const onLine = (p: Part, by: Part) => Math.abs(mid(p) - mid(by)) < size * 0.25 && Math.abs(p.y1 - p.y0 - size) < size * 0.22;
  const dotBetween = (a: Part, b: Part) => dots.find((d) => d.x0 >= a.x1 - size * 0.1 && d.x1 <= b.x0 + size * 0.1 && Math.abs(d.y1 - (a.y1 + b.y1) / 2) < size * 0.2);
  /** Digits of one number stand close; only the decimal point opens a wider gap. */
  const joined = (a: Part, b: Part) => b.x0 - a.x1 < size * (dotBetween(a, b) ? 1.15 : 0.45);
  // A number has four digits at most; a longer run is not one.
  while (digits.length <= 4) {
    const lo = digits[0]!;
    const hi = digits[digits.length - 1]!;
    const left = tall.filter((p) => !digits.includes(p) && p.x1 <= lo.x0 + size * 0.1 && onLine(p, lo) && joined(p, lo)).sort((a, b) => b.x1 - a.x1)[0];
    const right = tall.filter((p) => !digits.includes(p) && p.x0 >= hi.x1 - size * 0.1 && onLine(p, hi) && joined(hi, p)).sort((a, b) => a.x0 - b.x0)[0];
    if (left) digits.unshift(left);
    if (right) digits.push(right);
    if (!left && !right) break;
  }
  const points = digits.slice(1).flatMap((d, i) => (dotBetween(digits[i]!, d) ? [i + 1] : []));
  if (digits.length < 2 || digits.length > 4 || points.length !== 1 || points[0] !== digits.length - 1) return null;

  const pad = Math.round(size * 0.4);
  const x0 = digits[0]!.x0;
  const y0 = Math.min(...digits.map((d) => d.y0));
  const width = digits[digits.length - 1]!.x1 - x0 + pad * 2;
  const height = Math.max(...digits.map((d) => d.y1)) - y0 + pad * 2;
  const pixels = new Uint8ClampedArray(width * height).fill(255);
  for (const d of digits) {
    for (let y = d.y0; y < d.y1; y++) {
      for (let x = d.x0; x < d.x1; x++) {
        const id = label[y * w + x]!;
        if (id === 0 || d.ids.includes(id)) pixels[(y - y0 + pad) * width + x - x0 + pad] = flat[y * w + x]!;
      }
    }
  }
  return { pixels, width, height, whole: digits.length - 1 };
}

/** The same number with thicker strokes: thin or faint print is often misread. */
export function thicken({ pixels, width, height, whole }: IsolatedValue): IsolatedValue {
  const out = new Uint8ClampedArray(pixels);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let v = 255;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) v = Math.min(v, pixels[(y + dy) * width + x + dx]!);
      out[y * width + x] = v;
    }
  }
  return { pixels: out, width, height, whole };
}

/** The digits read from an isolated number, with its decimal point put back. */
export function readValue(key: ReportKey, text: string, whole: number): number | null {
  const digits = text.replace(/\D/g, '');
  if (digits.length !== whole + 1) return null;
  const value = Number(`${digits.slice(0, whole)}.${digits.slice(whole)}`);
  return value >= RANGE[key][0] && value <= RANGE[key][1] ? value : null;
}

const EMPTY: Report = { weightKg: null, fatKg: null, fatPct: null, leanKg: null, muscleKg: null };
/** Rounding of the printed numbers: one decimal each. */
const SUM_SLACK = 0.11;
const PCT_SLACK = 0.13;

/**
 * Keeps what the sheet proves. Fat + fat-free mass = weight and fat ÷ weight = body fat percentage
 * must hold; skeletal muscle has no such sum, so the readings must agree and fit the fat-free mass.
 */
export function decideReport(readings: readonly { key: ReportKey; value: number }[]): Report {
  const votes = (key: ReportKey) => {
    const count = new Map<number, number>();
    for (const r of readings) if (r.key === key) count.set(r.value, (count.get(r.value) ?? 0) + 1);
    return [...count].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n);
  };
  const none = [{ value: null, n: 0 }];
  const weights = votes('weightKg');
  const fats = votes('fatKg');
  let best: { report: Report; proofs: number; n: number } | null = null;
  let tie = false;
  for (const w of weights) {
    for (const f of fats) {
      for (const l of [...votes('leanKg'), ...none]) {
        for (const p of [...votes('fatPct'), ...none]) {
          const sum = l.value !== null && Math.abs(f.value + l.value - w.value) < SUM_SLACK;
          const pct = p.value !== null && Math.abs((f.value / w.value) * 100 - p.value) < PCT_SLACK;
          if ((l.value !== null && !sum) || (p.value !== null && !pct)) continue;
          const proofs = Number(sum) + Number(pct);
          // One proof can be a coincidence of wrong digits, so each number must also be read twice.
          if (proofs === 0 || (proofs === 1 && Math.min(w.n, f.n, sum ? l.n : p.n) < 2)) continue;
          const n = w.n + f.n + l.n + p.n;
          if (best && (proofs < best.proofs || (proofs === best.proofs && n < best.n))) continue;
          tie = !!best && proofs === best.proofs && n === best.n;
          best = { report: { ...EMPTY, weightKg: w.value, fatKg: f.value, leanKg: l.value, fatPct: p.value }, proofs, n };
        }
      }
    }
  }
  if (!best || tie) return EMPTY;

  const { weightKg, fatKg } = best.report;
  const lean = weightKg! - fatKg!;
  const muscle = votes('muscleKg');
  const total = muscle.reduce((s, m) => s + m.n, 0);
  const top = muscle[0];
  const agreed = !!top && top.n >= 3 && top.n * 3 >= total * 2 && top.value > lean * 0.45 && top.value < lean * 0.65;
  return { ...best.report, muscleKg: agreed ? top.value : null };
}
