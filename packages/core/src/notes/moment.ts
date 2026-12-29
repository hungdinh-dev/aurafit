/**
 * A moment counted from now (NOT-01): "15 phút nữa", "1 tiếng rưỡi nữa", "in 2h", "3 ngày nữa". In
 * Vietnamese only with "nữa", in English only with "in" at the start or the end of the line: "tập 45
 * phút" and "chạy 5km trong 30 phút" are how long something takes.
 */
import { isCheckIn, partAt } from './clock';
import type { Line } from './text';
import * as w from './words';

/** Further away it is a plan, and a plan has a date (our own rule). */
const FURTHEST = { minutes: 24 * 60, days: 60 };

export interface Moment {
  to: number;
  unit: keyof typeof FURTHEST;
  count: number;
}

/** `fresh`: the token before `i` was read as a day or an hour, so a number there is not part of this one. */
export function momentAt(line: Line, i: number, fresh: boolean): Moment | null {
  const english = line.bare && line.is(i, w.IN);
  const length = lengthAt(line, english ? i + 1 : i);
  if (!length || length.count < 1 || length.count > FURTHEST[length.unit]) return null;
  if (english) return isFromNow(line, i, length) ? length : null;
  // "thêm 30 phút nữa", "15 - 20 phút nữa"
  const exact = line.like(length.to, w.NUA) && !line.glued(i) && !line.like(i - 1, w.MORE) && (fresh || !isPartOfNumber(line, i));
  return exact ? { ...length, to: length.to + 1 } : null;
}

/** "15 phút", "1h30", "nửa tiếng", "3 ngày", "half an hour". */
function lengthAt(line: Line, i: number): Moment | null {
  if (line.like(i, w.HALF)) {
    const k = line.is(i + 1, w.ARTICLE) ? i + 2 : i + 1;
    return line.like(k, w.HOURS) ? { to: k + 1, unit: 'minutes', count: 30 } : null;
  }
  const word = w.NUMBERS.findIndex((name) => line.like(i, name)) + 1;
  const count = word || line.number(i, 3);
  if (count === null) return null;
  let to = i + 2;
  if (line.like(i + 1, w.DAYS)) return { to, unit: 'days', count };
  if (isMinutes(line, i + 1)) return { to, unit: 'minutes', count };
  if (!line.like(i + 1, w.HOURS)) return null;

  let minutes = count * 60;
  if (line.is(to, w.DONG) && line.is(to + 1, w.HO)) to += 2;
  const k = line.is(to, w.AND) ? to + 1 : to;
  const more = line.number(k, 2);
  if (line.like(to, w.HALF_PAST)) {
    minutes += 30;
    to += 1;
  } else if (k > to && line.is(k, w.ARTICLE) && line.is(k + 1, w.HALF)) {
    minutes += 30;
    to = k + 2;
  } else if (more !== null && more < 60 && (line.joined(k) || isMinutes(line, k + 1) || line.like(k + 1, w.NUA))) {
    minutes += more;
    to = isMinutes(line, k + 1) ? k + 2 : k + 1;
  }
  return { to, unit: 'minutes', count: minutes };
}

const isMinutes = (line: Line, k: number): boolean => line.like(k, w.MINUTES) || (line.mark(k, "'’") && line.joined(k));

/** "hai ba ngày nữa", "15 - 20 phút nữa", "hai mươi phút nữa": what stands at `i` is not the whole number. */
function isPartOfNumber(line: Line, i: number): boolean {
  const spelled = line.at(i)?.kind === 'word';
  const isNumber = (k: number) => (spelled ? w.NUMBERS.some((name) => line.is(k, name)) : line.at(k)?.kind === 'number');
  return isNumber(i - 1) || ((line.mark(i - 1, '-–—~/,') || line.is(i - 1, w.LINK)) && isNumber(i - 2));
}

function isFromNow(line: Line, i: number, { to, unit }: Moment): boolean {
  // "check in 2h", "in 2h chieu", "in an hour or two", "back in a minute"
  if (isCheckIn(line, i) || partAt(line, to) || line.is(to, w.LINK)) return false;
  if (unit === 'minutes' && line.is(i + 1, w.ARTICLE) && isMinutes(line, i + 2)) return false;
  if (line.first(i)) return true;
  // "run 5k in 30 minutes", "read 20 pages in an hour"
  return line.last(to) && [i - 1, i - 2, i - 3].every((k) => line.at(k)?.kind !== 'number');
}
