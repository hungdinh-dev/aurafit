/**
 * The day in a line (NOT-01): "mai", "thứ 7 tuần sau", "31/12", "ngày 5", "next monday". And the words
 * about a day that is not the day of the note, or that is not worked out here ("dời sang thứ 5", "tuần
 * sau", "mùng 1 Tết"): they are left alone, and next to them no day is guessed.
 */
import { addDays, compareDates, diffDays, isoWeekday, isValidLocalDate, makeLocalDate, startOfWeek, type LocalDate } from '../time/dates';
import { coreAt, partAt, type Part } from './clock';
import type { Line, Words } from './text';
import * as w from './words';

/** A date without a year that lies further back means next year (our own rule). */
const PAST_DAYS = 60;

type Day =
  | { kind: 'offset'; days: number }
  /** `coming` may be today, `later` may not; `this` and `next` name the calendar week. */
  | { kind: 'weekday'; weekday: number; week: 'coming' | 'later' | 'this' | 'next' }
  | { kind: 'monthday'; day: number; month: 'coming' | 'this' | 'next' }
  | { kind: 'date'; day: number; month: number; year: number | null; yearly?: boolean };

interface Found {
  to: number;
  /** Null: words about a day we cannot or will not read. */
  day: Day | null;
  part?: Part;
  /** No day of this line is the day of the note: "dời họp sang thứ 5", "thứ 2 đến thứ 6". */
  stop?: boolean;
  /** "tuần sau", "tháng 3": the weekday or the "ngày 5" elsewhere in the line may belong to it. */
  clouds?: 'weekday' | 'monthday' | 'both';
  /** "Mai" at the start may be tomorrow or somebody. */
  name?: boolean;
  /** "trước thứ 6", "hạn 15/1": the words stay in the title. */
  keep?: boolean;
}

export interface DayHit extends Found {
  from: number;
  /** The words before it that leave the title with it, when they are not the usual ones. */
  lead?: Words;
}

/** What ended right before a token. "dated" is a day that needs no month: "31/12", "mai". */
export type Before = 'clock' | 'part' | 'weekday' | 'dated' | 'day' | null;

const unread = (to: number, more?: Partial<Found>): Found => ({ to, day: null, ...more });
const inDays = (to: number, days: number, more?: Partial<Found>): Found => ({ to, day: { kind: 'offset', days }, ...more });

export function dayAt(line: Line, i: number, before: Before): DayHit | null {
  const found = named(line, i, before);
  if (found) return placed(line, i, found);
  const other = vague(line, i, before);
  return other && { from: i, ...other };
}

/** What the token after this day sees before it. */
export function beforeOf({ day }: DayHit): Before {
  if (day?.kind === 'weekday') return 'weekday';
  return day?.kind === 'date' || day?.kind === 'offset' ? 'dated' : 'day';
}

/** The day hangs in the air: "tuần sau họp, thứ 3 …" may be the Tuesday of that week. */
export function isClouded({ day }: DayHit, others: readonly DayHit[]): boolean {
  if (day?.kind !== 'weekday' && day?.kind !== 'monthday') return false;
  const loose = day.kind === 'weekday' ? day.week === 'coming' || day.week === 'later' : day.month === 'coming';
  return loose && others.some((other) => other.clouds === 'both' || other.clouds === day.kind);
}

// ---------------------------------------------------------------------------------------------------
// From words to a date
// ---------------------------------------------------------------------------------------------------

/**
 * `minute` is the time of the note; null without one. `unsure`: the line has an hour we did not read, so
 * "thứ 3" on a Tuesday can be today or next week.
 */
function resolve(day: Day, now: { today: LocalDate; nowMin: number }, minute: number | null, unsure: boolean): LocalDate | null {
  const { today } = now;
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const passed = minute !== null && minute < now.nowMin;
  switch (day.kind) {
    case 'offset':
      return addDays(today, day.days);
    case 'weekday': {
      const monday = startOfWeek(today);
      if (day.week === 'next') return addDays(monday, 6 + day.weekday);
      if (day.week === 'this') return isoWeekday(today) > day.weekday ? null : addDays(monday, day.weekday - 1);
      const gap = (day.weekday - isoWeekday(today) + 7) % 7;
      if (gap > 0) return addDays(today, gap);
      if (day.week === 'later' || passed) return addDays(today, 7);
      return unsure ? null : today;
    }
    case 'monthday': {
      const here = dateOf(year, month, day.day);
      const next = month === 12 ? dateOf(year + 1, 1, day.day) : dateOf(year, month + 1, day.day);
      if (day.month === 'next') return next;
      const gap = here === null ? -1 : diffDays(today, here);
      if (here !== null && (gap > 0 || (gap === 0 && !passed))) return gap === 0 && unsure ? null : here;
      return day.month === 'this' ? null : next;
    }
    case 'date': {
      // The year comes first: 29/2 does not exist in all of them.
      const over = (y: number, days = PAST_DAYS) => diffDays(addDays(makeLocalDate(y, day.month, 1), day.day - 1), today) > days;
      // A birthday of 1995 is no plan.
      if (day.year !== null) return over(day.year) ? null : dateOf(day.year, day.month, day.day);
      return dateOf(over(year, day.yearly ? 0 : PAST_DAYS) ? year + 1 : year, day.month, day.day);
    }
  }
}

function dateOf(year: number, month: number, day: number): LocalDate | null {
  const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidLocalDate(date) ? makeLocalDate(year, month, day) : null;
}

/** The one date all these words agree on; null when they do not. */
export function agreedDate(
  hits: readonly DayHit[],
  now: { today: LocalDate; nowMin: number },
  minute: number | null,
  unsure: boolean,
): LocalDate | null {
  // "thứ 5 ngày 7/1": the date leads, the weekday only has to fit it.
  const fits = (day: Day | null): day is Day & { kind: 'weekday' } => day?.kind === 'weekday' && day.week === 'coming';
  const leading = hits.filter((hit) => !fits(hit.day));
  const dates = (leading.length > 0 ? leading : hits).map((hit) => hit.day && resolve(hit.day, now, minute, unsure));
  const date = dates[0] ?? null;
  if (date === null || dates.some((other) => other === null || compareDates(other, date) !== 0)) return null;
  return hits.every((hit) => !fits(hit.day) || hit.day.weekday === isoWeekday(date)) ? date : null;
}

// ---------------------------------------------------------------------------------------------------
// Days that can be read
// ---------------------------------------------------------------------------------------------------

function named(line: Line, i: number, before: Before): Found | null {
  if (line.is(i, w.TONIGHT)) return possessive(line, i + 1) ? null : inDays(i + 1, 0, { part: 'evening' });
  if (line.is(i, w.ENGLISH_THIS)) {
    const part = partAt(line, i + 1);
    if (part) return inDays(part.to, 0, { part: part.part });
  }
  // In a line with accents a lone "sang mai" is "sáng mai".
  const typed = !line.bare && line.is(i, w.SANG) && (line.is(i + 1, w.MAI) || line.is(i + 1, w.NAY));
  const part = typed ? ({ part: 'morning', to: i + 1 } as const) : partAt(line, i);
  if (part && !isCountedNight(line, i, before)) {
    // "ăn trưa mai": the meal keeps its name, "mai" is the day.
    const meal = line.like(i - 1, w.MEAL);
    if (meal && !line.is(part.to, w.NAY)) return null;
    const day = dayOfPart(line, i, part, before);
    // "đầu giờ chiều mai" says more than the day does.
    const edge = line.is(i - 1, w.GIO) ? i - 2 : i - 1;
    return day && (meal || line.is(edge, w.EDGE) || line.is(edge, w.HALF)) ? { ...day, keep: true } : day;
  }

  const found = core(line, i, before);
  if (!found?.day || found.part) return found;
  // "thứ 7 buổi sáng", "mai chiều", "friday night". Without accents "mai sang nhà Nam" goes over to Nam.
  const late = partAt(line, found.to);
  return late?.sure && !line.is(late.to - 1, w.SANG) ? { ...found, to: late.to, part: late.part } : found;
}

/** "3 ngày 2 đêm" */
export const isCountedNight = (line: Line, i: number, before: Before): boolean =>
  before !== 'clock' && line.at(i - 1)?.kind === 'number' && line.is(i, w.NIGHT);

/** "sáng mai", "tối nay", "chiều thứ 7", "tối 31/12". */
function dayOfPart(line: Line, i: number, { part, to }: { part: Part; to: number }, before: Before): Found | null {
  if (line.is(to, w.NAY)) return inDays(to + 1, 0, { part });
  // "tối qua" was yesterday; "tối qua nhà Nam" is a visit.
  if (line.is(to, w.OVER_TO) && line.at(to)?.low === 'qua') return unread(to + 1);
  const found = core(line, to, 'part');
  if (found) {
    // Without accents "toi thu 7" is also "tới thứ 7": until Saturday.
    const until = line.bare && line.at(to - 1)?.low === 'toi' && found.day?.kind !== 'offset' && !line.first(i) && before !== 'clock';
    return until ? unread(found.to, { stop: true }) : { ...found, part };
  }
  // "tối 30": the 30th, or 30 of something.
  const number = line.number(to, 2);
  const isDay = number !== null && number >= 1 && number <= 31 && !line.joined(to + 1) && !line.is(to + 1, w.MEASURE) && !coreAt(line, to);
  return isDay ? unread(to + 1) : null;
}

function core(line: Line, i: number, before: Before): Found | null {
  return near(line, i, before) ?? weekday(line, i, before) ?? weekend(line, i) ?? date(line, i, before) ?? englishDate(line, i);
}

/** "today's list" is no date. */
const possessive = (line: Line, k: number) => line.mark(k, "'’") && line.joined(k);

function near(line: Line, i: number, before: Before): Found | null {
  if (line.is(i, w.TODAY) || line.is(i, w.TOMORROW)) return possessive(line, i + 1) ? null : inDays(i + 1, line.is(i, w.TODAY) ? 0 : 1);
  const ngay = line.is(i, w.NGAY);
  const hom = ngay ? i + 1 : i;
  if ((line.is(hom, w.HOM) || (!ngay && line.is(i, w.BUA))) && line.is(hom + 1, w.NAY)) return inDays(hom + 2, 0);
  if ((ngay || line.at(i)?.low === 'ngay') && line.is(i + 1, w.MAI)) return inDays(i + 2, 1);
  if (ngay && (line.is(i + 1, w.MOT) || line.is(i + 1, w.KIA))) return inDays(i + 2, 2);
  if (line.is(i, w.NAY)) {
    if (line.is(i + 1, w.MAI)) return unread(i + 2);
    const beside = before === 'clock' || (!line.bare && coreAt(line, i + 1) !== null);
    return line.first(i) || beside ? inDays(i + 1, 0) : null;
  }
  if (line.is(i, w.MOT)) return line.like(i - 1, w.NOT_MOT) ? null : inDays(i + 1, 2);
  return mai(line, i);
}

/** "mai": tomorrow, a flower, or somebody. */
function mai(line: Line, i: number): Found | null {
  if (!line.is(i, w.MAI)) return null;
  if (line.name(i)) return null;
  const capital = line.capital(i);
  // "Mai Anh", "Mai, Lan và Hương"
  if (capital && line.capital(line.mark(i + 1, ',&') || line.is(i + 1, w.LINK) ? i + 2 : i + 1)) return null;
  if (line.like(i - 1, w.MAI_THINGS) || (line.like(i + 1, w.AFTER_MAI) && !line.name(i + 1))) return null;
  if (line.like(i + 1, w.SOME_DAY)) return unread(i + 2);
  if (line.like(i - 1, w.PEOPLE)) return unread(i + 1);
  return inDays(i + 1, 1, { name: capital });
}

interface Weekday {
  /** 1 = Monday. */
  weekday: number;
  to: number;
  /** "T7", "cn": may also be July, a terminal, a branch. */
  short?: boolean;
}

function weekdayName(line: Line, i: number): Weekday | null {
  const typed = line.at(i);
  if (line.is(i, w.THU)) {
    // Without accents "Thu" is a name, and "thu 7 trieu" is money.
    if (line.bare && line.name(i)) return null;
    const digit = line.number(i + 1, 1);
    const value = digit ?? w.WEEKDAY_WORDS.findIndex((name) => line.is(i + 1, name)) + 2;
    if (value < 2 || value > 7 || line.stuck(i + 2) || (line.bare && digit !== null && line.is(i + 2, w.COLLECTED))) return null;
    return { weekday: value - 1, to: i + 2 };
  }
  // "3t7": three tons seven, or July
  if (typed?.joined && line.at(i - 1)!.kind === 'number') return null;
  if (typed?.low === 't' && line.joined(i + 1)) {
    const value = line.number(i + 1, 1);
    return value !== null && value >= 2 && value <= 7 && !line.stuck(i + 2) ? { weekday: value - 1, to: i + 2, short: true } : null;
  }
  const sunday = (line.is(i, w.CHU) || typed?.low === 'chu') && (line.is(i + 1, w.NHAT) || line.at(i + 1)?.low === 'nhat');
  if (sunday) return { weekday: 7, to: i + 2 };
  if (typed?.low === 'cn') return { weekday: 7, to: i + 1, short: true };
  const english = w.ENGLISH_WEEKDAYS.findIndex((name) => line.is(i, name));
  return english >= 0 && !possessive(line, i + 1) ? { weekday: english + 1, to: i + 1 } : null;
}

function weekday(line: Line, i: number, before: Before): Found | null {
  let start = i;
  let week: 'coming' | 'later' | 'this' | 'next' = 'coming';
  if (line.is(i, w.TUAN) && (line.is(i + 1, w.NEXT) || line.is(i + 1, w.THIS))) {
    week = line.is(i + 1, w.NEXT) ? 'next' : 'this';
    start = line.mark(i + 2, ',') ? i + 3 : i + 2;
  } else if (line.is(i, w.ENGLISH_NEXT) || line.is(i, w.ENGLISH_THIS)) {
    if (line.is(i, w.ENGLISH_NEXT)) week = 'next';
    start = i + 1;
  }
  const name = weekdayName(line, start);
  if (!name) return null;
  let { to } = name;
  if (line.is(start, w.THU) && line.is(start - 1, w.COUNTED) && !line.name(start - 1)) return null;
  // "buổi thứ 2" is the second one or Monday's.
  if (line.is(start, w.THU) && line.like(start - 1, w.MAYBE_COUNTED)) return unread(to);
  if (name.short && line.like(start - 1, w.NOT_SHORT_DAY)) return null;

  if (start === i) {
    const verb = line.is(to + 1, w.PLAN) || line.is(to + 1, w.DO);
    const ends = line.pause(to + 1) || coreAt(line, to + 1) !== null;
    if (line.is(to, w.THIS)) to += 1;
    else if (line.is(to, w.TUAN) && line.is(to + 1, w.OVER)) return unread(to + 2);
    else if (line.is(to, w.TUAN) && (line.is(to + 1, w.NEXT) || line.is(to + 1, w.THIS))) {
      week = line.is(to + 1, w.NEXT) ? 'next' : 'this';
      to += 2;
    } else if (line.is(to, w.COMING) || (line.bare && line.at(to)?.low === 'toi' && line.pause(to + 1))) {
      // "thứ 7 tới đi chơi", but "thứ 7 tới nhà Nam".
      week = 'later';
      if (verb || ends) to += 1;
      else week = 'coming';
    } else if (line.is(to, w.LATER) && (verb || line.pause(to + 1))) return unread(to + 1);
    else if (line.is(to, w.OVER)) {
      // "thứ 7 trước" is over; "thứ 7 trước 17h" is a limit, "thứ 7 qua nhà Nam" a visit.
      const limit = line.is(to, w.BEFORE) && coreAt(line, to + 1) !== null;
      const visit = line.at(to)?.low === 'qua' && !line.pause(to + 1);
      if (!limit && !visit) return unread(to + 1);
    }
  }
  if (isList(line, to)) return unread(to, { stop: true });
  if (name.short && !isShortDay(line, start, to, before, week)) {
    // "ngày 5 t7" is a day in July.
    return unread(to, { clouds: line.number(start - 1, 2) === null ? 'weekday' : 'both' });
  }
  return { to, day: { kind: 'weekday', weekday: name.weekday, week } };
}

/** Is "T7", "t7" or "cn" the day? In small letters only where it can hardly be anything else. */
function isShortDay(line: Line, start: number, to: number, before: Before, week: 'coming' | 'later' | 'this' | 'next'): boolean {
  // "T3/2027", "CN Hà Nội"
  if ((line.mark(to, '/') && line.joined(to)) || (line.at(start)!.low === 'cn' && line.capital(to))) return false;
  let next = line.mark(to, ',(') ? to + 1 : to;
  while (line.is(next, w.LEAD)) next++;
  if (before === 'clock' || before === 'part' || coreAt(line, next) || partAt(line, next)?.sure) return true;
  // "15 t7", "tiền nhà t7": the month.
  if (line.number(start - 1, 2) !== null && before !== 'dated') return false;
  if (line.like(start - 1, w.MONTHLY) || line.like(start - 2, w.MONTHLY)) return false;
  const dated = before === 'dated' || (line.number(to, 2) !== null && line.mark(to + 1, '/'));
  const last = line.last(line.is(to, w.PARTICLE) ? to + 1 : to);
  return line.capital(start) || line.first(start) || last || dated || week === 'this' || week === 'next';
}

/** "thứ 2,4,6", "T2-T6", "t3 t5", "thứ 7 hoặc chủ nhật". */
function isList(line: Line, k: number): boolean {
  if (weekdayName(line, k)) return true;
  const mark = line.mark(k, ',/&-–+');
  if (!mark && !line.is(k, w.LINK)) return false;
  if (weekdayName(line, k + 1)) return true;
  const next = line.number(k + 1, 1) ?? 0;
  if (!mark || next < 2 || next > 7) return false;
  return !line.is(k + 2, w.MEASURE) && !line.mark(k + 2, '/') && !coreAt(line, k + 1, true);
}

/** "cuối tuần" is its Saturday. */
function weekend(line: Line, i: number): Found | null {
  if (!line.is(i, w.CUOI) || !line.is(i + 1, w.TUAN)) return null;
  const to = i + 2;
  const saturday = (week: 'coming' | 'this' | 'next', end: number): Found => ({ to: end, day: { kind: 'weekday', weekday: 6, week } });
  if (line.is(to, w.THIS)) return saturday('this', to + 1);
  if (line.is(to, w.NEXT)) return saturday('next', to + 1);
  return line.is(to, w.OVER) && line.at(to)?.low !== 'qua' ? unread(to + 1) : saturday('coming', to);
}

/** "ngày 31/12", "31-12-2026", "ngày 31.12", "31 tháng 12", "ngày 5". */
function date(line: Line, i: number, before: Before): Found | null {
  const named = line.is(i, w.NGAY);
  const k = named ? i + 1 : i;
  const day = line.number(k, 2);
  if (day === null || day < 1 || day > 31 || (!named && line.glued(k))) return null;
  // "3 ngày 2 đêm"
  if (named && line.at(i - 1)?.kind === 'number' && line.is(k + 1, w.NIGHT)) return null;
  const found = slashDate(line, k, day, named, before) ?? monthWords(line, k, day, named) ?? (named ? dayOfMonth(line, k, day) : null);
  // Lunar dates are not worked out: "15/3 âm lịch", "giỗ ông 15/3". Without accents "8 gio" is an hour.
  const lunar = (n: number) => line.is(n, w.LUNAR_EVENT) && line.at(n - 1)?.kind !== 'number';
  if (found?.day && ([0, 1].some((n) => line.like(found.to + n, w.LUNAR)) || line.tokens.some((_, n) => lunar(n)))) return unread(found.to);
  return found;
}

const FRACTIONS = new Set(['1/2', '1/3', '2/3', '1/4', '3/4']);

function slashDate(line: Line, k: number, day: number, named: boolean, before: Before): Found | null {
  if (!line.tied(k + 1, '/-.')) return null;
  const slash = line.mark(k + 1, '/');
  const dot = line.mark(k + 1, '.');
  const month = line.number(k + 2, 2);
  let to = k + 3;
  // "12/2027" is a month.
  if (month === null) return slash && day <= 12 && yearAt(line, k + 2, 4) ? unread(to, { clouds: 'both' }) : null;
  const more = line.tied(to, dot ? '.' : '/-') && line.number(to + 1, 4) !== null;
  const year = more ? yearAt(line, to + 1, dot && !named ? 4 : 2) : null;
  // "31.12" alone may be a price: it needs "ngày" or the year.
  if (dot && !year && (!named || more || line.is(to, w.MEASURE))) return null;
  if (more && !year) {
    // "28-30/12" is a range; "090-12-34" is a phone number.
    const range = !slash && line.mark(to, '/') && month <= 31;
    return range ? unread(to + 2, { stop: true }) : null;
  }
  if (year) to += 2;
  if (line.mark(to, '%') || line.stuck(to) || coreAt(line, k + 2, true)) return null;

  const padded = line.at(k)!.raw[0] === '0' || line.at(k + 2)!.raw[0] === '0';
  const doubtful = !year && !padded && !named && (slash ? FRACTIONS.has(`${day}/${month}`) : day <= 12);
  const counted = doubtful ? line.is(to, w.MEASURE) || line.is(to, w.ANIMAL) : day <= month && line.is(to, w.DOSE);
  const rate = line.at(k - 1)?.low === 'le' && line.like(k - 2, w.RATE);
  if (!year && !named && (counted || rate || line.like(k - 1, w.NUMBER_OF))) return null;
  if (day === 24 && month === 7) return null;
  if (month < 1 || month > 12 || day > 31) return slash && month >= 1 && month <= 31 ? unread(to) : null;
  if (doubtful) {
    // "1/2" and "3-4" are dates only next to a time or a weekday.
    const limit = line.is(k - 1, w.DUE) || line.is(k - 1, w.BEFORE);
    const cued = before !== null || limit || coreAt(line, to) !== null || weekdayName(line, to) !== null;
    if (!cued) return line.first(k) ? unread(to) : null;
  }
  // "ngày 5-7": the 5th to the 7th, or the 5th of July.
  if (named && line.mark(k + 1, '-') && !year && day < month) return unread(to);
  // "kỳ 3/12", but "cuối kỳ 15/1"
  const piece = line.like(k - 1, w.PIECE) && !line.is(k - 2, w.EDGE);
  if (piece || (line.capital(to) && line.capital(to + 1))) return unread(to);
  if (line.mark(to, '-–') && line.number(to + 1, 2) !== null && line.mark(to + 2, '/-')) return unread(to + 1, { stop: true });
  return withYear(line, to, day, month, year?.year ?? null);
}

/** "2027", or "27" when two digits are allowed. */
function yearAt(line: Line, k: number, digits: 2 | 4): { year: number } | null {
  const raw = line.at(k)?.raw ?? '';
  const value = line.number(k, 4);
  if (value === null || (raw.length !== 4 && raw.length !== digits)) return null;
  if (raw.length === 4) return value >= 1900 && value < 2100 ? { year: value } : null;
  return { year: value < 80 ? 2000 + value : 1900 + value };
}

/** "31/12 năm nay", "31 tháng 12 năm 2027". */
function withYear(line: Line, to: number, day: number, month: number, year: number | null): Found {
  if (year === null && line.is(to, w.YEAR_WORD)) {
    const written = yearAt(line, to + 1, 4);
    if (written) return { to: to + 2, day: { kind: 'date', day, month, year: written.year } };
    if (line.is(to + 1, w.THIS)) return { to: to + 2, day: { kind: 'date', day, month, year } };
    if (line.is(to + 1, w.NEXT) || line.is(to + 1, w.OVER)) return unread(to + 2);
  }
  return { to, day: { kind: 'date', day, month, year } };
}

function monthWords(line: Line, k: number, day: number, named: boolean): Found | null {
  if (!line.is(k + 1, w.THANG)) return null;
  const month = line.number(k + 2, 2);
  if (month === null) {
    // "ngày 5 tháng sau"; without "ngày" it is five months later.
    if (!named) return null;
    if (line.is(k + 2, w.THIS)) return { to: k + 3, day: { kind: 'monthday', day, month: 'this' } };
    if (line.is(k + 2, w.NEXT)) return { to: k + 3, day: { kind: 'monthday', day, month: 'next' } };
    return unread(k + 3);
  }
  // "gói 3 tháng 12 buổi"
  const length = line.is(k + 3, w.DOSE) || line.stuck(k + 3) || (!named && line.like(k - 1, w.MONTHS_OF));
  if (month < 1 || month > 12 || length) return named ? unread(k + 3) : null;
  const slash = line.tied(k + 3, '/') ? yearAt(line, k + 4, 4) : null;
  return slash ? { to: k + 5, day: { kind: 'date', day, month, year: slash.year } } : withYear(line, k + 3, day, month, null);
}

/** "ngày 5": this month or the next. */
function dayOfMonth(line: Line, k: number, day: number): Found | null {
  const to = k + 1;
  // "ngày 2 lần", "mỗi ngày 5 …", "ngày 8h"
  if (line.like(to, w.DOSE) || line.stuck(to) || coreAt(line, k) || (line.bare && line.is(k - 2, w.TAKEN))) return null;
  if (line.like(k - 2, w.ONE) || line.like(k - 2, w.REPEAT) || line.like(k - 2, w.HANG)) return null;
  if (line.like(to, w.FEAST)) return unread(to + 1);
  // "Ngày 1: ngực" is the first day of a plan as often as the first of the month.
  if (line.like(to, w.BELONGING) || (line.first(k - 1) && line.mark(to, ':'))) return unread(to);
  const linked = (line.mark(to, ',/&-–+') || line.is(to, w.LINK)) && line.number(to + 1, 2) !== null;
  if (linked && !line.is(to + 2, w.MEASURE) && !coreAt(line, to + 1, true)) return unread(to + 2, { stop: true });
  // "ngày 2,5 lít nước"
  if (line.tied(to, '.,')) return null;
  return { to, day: { kind: 'monthday', day, month: 'coming' } };
}

const monthName = (line: Line, i: number): number => w.ENGLISH_MONTHS.findIndex((name) => line.is(i, name)) + 1;

/** "dec 31", "31 dec", "december 31st, 2027". */
function englishDate(line: Line, i: number): Found | null {
  const first = monthName(line, i);
  const k = first > 0 ? i + 1 : i;
  const day = line.number(k, 2);
  if (day === null || day < 1 || day > 31 || line.glued(k)) return null;
  let to = k + 1;
  const ordinal = line.is(to, w.ORDINAL) && line.joined(to);
  if (ordinal) to += 1;
  let month = first;
  if (month === 0) {
    if (line.is(to, w.OF)) to += 1;
    month = monthName(line, to);
    if (month === 0) return ordinal ? unread(k + 2) : null;
    to += 1;
  } else if (!ordinal && (coreAt(line, k) || line.is(to, w.MEASURE))) return null;
  const comma = line.mark(to, ',') ? to + 1 : to;
  const year = yearAt(line, comma, 4);
  if (year) to = comma + 1;
  // Without accents "may" is a word ("5 máy"), and "sep" is the boss.
  if (!ordinal && !year && (month === 5 || (month === 9 && line.like(i - 1, w.WITH)))) return null;
  return { to, day: { kind: 'date', day, month, year: year?.year ?? null } };
}

// ---------------------------------------------------------------------------------------------------
// Around the day
// ---------------------------------------------------------------------------------------------------

const isYearly = (line: Line): boolean =>
  line.tokens.some((_, i) => line.is(i, w.BIRTHDAY) || w.YEARLY_PAIRS.some(([a, b]) => line.is(i, a) && line.is(i + 1, b)));

/** What the words before a day make of it. */
function placed(line: Line, from: number, found: Found): DayHit {
  // "sinh nhật mẹ 20/11" is always the next one.
  const day = found.day?.kind === 'date' && isYearly(line) ? { ...found.day, yearly: true } : found.day;
  const hit: DayHit = { from, ...found, day };
  if (!found.day) return hit;
  let p = from - 1;
  while (line.is(p, w.LEAD)) p--;
  const said = (list: Words, reach: number, fits = (_: number) => true) => {
    for (let k = p; k > p - reach && line.at(k)?.kind === 'word'; k--) if (line.like(k, list) && fits(k)) return true;
    return false;
  };
  // "nghỉ đến thứ 2", "hoãn họp thứ 5", "chuyển lịch thứ 5", "chuyển nhà sang thứ 5"
  const over = line.is(p, w.OVER_TO) || line.at(from)?.low === 'sang';
  const moved = said(w.MOVE, 6, (k) => over || line.is(k + 1, w.SCHEDULE));
  if (line.like(p, w.UNTIL) || said(w.POSTPONE, 5) || moved) return { ...hit, day: null, stop: true };
  const forIt = line.bare && line.at(p)?.low === 'cho' && !line.is(p - 1, w.GO);
  if (forIt || line.is(p, w.OVER_TO) || line.like(p, w.NOT_THAT_DAY)) return { ...hit, day: null };
  return line.is(p, w.BEFORE) || line.is(p, w.WHOLE) || line.like(p, w.DUE) ? { ...hit, keep: true } : hit;
}

// ---------------------------------------------------------------------------------------------------
// Words about days that are not read
// ---------------------------------------------------------------------------------------------------

function vague(line: Line, i: number, before: Before): Found | null {
  const token = line.at(i);
  if (token?.kind === 'word') return vagueWords(line, i, before);
  if (token?.kind !== 'number' || line.glued(i)) return null;
  // "3 ngày trước", "2 tuần sau"
  if (line.is(i + 1, w.SPAN) && (line.is(i + 2, w.LATER) || line.is(i + 2, w.BEFORE) || line.is(i + 2, w.LASTED))) return unread(i + 3);
  const next = line.number(i + 2, 4);
  if (next === null || !line.joined(i + 1) || !line.joined(i + 2)) return null;
  // "2-4-6", "3-5-7": days of the week
  const [a, b, c] = [i, i + 2, i + 4].map((k) => line.number(k, 1) ?? 0) as [number, number, number];
  const rising = 1 < a && a < b && b < c && c < 8;
  if (rising && line.mark(i + 1, '-') && line.tied(i + 3, '-')) return unread(i + 5, { stop: true });
  // "2026-12-31", "sale 12.12"
  if (line.mark(i + 1, '-/') && yearAt(line, i, 4)) return unread(line.joined(i + 3) && line.joined(i + 4) ? i + 5 : i + 3);
  const day = line.number(i, 2) ?? 0;
  const dotted = line.mark(i + 1, '.') && line.at(i + 2)!.raw.length === 2 && next >= 1 && next <= 12 && day >= 1 && day <= 31;
  return dotted && !line.is(i + 3, w.MEASURE) && !line.joined(i + 3) ? unread(i + 3) : null;
}

function vagueWords(line: Line, i: number, before: Before): Found | null {
  const low = line.at(i)!.low;
  const over = (k: number) => line.is(k, w.NEXT) || line.is(k, w.THIS) || line.is(k, w.OVER);
  /** A week leaves "ngày 5" clear, a longer period makes a weekday doubtful too. */
  const clouds = (k: number) => (line.is(k, w.TUAN) ? 'weekday' : 'both');
  // "tuần sau", "tháng này"; in "goi Nam sau 17h" a person
  if (line.is(i, w.PERIOD) && !(line.bare && line.name(i))) {
    if (over(i + 1)) return unread(i + 2, { clouds: clouds(i) });
    const month = line.is(i, w.THANG) ? line.number(i + 1, 2) : null;
    if (month !== null && month >= 1 && month <= 12 && !line.is(i + 2, w.MEASURE)) return unread(i + 2, { clouds: 'monthday' });
  }
  if ((line.is(i, w.EDGE) || line.is(i, w.SANG)) && line.is(i + 1, w.PERIOD)) {
    // "thứ 2 đầu tuần" is still that Monday.
    if (over(i + 2)) return unread(i + 3, { clouds: clouds(i + 1) });
    return line.is(i + 1, w.TUAN) && line.is(i, w.EDGE) ? unread(i + 2) : unread(i + 2, { clouds: clouds(i + 1) });
  }
  const english = [w.ENGLISH_NEXT, w.ENGLISH_THIS, w.ENGLISH_LAST].some((list) => line.is(i, list));
  if (english && line.is(i + 1, w.ENGLISH_PERIOD)) return unread(i + 2, { clouds: 'both' });
  // "3 ngày nữa", "sau 3 ngày", "in 3 days"
  if (line.is(i, w.NUA) && line.is(i - 1, w.SPAN)) return unread(i + 1);
  const within = line.is(i, w.WITHIN) && (line.number(i + 1, 3) !== null || line.is(i + 1, w.SOME)) && line.is(i + 2, w.SPAN);
  if (within && !line.like(i + 3, w.NUA)) return unread(i + 3);
  // "hôm nào", "ngày trước", "bữa kia"
  if (line.is(i, w.HOM)) return unread(line.is(i + 1, w.OTHER_DAY) || line.is(i + 1, w.KIA) ? i + 2 : i + 1);
  if ((line.is(i, w.NGAY) || line.is(i, w.BUA)) && (line.is(i + 1, w.OTHER_DAY) || line.is(i + 1, w.KIA))) return unread(i + 2);
  // "mỗi ngày", "mỗi 2 ngày", "hàng tuần"; "giao hàng ngày mai" is goods
  const repeats = line.is(i + 1, w.PERIOD) || line.is(i + 1, w.ENGLISH_PERIOD) ? ({ clouds: 'both' } as const) : undefined;
  if (line.is(i, w.REPEAT) && line.is(i + 1, w.REPEATED)) {
    // "mỗi sáng thứ 2"
    const day = named(line, i + 1, null);
    return unread(Math.max(i + 2, day?.to ?? 0), { ...repeats, stop: day?.stop });
  }
  if (line.is(i, w.REPEAT) && line.number(i + 1, 2) !== null && line.is(i + 2, w.SPAN)) return unread(i + 3);
  const each = line.is(i, w.HANG) && [w.NGAY, w.PERIOD, w.NIGHT].some((list) => line.is(i + 1, list));
  if (each && !over(i + 2) && !named(line, i + 1, null)) return unread(i + 2, repeats);
  if (line.is(i, w.ALWAYS) || line.is(i, w.FEAST)) return unread(i + 1);
  if (line.is(i, w.LUNAR_DAY)) {
    if (line.number(i + 1, 2) !== null) return unread(i + 2);
    if (!line.bare) return unread(i + 1);
  }
  if (w.FEAST_PAIRS.some(([a, b]) => line.is(i, a) && line.is(i + 1, b))) return unread(i + 2);
  // T8 to T12 are months, "Th2" is Monday or February.
  const number = (line.joined(i + 1) && line.number(i + 1, 2)) || 0;
  if ((low === 't' || low === 'th') && number >= 1 && number <= 12) {
    return line.like(i - 1, w.NOT_SHORT_DAY) ? null : unread(i + 2, { clouds: 'monthday' });
  }
  const beside = before === 'clock' || coreAt(line, i + 1) !== null;
  if (beside && line.is(i, w.SHORT_WEEKDAYS)) return unread(i + 1);
  // "mot 8h di kham": "mốt" or "một"
  if (line.is(i, w.PLAIN_MOT) && (beside || (line.first(i) && (line.is(i + 1, w.PLAN) || line.is(i + 1, w.DO))))) return unread(i + 1);
  const month = monthName(line, i);
  return month > 0 && month !== 5 && !(month === 9 && line.like(i - 1, w.WITH)) ? unread(i + 1, { clouds: 'monthday' }) : null;
}
