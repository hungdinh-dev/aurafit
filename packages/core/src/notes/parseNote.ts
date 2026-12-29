/**
 * Reads the day and the hour out of a typed line (NOT-01): "8h mai đi chợ" → tomorrow, 08:00, "đi chợ".
 *
 * A wrong date is worse than a missed one, so words that can be read in two ways stay in the title: two
 * days or two hours in one line cancel each other, a part of the day never becomes an hour, and next to
 * a day we do not read ("tuần sau") no other day is guessed. Only the half of the day is filled in, as
 * people leave it out: "3h họp" is the afternoon, "7h đi nhậu" typed at noon is tonight. The grammar is
 * our own rule.
 */
import { addDays, MINUTES_PER_DAY, type LocalDate } from '../time/dates';
import { clockAt, minuteOf, partAt, type ClockHit, type Part, type PartHit } from './clock';
import { agreedDate, beforeOf, dayAt, isClouded, isCountedNight, type Before, type DayHit } from './day';
import { momentAt } from './moment';
import { cleanLine, readLine, type Line, type Token, type Words } from './text';
import * as w from './words';

/** From one to four, "3h" without a word like "chiều" is hardly ever the night it says: the afternoon. */
const FIRST_PLAIN_HOUR = 5;
/** An hour that has passed today is meant for tonight, up to this one. "9h họp" is as often tomorrow's. */
const LAST_TONIGHT_HOUR = 8;
const HALF_DAY_MIN = 12 * 60;

export interface ParsedNote {
  title: string;
  date: LocalDate | null;
  /** Minutes after midnight. Never without a date. */
  timeMin: number | null;
  /** The words that were read, as typed, for the chip. Null for a day that was only implied. */
  dateText: string | null;
  timeText: string | null;
}

export function parseNote(text: string, now: { today: LocalDate; nowMin: number }): ParsedNote {
  const line = readLine(cleanLine(text));
  const { days, time, date, timeMin } = settle(line, scan(line), now);
  const typed = (hit: Hit) => line.text.slice(line.at(hit.from)!.start, line.at(hit.to - 1)!.end);
  return {
    title: titleWithout(line, time ? [...days, time] : days.map((hit) => withoutPart(line, hit))),
    date,
    timeMin,
    dateText: days.length > 0 ? days.map(typed).join(' ') : null,
    timeText: time && typed(time),
  };
}

/** Words that were read. */
interface Hit {
  from: number;
  to: number;
  /** They stay in the title all the same. */
  keep?: boolean;
  /** The words before them that leave with them. */
  lead?: Words;
  part?: Part | null;
  /** Of the words that were read, these stay in the title. */
  stays?: { from: number; to: number };
}

interface Seen {
  days: DayHit[];
  clocks: ClockHit[];
  /** "15 phút nữa" */
  moments: (Hit & { minutes: number })[];
  /** Parts of the day that belong to no day and no hour. */
  parts: (PartHit & { from: number })[];
}

function scan(line: Line): Seen {
  const seen: Seen = { days: [], clocks: [], moments: [], parts: [] };
  let before: Before = null;
  const after = (k: number) => {
    const hit = dayAt(line, line.is(k, w.LEAD) || line.mark(k, ',(') ? k + 1 : k, 'clock');
    return hit && (hit.part ? 'part' : 'day');
  };
  let i = 0;
  while (i < line.tokens.length) {
    const moment = momentAt(line, i, before !== null);
    const words = moment && { from: i, to: moment.to, lead: w.STILL };
    if (words && moment.unit === 'minutes') {
      seen.moments.push({ ...words, minutes: moment.count });
      before = null;
      i = moment.to;
      continue;
    }
    const day: DayHit | null = words ? { ...words, day: { kind: 'offset', days: moment!.count } } : dayAt(line, i, before);
    if (day) {
      seen.days.push(day);
      before = beforeOf(day);
      i = day.to;
      continue;
    }
    const clock = clockAt(line, i, { before: before === 'day' || before === 'dated' || before === 'weekday', after });
    if (clock !== null) {
      if (typeof clock !== 'number') seen.clocks.push(clock);
      before = typeof clock === 'number' ? null : 'clock';
      i = typeof clock === 'number' ? clock : clock.to;
      continue;
    }
    const part = partAt(line, i);
    if (part && !isCountedNight(line, i, before)) seen.parts.push({ from: i, ...part });
    if (part) before = 'part';
    else if (!line.is(i, w.LEAD) && !line.mark(i, ',(-–:')) before = null;
    i = part ? part.to : i + 1;
  }
  return seen;
}

interface Settled {
  /** The words that were read. */
  days: DayHit[];
  time: Hit | null;
  date: LocalDate | null;
  timeMin: number | null;
}

function settle(line: Line, seen: Seen, now: { today: LocalDate; nowMin: number }): Settled {
  const nothing: Settled = { days: [], time: null, date: null, timeMin: null };
  if (seen.days.some((hit) => hit.stop)) return nothing;
  // "Mai sinh nhật thứ 7": with another day in the line, Mai is somebody.
  const days = seen.days.filter((hit) => hit.day && !isClouded(hit, seen.days) && !(hit.name && seen.days.length > 1));
  const [moment] = seen.moments;
  if (moment) {
    // It is a day and an hour in one: another day or another hour contradicts it.
    const at = now.nowMin + moment.minutes;
    const date = addDays(now.today, Math.floor(at / MINUTES_PER_DAY));
    const agrees = seen.clocks.length === 0 && seen.moments.every((other) => other.minutes === moment.minutes);
    if (!agrees || (days.length > 0 && agreedDate(days, now, null, false) !== date)) return nothing;
    return { days, time: moment, date, timeMin: at % MINUTES_PER_DAY };
  }
  const clock = onlyClock(seen.clocks);
  const said = [clock?.part, ...days.map((hit) => hit.part)].filter((part): part is Part => part !== undefined && part !== null);
  const read = clock && minuteFor(line, clock, days, said, seen.parts);
  let minute = read?.minute ?? null;

  let date: LocalDate | null;
  if (days.length === 0) {
    if (minute === null || seen.days.length > 0) return nothing;
    // "8h-10h họp" keeps its words, so the reminder keeps the hour they say.
    const shifts = !read!.certain && !clock!.keep && minute < (LAST_TONIGHT_HOUR + 1) * 60 && !isOfTheMorning(line);
    if (shifts) minute = tonight(minute, now) ?? minute;
    date = addDays(now.today, minute >= now.nowMin ? 0 : 1);
  } else {
    date = agreedDate(days, now, minute, clock !== null && minute === null);
    if (date === null) return nothing;
    if (minute !== null && minute < now.nowMin && date === now.today) {
      // "2h đêm nay" is still to come, and "hôm nay 8h" in the afternoon can only be tonight.
      if (isSmallHour(minute, said)) date = addDays(date, 1);
      else if (!read!.certain) minute = tonight(minute, now);
    } else if (minute !== null && isSmallHour(minute, said) && date !== now.today) {
      // "2h đêm mai": the night before it, or after?
      minute = null;
    }
  }
  if (minute !== null && minute >= MINUTES_PER_DAY) {
    minute -= MINUTES_PER_DAY;
    date = addDays(date, 1);
  }
  return { days, time: minute === null ? null : clock, date, timeMin: minute };
}

const isSmallHour = (minute: number, said: readonly Part[]): boolean => said.includes('night') && minute < FIRST_PLAIN_HOUR * 60;

/** "5h dậy chạy", "7h đưa con đi học": tomorrow's, not tonight's. "7h đi học đàn" can be tonight. */
const isOfTheMorning = (line: Line): boolean =>
  line.tokens.some(
    (_, i) =>
      line.like(i, w.WAKE) ||
      w.MORNING_PAIRS.some(([a, b]) => line.is(i, a) && line.is(i + 1, b)) ||
      (w.TO_SCHOOL.some(([a, b]) => line.is(i, a) && line.is(i + 1, b)) && line.pause(i + 2)),
  );

/** A morning hour that is over, twelve hours later; null when it is not over, or that has passed as well. */
function tonight(minute: number, { nowMin }: { nowMin: number }): number | null {
  const later = minute + HALF_DAY_MIN;
  return minute < nowMin && later >= nowMin && later < MINUTES_PER_DAY ? later : null;
}

/** Two different hours in a line: neither is the one of the note. */
function onlyClock(clocks: readonly ClockHit[]): ClockHit | null {
  const [first] = clocks;
  if (!first) return null;
  const at = ({ time, part }: ClockHit) => time && `${time.hour}:${time.minute} ${part}`;
  return clocks.every((other) => at(other) === at(first)) ? first : { ...first, time: null };
}

/** The minute of the day (24:00 and later: the night after it); null when the line leaves it open. */
function minuteFor(
  line: Line,
  clock: ClockHit,
  days: readonly DayHit[],
  said: readonly Part[],
  loose: Seen['parts'],
): { minute: number; certain: boolean } | null {
  const { time } = clock;
  if (!time) return null;
  if (said.length > 0) {
    const minutes = said.map((part) => minuteOf(time, part));
    const [minute] = minutes;
    return minute !== undefined && minute !== null && minutes.every((m) => m === minute) ? { minute, certain: true } : null;
  }
  const plain = time.hour * 60 + time.minute;
  if (clock.certain) return { minute: plain, certain: true };
  for (const { from, to, part, sure } of loose) {
    const meal = line.like(from - 1, w.MEAL) && !line.like(from - 2, w.FOOD_FOR) && to - clock.to <= 4;
    if (!sure && !meal) {
      // "toi hop 8h", "mai toi hop 8h": "tối họp" or "tôi họp".
      const leads = line.first(from) || (from < clock.from && days.some((day) => day.to === from));
      if (leads && line.like(from, w.PLAIN_PART)) return null;
      continue;
    }
    const minute = minuteOf(time, part);
    if (meal || line.first(from)) return minute === null ? null : { minute, certain: true };
    if (minute !== plain) return null;
  }
  if (time.hour >= FIRST_PLAIN_HOUR) return { minute: plain, certain: false };
  // "3h họp", "mai 2h", "lúc 4h". In "dọn nhà 2h" and "2h học" it may be how long that takes.
  const lasts = [0, 1].some((n) => line.like(clock.to + n, w.MEASURED_IN_HOURS));
  return clock.placed && !lasts ? { minute: plain + HALF_DAY_MIN, certain: false } : null;
}

// ---------------------------------------------------------------------------------------------------
// The title
// ---------------------------------------------------------------------------------------------------

const SEPARATORS = ' ,;:.-–—|/~·•';
const PAIRS = ['()', '[]', '{}', '""', '“”'];

/** Without an hour "tối nay giặt đồ" is today, and "tối" says more than that: it stays, only "nay" leaves. */
function withoutPart(line: Line, hit: Hit): Hit {
  if (!hit.part || hit.keep) return hit;
  for (let i = hit.from; i < hit.to; i++) {
    if (!line.is(i, w.VIETNAMESE_PART)) continue;
    const from = line.is(i - 1, w.BUOI) || line.is(i - 1, w.HALF) ? i - 1 : i;
    return { ...hit, stays: { from, to: i + 1 } };
  }
  return hit;
}

/** The line without the words that were read, tidied only where they stood. Nothing left: the whole line. */
function titleWithout(line: Line, hits: readonly Hit[]): string {
  const { text, tokens } = line;
  const gone = new Set<number>();
  const stays = new Set<number>();
  for (const { from, to, keep, stays: part, lead = w.LEAD } of hits) {
    if (keep) continue;
    let start = from;
    while (line.is(start - 1, lead) || line.mark(start - 1, '@~')) start--;
    for (let i = start; i < to; i++) (part && i >= part.from && i < part.to ? stays : gone).add(i);
  }
  if (gone.size === 0) return text;
  // "Mai là sinh nhật mẹ" → "sinh nhật mẹ"
  const head = tokens.findIndex((_, i) => !gone.has(i));
  if (head > 0 && line.is(head, w.COPULA)) gone.add(head);
  if (!tokens.some((token, i) => !gone.has(i) && !stays.has(i) && saysSomething(token))) return text;

  // The kept text in runs; an empty one stands for the edge of a line that starts or ends with a gap.
  const runs: string[] = gone.has(0) ? [''] : [];
  for (let i = 0; i < tokens.length; i++) {
    if (gone.has(i)) continue;
    const { start } = tokens[i]!;
    const isPart = stays.has(i);
    // "gọi mẹ tối nay" → "gọi mẹ buổi tối": "gọi mẹ tối" sounds cut off.
    const buoi = isPart && line.is(i, w.TAKES_BUOI) && runs.some((run) => run !== '') ? (line.bare ? 'buoi ' : 'buổi ') : '';
    while (i + 1 < tokens.length && !gone.has(i + 1) && stays.has(i + 1) === isPart) i++;
    runs.push(buoi + text.slice(start, tokens[i]!.end));
  }
  if (gone.has(tokens.length - 1)) runs.push('');
  return runs.reduce(join);
}

/** A word, a number, a link or an emoji. */
const saysSomething = ({ kind, raw }: Token): boolean => kind !== 'mark' || raw.length > 2 || raw.codePointAt(0)! >= 0x2600;

/** Closes the gap between two runs: of the separators on its two sides one stays, empty brackets go. */
function join(left: string, right: string): string {
  let a = left.length;
  let b = 0;
  let before = '';
  let after = '';
  const strip = () => {
    for (; a > 0 && SEPARATORS.includes(left[a - 1]!); a--) before = left[a - 1]!.trim() || before;
    for (; b < right.length && SEPARATORS.includes(right[b]!); b++) after ||= right[b]!.trim();
  };
  strip();
  while (a > 0 && b < right.length && PAIRS.includes(left[a - 1]! + right[b]!)) {
    a--;
    b++;
    strip();
  }
  const start = left.slice(0, a);
  const end = right.slice(b);
  if (!start || !end || '([{“'.includes(start[a - 1]!) || ')]}”!?…%'.includes(end[0]!)) return start + end;
  // "khám: 9h thứ 5, phòng 2" → "khám: phòng 2"
  const separator = before && before !== ',' ? before : after || before;
  return start + (separator && !',;:.'.includes(separator) ? ' ' : '') + separator + ' ' + end;
}
