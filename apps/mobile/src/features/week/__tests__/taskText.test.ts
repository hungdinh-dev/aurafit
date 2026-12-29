import { coach } from '@aurafit/core';
import { createInstance } from 'i18next';

import { makeFormatter } from '@/features/coach/lib/format';
import en from '@/i18n/en/weekly.json';
import vi from '@/i18n/vi/weekly.json';

import { makeTaskText, TASK_SYMBOL } from '../taskText';

const textIn = (lng: 'vi' | 'en') => {
  const i18n = createInstance();
  void i18n.init({ lng, ns: ['weekly'], resources: { vi: { weekly: vi }, en: { weekly: en } }, interpolation: { escapeValue: false } });
  return makeTaskText(i18n.getFixedT(lng, 'weekly') as Parameters<typeof makeTaskText>[0], makeFormatter(lng));
};
const progress = (task: coach.WeeklyTask, done: number): coach.WeeklyTaskProgress => ({ task, done, target: task.target, dates: [], complete: done >= task.target });

describe('makeTaskText', () => {
  it('names every task in both languages', () => {
    for (const lng of ['vi', 'en'] as const) {
      const text = textIn(lng);
      for (const code of Object.keys(coach.WEEKLY_TASK_INFO) as coach.WeeklyTaskCode[]) {
        const task = { code, target: 3, atMin: 1395 };
        expect(text.title(task)).not.toMatch(/tasks\.|\{\{/);
        expect(text.amount(task)).toMatch(/^3 /);
        expect(TASK_SYMBOL[code]).toBeTruthy();
      }
    }
  });

  it('says the time of a bedtime, also past midnight', () => {
    expect(textIn('vi').title({ code: 'bedtime', target: 5, atMin: 1395 })).toBe('Ngủ trước 23:15');
    expect(textIn('vi').title({ code: 'bedtime', target: 5, atMin: 1470 })).toBe('Ngủ trước 0:30');
  });

  it('shows only the target until something is done', () => {
    const task: coach.WeeklyTask = { code: 'protein_days', target: 5 };
    expect(textIn('vi').progress(progress(task, 0))).toBe('5 ngày');
    expect(textIn('vi').progress(progress(task, 2))).toBe('2 / 5 ngày');
    expect(textIn('en').progress(progress({ code: 'any_sessions', target: 1 }, 1))).toBe('1 / 1 workout');
    expect(textIn('vi').progressA11y(progress(task, 2))).toBe('Xong 2 trong 5 ngày');
  });
});
