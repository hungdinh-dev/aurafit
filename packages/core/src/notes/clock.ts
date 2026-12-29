/**
 * The hour in a line (NOT-01): "8h30", "8 giờ rưỡi", "8:30 pm", with the part of the day beside it. And
 * what only looks like an hour: a length, an interval, an amount ("ngủ 8h", "mỗi 2h", "8g muối").
 */
import type { Line, Words } from './text';
import * as w from './words';

export type Part = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night';

const PARTS: readonly (readonly [part: Part, names: Words, not: Words | null])[] = [
  ['morning', w.MORNING, w.NOT_MORNING],
  ['noon', w.NOON, null],
  ['afternoon', w.AFTERNOON, w.NOT_AFTERNOON],
  ['evening', w.EVENING, w.NOT_EVENING],
  ['night', w.NIGHT, null],
];

export interface PartHit {
  part: Part;
  to: number;
  /** False when the word, typed without its accent, may be another one ("toi" = "tôi"). */
  sure: boolean;
}

/** "sáng", "buổi tối", "sáng sớm", "nửa đêm", "in the morning", "at night". */
export function partAt(line: Line, i: number): PartHit | null {
  const night = (line.is(i, w.AT) || line.is(i, w.HALF)) && line.is(i + 1, w.NIGHT);
  const k = night || line.is(i, w.BUOI) ? i + 1 : line.is(i, w.IN) && line.is(i + 1, w.THE) ? i + 2 : i;
  const found = PARTS.find(([, names]) => line.is(k, names));
  if (!found || line.like(i - 1, w.NOT_A_PART)) return null;
  const [part, , not] = found;
  if (not && line.like(k + 1, not)) return null;
  const to = line.is(k + 1, w.PART_TAIL) ? k + 2 : k + 1;
  if (line.like(k, w.PLAIN_PART)) return { part, to, sure: k > i || line.pause(to) };
  if (line.bare && line.is(k, w.SANG)) return { part, to, sure: line.pause(to) || line.is(to, w.PLAN) || line.is(to, w.DO) };
  return { part, to, sure: true };
}

/**
 * The minute of the day that hour is in that part of it; null when they contradict each other. 24:00 and
 * later is the night after the day that is named: "12h đêm" is the midnight at its end.
 */
export function minuteOf({ hour, minute }: { hour: number; minute: number }, part: Part | null): number | null {
  const at = hour * 60 + minute;
  const later = at + 12 * 60;
  switch (part) {
    case null:
      return at;
    case 'morning':
      return hour < 12 ? at : null;
    case 'noon':
      return hour >= 10 && hour <= 15 ? at : hour >= 1 && hour <= 3 ? later : null;
    case 'afternoon':
      return hour >= 12 && hour <= 19 ? at : hour >= 1 && hour <= 7 ? later : null;
    case 'evening':
      return hour === 0 ? at + 24 * 60 : hour >= 17 ? at : hour >= 5 && hour <= 12 ? later : null;
    case 'night':
      return hour === 0 ? at + 24 * 60 : hour >= 20 || hour <= 4 ? at : hour >= 8 && hour <= 12 ? later : null;
  }
}

interface Core {
  to: number;
  hour: number;
  minute: number;
  /** Morning or evening is settled: 0, 13 to 23, "08", am, pm. */
  certain: boolean;
  half: 'am' | 'pm' | null;
  /** How it was written; "8g" may be grams, "7 rưỡi" seven and a half of anything. */
  form: 'h' | 'g' | 'giờ' | ':' | 'rưỡi' | 'half';
  /** "8h 30 quả": is 30 the minutes, or the eggs? */
  unclear: boolean;
  /** The "3" of "3-4h chiều": an hour only when the rest says so. */
  open?: boolean;
}

/** The hour and its minutes at `i`, whatever stands around them. */
export function coreAt(line: Line, i: number, inRange = false): Core | null {
  const hour = line.number(i, 2);
  if (hour === null || hour > 23 || (!inRange && line.glued(i))) return null;
  const certain = hour === 0 || hour > 12 || line.at(i)!.raw[0] === '0';
  const core: Core = { to: i + 1, hour, minute: 0, certain, half: null, form: 'half', unclear: false };
  const next = line.at(core.to);
  if (line.mark(core.to, ':') && next!.joined) {
    const minute = line.at(core.to + 1)?.raw.length === 2 && line.joined(core.to + 1) ? line.number(core.to + 1, 2) : null;
    // "1:30:00" is a length, "8:30: họp" is not.
    if (minute === null || minute > 59 || line.tied(core.to + 2, ':')) return null;
    Object.assign(core, { to: core.to + 2, minute, form: ':' });
  } else if (line.is(core.to, w.HALF_PAST)) {
    Object.assign(core, { to: core.to + 1, minute: 30, form: 'rưỡi' });
  } else {
    core.form = line.is(core.to, w.HOUR) ? 'h' : line.is(core.to, w.GIO) ? 'giờ' : next?.raw === 'g' && next.joined ? 'g' : 'half';
    if (core.form !== 'half') readMinutes(line, core);
  }
  const half = halfAt(line, core.to, core.form === 'h' || core.form === 'giờ');
  if (half) {
    if (core.hour > 12 ? half.half === 'am' : core.hour === 0 && half.half === 'pm') return null;
    if (core.hour <= 12) core.hour = (core.hour % 12) + (half.half === 'pm' ? 12 : 0);
    Object.assign(core, { to: half.to, half: half.half, certain: true });
  }
  return core.form === 'half' && !half ? null : core;
}

/** What follows "8h": "30", "30 phút", "rưỡi", "kém 15". */
function readMinutes(line: Line, core: Core): void {
  // "8h:30"
  const marked = line.tied(core.to + 1, ':.') && line.at(core.to + 2)!.raw.length === 2;
  const k = core.to + (marked ? 2 : 1);
  core.to += 1;
  if (line.is(k, w.HALF_PAST)) {
    Object.assign(core, { to: k + 1, minute: 30 });
    return;
  }
  const less = line.is(k, w.LESS);
  const minute = line.number(less ? k + 1 : k, 2);
  // "8h60"
  if (line.stuck(k) && (minute ?? 60) > 59) core.unclear = true;
  if (minute === null || minute > 59) return;
  if (less) {
    // Without accents "kem 3" is ice cream.
    if (minute === 0 || (line.bare && minute % 5 !== 0)) return;
    const total = (core.hour * 60 - minute + 24 * 60) % (24 * 60);
    Object.assign(core, { to: k + 2, hour: Math.floor(total / 60), minute: total % 60 });
  } else if (line.joined(k)) {
    Object.assign(core, { to: k + 1, minute });
  } else {
    // "8h 30", but not "8h 30/12", "8h 10h", "8h 5 quả", "8h 31 tháng 12".
    const isDay = line.is(k + 1, w.THANG) || w.ENGLISH_MONTHS.some((name) => line.is(k + 1, name));
    if (line.at(k)!.raw.length < 2 || line.stuck(k + 1) || line.tied(k + 1, '/-:.') || isDay) return;
    if (line.is(k + 1, w.MEASURE) && !line.is(k + 1, w.MINUTE) && !isNamedDay(line, k + 1)) {
      core.unclear = true;
      return;
    }
    Object.assign(core, { to: k + 1, minute });
  }
  if (line.is(core.to, w.MINUTE) || (line.mark(core.to, "'’") && line.joined(core.to))) core.to++;
}

/** "ngày mai", "ngày 5": after "8 giờ 30" these are no thirty days. */
const isNamedDay = (line: Line, k: number): boolean =>
  line.is(k, w.NGAY) && ([w.MAI, w.MOT, w.KIA, w.HOM].some((list) => line.is(k + 1, list)) || line.number(k + 1, 2) !== null);

function halfAt(line: Line, k: number, afterUnit: boolean): { half: 'am' | 'pm'; to: number } | null {
  if (line.is(k, w.PM)) return { half: 'pm', to: k + 1 };
  // "8h am thanh": without accents "am" is also "âm".
  if (line.is(k, w.AM)) return afterUnit && !line.pause(k + 1) ? null : { half: 'am', to: k + 1 };
  // "9 a.m."
  const letter = line.at(k)?.low;
  const dotted = line.mark(k + 1, '.') && line.joined(k + 1) && line.at(k + 2)?.low === 'm' && line.joined(k + 2);
  if (!dotted || (letter !== 'a' && letter !== 'p')) return null;
  return { half: letter === 'a' ? 'am' : 'pm', to: line.mark(k + 3, '.') && line.joined(k + 3) ? k + 4 : k + 3 };
}

export interface ClockHit {
  from: number;
  to: number;
  /** Null: an hour is meant, but the words do not say which one. */
  time: { hour: number; minute: number } | null;
  part: Part | null;
  certain: boolean;
  /** A range or a limit: the hour is read, its words stay in the title. */
  keep: boolean;
  /** It stands where an hour of the day stands, not a number of hours: first, after "lúc", next to a day. */
  placed: boolean;
}

/** The days next to an hour, as far as the hour needs to know. */
export interface Neighbours {
  /** A day ends right before it: the words there belong to that day. */
  before: boolean;
  /** A day starts at token `k`: with a part of the day of its own, without one, or not at all. */
  after: (k: number) => 'part' | 'day' | null;
}

/**
 * Reads the hour that starts at `i`. A number: something that only looks like an hour (a length, an
 * amount), which ends there. Null: nothing of the kind.
 */
export function clockAt(line: Line, i: number, near: Neighbours): ClockHit | number | null {
  // "tối 8h", "sáng lúc 8h". In "ăn tối 7h" the word belongs to the meal.
  const early = line.like(i - 1, w.MEAL) ? null : partAt(line, i);
  const start = early ? (line.is(early.to, w.AT) ? early.to + 1 : early.to) : i;
  const core = coreAt(line, start) ?? openStart(line, start);
  if (!core) return null;
  if (core.form === 'giờ' && line.bare && line.is(core.to, w.BASKET_OF)) return core.to;

  let { to } = core;
  let part = early?.part ?? null;
  // "toi 8h", "8h toi …": "tối", "tôi" or "tới".
  let unsure = core.unclear || (early !== null && line.like(early.to - 1, w.PLAIN_PART));
  let day = near.after(to);
  const takePart = (always: boolean) => {
    const late = partAt(line, to);
    if (late && (always ? late.sure || day === 'part' : late.sure && !day)) {
      part ??= late.part;
      to = late.to;
      day = near.after(to);
    } else if (!day && part === null && !core.certain && line.like(to, w.PLAIN_PART)) unsure = true;
  };
  takePart(false);

  const end = rangeEnd(line, to);
  if (end) {
    const own = part;
    to = end.to;
    day = near.after(to);
    // The words of a range stay in the title, so "chiều" stays with "8h đến 5h chiều" and "mai" is the day.
    takePart(true);
    // "2h-4h chiều", "8:30-9:30 pm": said once for both.
    if (own === null && !core.certain) {
      if (end.half) core.hour = (core.hour % 12) + (end.half === 'pm' ? 12 : 0);
      const first = minuteOf(core, part);
      const last = minuteOf(end, part);
      if ((part !== null || end.half) && (first === null || last === null || first >= last)) unsure = true;
      if (core.open && part === null && !end.half) unsure = true;
    }
  }

  const from = i;
  /** The word that says what the hour is about: "ngủ khoảng 8h", "trước 8h". */
  let p = from - 1;
  while (line.is(p, w.AT) || line.is(p, w.ABOUT)) p--;
  if (near.before) p = -1;
  const at = line.is(from - 1, w.AT) || line.mark(from - 1, '@');
  /** The words around it say that this is an hour of the day. */
  const stated = part !== null || core.half !== null || at || day === 'part';
  if (core.form === 'g' && core.minute === 0) {
    const planned = near.before || day !== null || stated || line.is(to, w.PLAN) || line.is(to, w.DO) || line.is(from - 1, w.PLAN);
    if (!planned || line.like(from - 1, w.TAKE)) return to;
  }
  if (core.form === 'rưỡi' && (!(near.before || day !== null || stated) || line.is(to, w.MEASURE))) return to;
  if (isAmount(line, p, to, core, stated)) return to;

  const before = line.is(p, w.BEFORE);
  const after = line.is(p, w.AFTER);
  // "làm đến 17h" ends then. "sau 8h": after eight, or eight hours later. "7 - 8h" starts at 7.
  if (line.like(p, w.UNTIL) || (line.mark(p, '-–—') && line.number(p - 1, 2) !== null)) unsure = true;
  if ((before || after) && !stated && !core.certain && core.minute === 0 && !(before && (day !== null || near.before))) unsure = true;
  // "10h đi ngủ" is 22:00 for most people, but not for all.
  if (part === null && day !== 'part' && !core.certain && nearSleep(line, from, to)) unsure = true;

  return {
    from,
    to,
    time: unsure ? null : { hour: core.hour, minute: core.minute },
    part,
    certain: core.certain,
    keep: end !== null || before || after || line.like(p, w.DUE),
    placed: at || near.before || day !== null || line.first(from),
  };
}

/** The "7" of "7-9h" (from seven to nine, or seven to nine hours) and of "từ 7 đến 9h". */
function openStart(line: Line, i: number): Core | null {
  const hour = line.number(i, 2);
  const dash = line.mark(i + 1, '-–—');
  const range = dash || (line.is(i - 1, w.FROM) && line.is(i + 1, w.RANGE));
  if (hour === null || hour > 23 || !range || line.glued(i) || !coreAt(line, i + 2, true)) return null;
  // "lớp 3 - 4h chiều"
  const unclear = dash && !line.joined(i + 1);
  return { to: i + 1, hour, minute: 0, certain: false, half: null, form: 'h', unclear, open: true };
}

/** "check in 14h", "check-in 14h" */
export const isCheckIn = (line: Line, i: number): boolean => line.is(i, w.IN) && line.is(line.mark(i - 1, '-') ? i - 2 : i - 1, w.CHECK);

/** The second half of "8h-10h", "8h đến 10h", "8h-10". */
function rangeEnd(line: Line, k: number): Core | null {
  const dash = line.mark(k, '-–—~');
  if (!dash && !line.is(k, w.RANGE)) return null;
  const end = coreAt(line, k + 1, true);
  if (end) return end;
  const hour = line.number(k + 1, 2);
  if (!dash || hour === null || hour > 24 || !line.joined(k + 1) || line.joined(k + 2) || line.is(k + 2, w.MEASURE)) return null;
  return { to: k + 2, hour: hour % 24, minute: 0, certain: false, half: null, form: 'h', unclear: false };
}

/** `p`: the word before the hour; `to`: what follows it. */
function isAmount(line: Line, p: number, to: number, core: Core, stated: boolean): boolean {
  // "ngủ: 8h"
  while (line.is(p, w.ABOUT) || line.mark(p, ':~≈=')) p--;
  // "cách nhau 6h"; without accents a lone "nhau" is "nhậu"
  if (line.like(line.at(p)?.low === 'nhau' ? p - 1 : p, w.EVERY)) return true;
  if (line.mark(to, '/') && (line.stuck(to + 1) || line.like(to + 1, w.PER))) return true;
  if (stated) return false;
  if (line.like(p, w.AMOUNT) && !isCheckIn(line, p) && !line.is(p - 1, w.LATEST)) return true;
  if (core.form === ':' && line.like(p, w.RATIO)) return true;
  if (core.hour <= 12 && line.like(line.like(p, w.VIEC) ? p - 1 : p, w.LASTING)) return true;
  for (let k = p; k > p - 4 && line.at(k)?.kind === 'word'; k--) if (line.like(k, w.SOAKING)) return true;
  if (line.like(to, w.LASTED) || (line.is(to, w.DONG) && line.is(to + 1, w.HO))) return true;
  if ((line.number(to, 1) === 1 || line.like(to, w.ONE)) && line.like(to + 1, w.PER)) return true;
  if (core.hour > 12) return false;
  // "8h sau", "8h trước khi bay"; "8h trước cổng trường" is a place.
  if ((line.like(to, w.LATER) || line.like(to, w.BEFORE)) && (line.pause(to + 1) || line.like(to + 1, w.MOMENT))) return true;
  return core.form === 'giờ' && line.like(to, w.HOURS_OF);
}

function nearSleep(line: Line, from: number, to: number): boolean {
  for (const k of [from - 3, from - 2, from - 1, to, to + 1, to + 2]) if (line.like(k, w.SLEEP)) return true;
  return false;
}
