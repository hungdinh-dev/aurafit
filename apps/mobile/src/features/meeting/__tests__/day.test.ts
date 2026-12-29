/**
 * The meeting is held on Sunday, or from Monday to Wednesday after it. Then the week looked back on is
 * "last week" and the planned one has begun: no page may still speak of "next week".
 */
import type { coach } from '@aurafit/core';

import en from '@/i18n/en/weekly.json';
import vi from '@/i18n/vi/weekly.json';

import { choiceText, doneText, tallyText } from '../nextText';
import { againstText, compareRowText, noteText } from '../resultText';
import { bodyLine, thinText, when } from '../text';
import { expectClean, lang, LANGS, type Lang } from './lang';

const lift = { value: (v: number) => `${v} kg`, name: () => 'Lat Pulldown' };
const row = (change: Partial<coach.CompareRow> = {}): coach.CompareRow => ({ code: 'workouts', now: 4, before: 3, first: 2, tone: 'better', ...change });
const ROWS = [row(), row({ code: 'weight', now: 68.3, before: 68.8, first: 70 }), row({ code: 'sleep', now: 425, before: 405, first: null })];
const NOTES: coach.CompareNote[] = ['strength_up_weight_down', 'strength_up', 'weight_on_course', 'protein_up', 'sleep_up', 'nothing_yet'];
const DAY = { date: '2026-12-31', state: 'low', kcal: 300 } as const;

/** Every text of the steps that can name a week. */
function weekTexts(lng: Lang, late: boolean): string[] {
  const { t, f, task } = lang(lng);
  const ctx = when(late);
  const choices = {
    add: { task: { code: 'bedtime', target: 4, atMin: 1395 }, fromFinding: false },
    lighter: { least: 1, most: 2, tasks: 3 },
    suggested: 'keep',
  } as const;
  const chosen = (['keep', 'add', 'lighter'] as const).flatMap((choice) =>
    [true, false].flatMap((sameTargets) => [1, 3].flatMap((tasks) => Object.values(choiceText(t, task, { ...choices, keep: { tasks, sameTargets } }, choice, late)!))),
  );
  const summary = (['keep', 'add', 'lighter', 'thin'] as const).flatMap((choice) =>
    ([null, 'bedtime'] as const).map((added) => doneText(t, f, { choice, added, late, calories: null }, '2027-01-04', false)),
  );
  return [
    t('meeting.days.title', ctx),
    bodyLine(t, { weighIns: 0, nights: 3, late }),
    ...['meeting.thin.title', 'meeting.thin.pick', 'meeting.thin.group'].map((k) => t(k as 'meeting.thin.title', ctx)),
    ...[0, 2].flatMap((loggedDays) => [[], [DAY]].flatMap((days) => [true, false].map((isFirstWeek) => thinText(t, { days, loggedDays, isFirstWeek, late })))),
    againstText(t, ROWS, late),
    againstText(t, ROWS.map((r) => ({ ...r, first: null })), late),
    ...[1, 3].map((count) => t('meeting.compare.group', { ...ctx, count, number: String(count) })),
    ...ROWS.map((r) => compareRowText(t, f, lift, r, late).label),
    ...NOTES.flatMap((note) => [ROWS, [], [row({ tone: 'same' })], [row({ before: null })]].map((rows) => noteText(t, rows, note, { goal: null, late }).text)),
    t('meeting.nextWeek.title', ctx),
    t('meeting.nextWeek.group', ctx),
    ...[0, 5, 14].map((done) => tallyText(t, { done, target: 14 }, late)),
    ...chosen,
    t('meeting.save', ctx),
    ...summary,
    t('meeting.done.tasks', ctx),
  ];
}

const WORDS = {
  vi: { next: /tuần tới/i, before: /tuần trước đó/i, last: /tuần trước/i, any: /tuần (này|tới|trước)/i },
  en: { next: /next week/i, before: /the week before/i, last: /last week/i, any: /(this|next|last) week/i },
};

describe.each(LANGS)('the day of the meeting (%s)', (lng) => {
  it('on Sunday looks back on this week and plans the next one', () => {
    const texts = weekTexts(lng, false);
    expectClean(texts);
    expect(texts.filter((s) => WORDS[lng].before.test(s))).toEqual([]);
    expect(texts.some((s) => WORDS[lng].next.test(s))).toBe(true);
  });

  it('from Monday on looks back on last week and plans this one', () => {
    const texts = weekTexts(lng, true);
    expectClean(texts);
    expect(texts.filter((s) => WORDS[lng].next.test(s))).toEqual([]);
    expect(texts.some((s) => WORDS[lng].last.test(s))).toBe(true);
    expect(texts.some((s) => WORDS[lng].before.test(s))).toBe(true);
  });

  it('leaves no sentence about a week as it was on Sunday', () => {
    const late = weekTexts(lng, true);
    const same = weekTexts(lng, false).filter((s, i) => WORDS[lng].any.test(s) && s === late[i]);
    expect(same).toEqual([]);
  });
});

describe('the texts of the later days', () => {
  const paths = (value: unknown, path = ''): string[] =>
    typeof value === 'object' && value !== null ? Object.entries(value).flatMap(([k, v]) => paths(v, path ? `${path}.${k}` : k)) : [path];

  it.each([['vi', vi], ['en', en]] as const)('each stand beside a normal one that says something else (%s)', (_lng, texts) => {
    const all = paths(texts.meeting);
    const at = (path: string) => path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], texts.meeting);
    const late = all.filter((p) => p.includes('_late'));
    expect(late.length).toBeGreaterThan(20);
    for (const path of late) {
      const normal = path.replace('_late', '');
      expect(all).toContain(normal);
      expect(at(path)).not.toBe(at(normal));
    }
  });
});
