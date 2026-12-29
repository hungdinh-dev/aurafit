/**
 * A typed line as words, numbers and marks (NOT-01). One pass over the characters, and no regular
 * expression that could go back and try again, so a strange line costs no more than its length.
 */

/** Longest title; the same limit as the check on `notes.title`. */
export const NOTE_TITLE_MAX = 300;

/** At most `max` characters, without leaving half an emoji behind. */
function cutText(text: string, max: number): string {
  if (text.length <= max) return text;
  const last = text.charCodeAt(max - 1);
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? max - 1 : max);
}

/**
 * One tidy line. iOS can hand over accents as separate marks (NFD): NFC joins them again, the letters
 * stay the user's. Control and invisible characters become a space; the joiner inside an emoji stays.
 */
export function cleanLine(text: string, max = NOTE_TITLE_MAX): string {
  const line = text
    .normalize('NFC')
    .replace(/[\u0000-\u0020\u007f-\u00a0\u1680\u2000-\u200c\u200e\u200f\u2028-\u202f\u205f-\u2064\u2066-\u2069\u3000\ufeff]+/g, ' ')
    .trim();
  return cutText(line, max).trimEnd();
}

/** Lower case without accents (đ → d). */
function fold(word: string): string {
  return word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd');
}

export interface Token {
  kind: 'word' | 'number' | 'mark';
  /** As typed. */
  raw: string;
  low: string;
  start: number;
  end: number;
  /** Nothing stands between this token and the one before it. */
  joined: boolean;
}

/** Words to look for: as they are written, and as they are typed in a line without accents. */
export interface Words {
  exact: ReadonlySet<string>;
  plain: ReadonlySet<string>;
}

/** `plain` left out: every word of the list, without its accents. */
export function words(exact: string, plain?: string): Words {
  const list = exact.split(' ');
  return { exact: new Set(list), plain: new Set(plain === undefined ? list.map(fold) : plain.split(' ')) };
}

/** Without accents these are more often other words. */
export function except({ exact, plain }: Words, others: string): Words {
  const out = others.split(' ');
  return { exact, plain: new Set([...plain].filter((word) => !out.includes(word))) };
}

/** Not words of their own: in any line they are only missing their accents. */
const MISSING_ACCENTS = new Set(['chieu', 'trua', 'toi', 'dem', 'cuoi', 'hom', 'gio', 'ruoi']);

const isDigit = (c: string) => c >= '0' && c <= '9';
/** A letter of an alphabet with capitals, or an accent that found no letter to join. */
const isLetter = (c: string) => c.toLowerCase() !== c.toUpperCase() || (c >= '\u0300' && c <= '\u036f');

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  const add = (kind: Token['kind'], start: number, end: number) => {
    const raw = text.slice(start, end);
    tokens.push({ kind, raw, low: raw.toLowerCase(), start, end, joined: start > 0 && text[start - 1] !== ' ' });
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (c === ' ') {
      i++;
      continue;
    }
    const start = i;
    if (start === 0 || text[start - 1] === ' ') {
      const space = text.indexOf(' ', start);
      const end = space < 0 ? text.length : space;
      if (isAddress(text.slice(start, end))) {
        add('mark', start, end);
        i = end;
        continue;
      }
    }
    if (isDigit(c)) {
      while (i < text.length && isDigit(text[i]!)) i++;
      add('number', start, i);
    } else if (isLetter(c)) {
      while (i < text.length && isLetter(text[i]!)) i++;
      add('word', start, i);
    } else {
      i += text.codePointAt(i)! > 0xffff ? 2 : 1;
      add('mark', start, i);
    }
  }
  return tokens;
}

/** A link or an e-mail address: the numbers in it are nobody's date. */
function isAddress(chunk: string): boolean {
  const at = chunk.indexOf('@');
  return chunk.includes('://') || chunk.startsWith('www.') || (at > 0 && chunk.indexOf('.', at) > at + 1);
}

/** The tokens of a line and the questions the grammar asks about them. Outside the line every answer is no. */
export interface Line {
  text: string;
  tokens: readonly Token[];
  /** Typed without a single accent: words are compared without them. */
  bare: boolean;
  at(i: number): Token | undefined;
  /** Token `i` is this word, with its accents unless the whole line has none. */
  is(i: number, list: Words): boolean;
  /** The same for words that hold us back: a missing accent is forgiven in any line. */
  like(i: number, list: Words): boolean;
  /** Token `i` is one of these characters. */
  mark(i: number, chars: string): boolean;
  /** The value of a number of at most `digits` digits. */
  number(i: number, digits: number): number | null;
  joined(i: number): boolean;
  /** A word or a number stuck to the token before it: the "a" of "T2a". */
  stuck(i: number): boolean;
  /** The number at `i` is a piece of something longer: "x8", "0.8", "12/8". */
  glued(i: number): boolean;
  /** One of these characters at `i` ties a number to what stands before it: the "/12" of "31/12". */
  tied(i: number, chars: string): boolean;
  /** Starts with a capital, in a line that is not all capitals. */
  capital(i: number): boolean;
  /** A capital inside the line: somebody, or a place. */
  name(i: number): boolean;
  /** No word or number comes before `i`. */
  first(i: number): boolean;
  /** No word or number comes from `i` on. */
  last(i: number): boolean;
  /** The line ends at `i`, or a mark follows. */
  pause(i: number): boolean;
}

export function readLine(text: string): Line {
  const tokens = tokenize(text);
  const all = tokens.filter((t) => t.kind === 'word');
  const bare = all.every((t) => fold(t.raw) === t.low);
  const caps = all.every((t) => t.raw === t.raw.toUpperCase());
  const start = tokens.findIndex((t) => t.kind !== 'mark');
  const end = tokens.reduce((last, t, i) => (t.kind === 'mark' ? last : i), -1);
  const at = (i: number): Token | undefined => tokens[i];
  const mark = (i: number, chars: string): boolean => {
    const t = at(i);
    return t?.kind === 'mark' && chars.includes(t.raw);
  };
  const joined = (i: number): boolean => at(i)?.joined ?? false;
  const capital = (i: number): boolean => {
    const t = at(i);
    return !caps && t?.kind === 'word' && t.raw[0] !== t.low[0];
  };
  return {
    text,
    tokens,
    bare,
    at,
    is: (i, list) => {
      const t = at(i);
      if (t?.kind !== 'word') return false;
      return (!bare && list.exact.has(t.low)) || ((bare || MISSING_ACCENTS.has(t.low)) && list.plain.has(t.low));
    },
    like: (i, list) => {
      const t = at(i);
      return t?.kind === 'word' && ((!bare && list.exact.has(t.low)) || list.plain.has(t.low));
    },
    mark,
    number: (i, digits) => {
      const t = at(i);
      return t?.kind === 'number' && t.raw.length <= digits ? Number(t.raw) : null;
    },
    joined,
    stuck: (i) => joined(i) && at(i)!.kind !== 'mark',
    tied: (i, chars) => mark(i, chars) && joined(i) && joined(i + 1) && at(i + 1)!.kind === 'number',
    glued: (i) => {
      const before = at(i - 1);
      if (!at(i)?.joined || !before) return false;
      if (before.kind !== 'mark') return true;
      return '#$+'.includes(before.raw) || ('.,/-:'.includes(before.raw) && before.joined && at(i - 2)?.kind === 'number');
    },
    capital,
    name: (i) => capital(i) && i > start,
    first: (i) => i <= start,
    last: (i) => i > end,
    pause: (i) => (at(i)?.kind ?? 'mark') === 'mark',
  };
}
