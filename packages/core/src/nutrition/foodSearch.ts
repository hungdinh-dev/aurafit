/**
 * Food search for manual logging: diacritic-insensitive ("pho bo" finds "Phở bò", "ca phe" finds
 * "Cà phê sữa đá"), Vietnamese and English names, ranked
 *
 *   name prefix  >  word prefix  >  substring  >  alias / other-language name
 *
 * and, within a rank, shorter (more generic) names first. Generic over any list (built-in foods,
 * the user's saved foods, recently eaten items) through a `fields` accessor.
 */
import { FOOD_DB, type BuiltinFood, type FoodCategory } from './foodDb';

/** Lower-case, no Vietnamese diacritics (đ → d), punctuation → single spaces. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9½]+/g, ' ')
    .trim();
}

export interface SearchFields {
  /** Primary names (display language first). */
  names: readonly string[];
  /** Secondary names: the other language's name, regional words, brands. */
  aliases?: readonly string[];
}

/** A folded text: whole, words and without spaces. Also the prepared query. */
export interface FoodQuery {
  text: string;
  words: readonly string[];
  compact: string;
}

// Folding is the costly part of a search and names repeat on every keystroke: memoise them.
const foldCache = new Map<string, FoodQuery>();

function fold(s: string): FoodQuery {
  const hit = foldCache.get(s);
  if (hit) return hit;
  const text = foldText(s);
  const out: FoodQuery = { text, words: text ? text.split(' ') : [], compact: text.replace(/ /g, '') };
  if (foldCache.size > 5000) foldCache.clear();
  foldCache.set(s, out);
  return out;
}

export function prepareQuery(query: string): FoodQuery | null {
  const q = fold(query);
  return q.text ? q : null;
}

/**
 * Rank of one text for the query (lower = better), or null when it does not match:
 * 0 exact · 1 prefix · 2 word prefix · 3 every query word starts a word · 4 substring ·
 * 5 substring ignoring spaces ("phobo").
 */
function textRank(q: FoodQuery, t: FoodQuery): number | null {
  if (!t.text) return null;
  if (t.text === q.text) return 0;
  if (t.text.startsWith(q.text)) return 1;
  if (` ${t.text}`.includes(` ${q.text}`)) return 2;
  if (q.words.length > 1 && q.words.every((w) => t.words.some((x) => x.startsWith(w)))) return 3;
  if (t.text.includes(q.text)) return 4;
  if (q.compact.length >= 3 && t.compact.includes(q.compact)) return 5;
  return null;
}

/** Offset added to alias matches so any name match ranks first. */
export const ALIAS_RANK = 10;

/**
 * Best rank of an item: its first name as is, later names +0.5 (other language), aliases
 * `ALIAS_RANK` + their text rank. null = no match.
 */
export function matchRank(q: FoodQuery, fields: SearchFields): number | null {
  let best = Infinity;
  fields.names.forEach((n, i) => {
    const r = textRank(q, fold(n));
    if (r != null) best = Math.min(best, r + (i > 0 ? 0.5 : 0));
  });
  // Alias ranks start at ALIAS_RANK, so they only matter when no name matched.
  if (best === Infinity) {
    for (const a of fields.aliases ?? []) {
      const r = textRank(q, fold(a));
      if (r != null) best = Math.min(best, ALIAS_RANK + r);
    }
  }
  return best === Infinity ? null : best;
}

export interface SearchOptions {
  /** Maximum results (default 30). */
  limit?: number;
}

/**
 * Items matching `query`, best first (rank, then shorter first name, then list order). An empty
 * query returns no results.
 */
export function searchFoods<T>(
  query: string,
  items: readonly T[],
  fields: (item: T) => SearchFields,
  options: SearchOptions = {},
): T[] {
  const q = prepareQuery(query);
  if (!q) return [];
  const hits: { item: T; rank: number; len: number; index: number }[] = [];
  items.forEach((item, index) => {
    const f = fields(item);
    const rank = matchRank(q, f);
    if (rank != null) hits.push({ item, rank, len: f.names[0]?.length ?? 0, index });
  });
  hits.sort((a, b) => a.rank - b.rank || a.len - b.len || a.index - b.index);
  return hits.slice(0, options.limit ?? 30).map((h) => h.item);
}

/** Search fields of a built-in food: the display language's name first. */
export function builtinSearchFields(food: BuiltinFood, lang: 'vi' | 'en' = 'vi'): SearchFields {
  return lang === 'en'
    ? { names: [food.nameEn, food.name], aliases: food.aliases }
    : { names: [food.name, food.nameEn], aliases: food.aliases };
}

/** Built-in foods matching `query` (optionally within one category). */
export function searchBuiltinFoods(
  query: string,
  options: SearchOptions & { lang?: 'vi' | 'en'; category?: FoodCategory | null } = {},
): BuiltinFood[] {
  const lang = options.lang ?? 'vi';
  const list = options.category ? FOOD_DB.filter((f) => f.category === options.category) : FOOD_DB;
  return searchFoods(query, list, (f) => builtinSearchFields(f, lang), options);
}
