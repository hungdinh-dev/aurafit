/**
 * FAQ of the Help screen (screen 60, HLP-01). Questions / answers live in i18n (`help:faq.<id>.q|a`);
 * this module only orders them and searches them accent-insensitively ("calo" finds "Calo",
 * "khien" finds "khiên").
 */

/** Order on screen. Answers describe the app as it is built (see the i18n file for sources). */
export const FAQ_IDS = [
  'score',
  'streak',
  'ai_photo',
  'free_day',
  'targets',
  'workouts',
  'privacy',
  'install',
  'offline',
  'apple_health',
] as const;

export type FaqId = (typeof FAQ_IDS)[number];

export type FaqEntry = { id: FaqId; q: string; a: string };

/** Lower-case, strip Vietnamese diacritics (NFD combining marks, đ → d), collapse spaces. */
export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Entries whose question or answer contains every word of `query` (empty query → all). */
export function searchFaq(entries: readonly FaqEntry[], query: string): FaqEntry[] {
  const words = normalizeSearch(query).split(' ').filter(Boolean);
  if (words.length === 0) return [...entries];
  return entries.filter((e) => {
    const haystack = normalizeSearch(`${e.q} ${e.a}`);
    return words.every((w) => haystack.includes(w));
  });
}
