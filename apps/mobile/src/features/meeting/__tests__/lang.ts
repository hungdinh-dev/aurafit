import { createInstance } from 'i18next';

import { makeFormatter } from '@/features/coach/lib/format';
import { makeTaskText } from '@/features/week/taskText';
import en from '@/i18n/en/weekly.json';
import vi from '@/i18n/vi/weekly.json';

import type { WeeklyT } from '../text';

export const LANGS = ['vi', 'en'] as const;
export type Lang = (typeof LANGS)[number];

/** The real texts and number formats of one language. */
export function lang(lng: Lang) {
  const i18n = createInstance();
  void i18n.init({ lng, ns: ['weekly'], resources: { vi: { weekly: vi }, en: { weekly: en } }, interpolation: { escapeValue: false } });
  const t = i18n.getFixedT(lng, 'weekly') as unknown as WeeklyT;
  const f = makeFormatter(lng);
  return { t, f, task: makeTaskText(t, f) };
}

/** As a user should see it: no key, no hole, no em dash, nothing doubled. */
export function expectClean(texts: readonly (string | null)[]): void {
  for (const text of texts) {
    if (text === null) continue;
    expect(text).not.toMatch(/meeting\.\w|\{\{|\}\}|undefined|null|NaN|—|\s{2}|\.\.|^\s|\s$/);
    expect(text).not.toBe('');
  }
}
