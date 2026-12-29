import type { coach } from '@aurafit/core';

import type { OfferWhy } from '@/features/plan/calorieCards';

import type { NextWeekChoice, NextWeekChoices } from '../model';
import { answeredText, choiceText, doneTask, doneText, offerText, tallyText, type CalorieAnswer } from '../nextText';
import { expectClean, lang, LANGS } from './lang';

const vi = lang('vi');
const en = lang('en');
const TODAY = '2027-01-03';
const TOMORROW = '2027-01-04';

const CHOICES: NextWeekChoices = {
  keep: { tasks: 3, sameTargets: true },
  add: { task: { code: 'bedtime', target: 4, atMin: 1395 }, fromFinding: true },
  lighter: { least: 1, most: 1, tasks: 3 },
  suggested: 'add',
};

describe('step 4, the choices', () => {
  it('starts from what was done, without blame', () => {
    expect(tallyText(vi.t, { done: 13, target: 14 }, false)).toBe('Bạn xong 13 trong 14 lần đã hẹn. Chọn một.');
    expect(tallyText(vi.t, { done: 14, target: 14 }, false)).toBe('Bạn xong cả 14 lần đã hẹn. Chọn một.');
    expect(tallyText(vi.t, { done: 0, target: 14 }, false)).toBe('Tuần này các việc chưa vào nhịp, không sao. Chọn một.');
    expect(tallyText(vi.t, { done: 0, target: 14 }, true)).toBe('Tuần trước các việc chưa vào nhịp, không sao. Chọn một.');
  });

  it('says what each one does', () => {
    const text = (choice: NextWeekChoice, change: Partial<NextWeekChoices> = {}, late = false) =>
      choiceText(vi.t, vi.task, { ...CHOICES, ...change }, choice, late);
    expect(text('keep')).toEqual({ title: 'Giữ như tuần này', text: 'Vẫn 3 việc, vẫn số lần đó' });
    expect(text('keep', {}, true)).toEqual({ title: 'Giữ như tuần trước', text: 'Vẫn 3 việc, vẫn số lần đó' });
    // The calendar has another number of sessions: "as often as before" would be wrong.
    const other = { keep: { tasks: 3, sameTargets: false } };
    expect(text('keep', other)!.text).toBe('Vẫn 3 việc, số buổi theo lịch tuần tới');
    expect(text('keep', other, true)!.text).toBe('Vẫn 3 việc, số buổi theo lịch tuần này');
    expect(text('add')).toEqual({ title: 'Thêm một việc: ngủ trước 23:15', text: '4 đêm trong tuần, từ điều vừa rồi' });
    expect(text('add', { add: { ...CHOICES.add!, fromFinding: false } })!.text).toBe('4 đêm trong tuần');
    expect(text('lighter')).toEqual({ title: 'Làm nhẹ lại', text: 'Bớt một lần ở mỗi việc' });
    expect(text('lighter', { lighter: { least: 1, most: 2, tasks: 3 } })!.text).toBe('Bớt một đến hai lần ở mỗi việc');
    expect(text('lighter', { lighter: { least: 0, most: 1, tasks: 2 } })!.text).toBe('Bớt số lần ở 2 việc');
  });

  it('leaves out what is not offered', () => {
    expect(choiceText(vi.t, vi.task, { ...CHOICES, add: null }, 'add', false)).toBeNull();
    expect(choiceText(vi.t, vi.task, { ...CHOICES, lighter: null }, 'lighter', false)).toBeNull();
  });
});

describe('step 4, the calories', () => {
  const offer = { fromKcal: 1850, toKcal: 1970, losing: true, why: { key: 'loseFaster', rateKg: 0.48, planKg: 0.34 } } as const;

  it('asks one question with its reason', () => {
    expect(offerText(vi.t, vi.f, offer, false)).toEqual({
      title: 'Ăn thêm 120 kcal mỗi ngày?',
      text: 'Bạn giảm nhanh hơn kế hoạch một chút. Ăn thêm để giữ cơ, từ 1.850 lên 1.970 kcal.',
      accept: 'Đổi sang 1.970',
      keep: 'Giữ 1.850',
      acceptLabel: 'Đổi sang 1.970 kcal mỗi ngày',
      keepLabel: 'Giữ 1.850 kcal mỗi ngày',
    });
    expect(offerText(en.t, en.f, { ...offer, toKcal: 1750, why: { key: 'loseSlower', rateKg: 0.2, planKg: 0.34 } }, false)).toMatchObject({
      title: 'Eat 100 kcal less a day?',
      text: 'You are losing a little slower than planned. Eat a bit less to get back on pace, from 1,850 down to 1,750 kcal.',
    });
  });

  it('says "a little" only when it is little', () => {
    const text = (l: typeof vi, why: OfferWhy) => offerText(l.t, l.f, { ...offer, why }, false).text;
    expect(text(vi, { key: 'loseFaster', rateKg: 0.9, planKg: 0.34 })).toBe('Bạn đang giảm nhanh hơn kế hoạch. Ăn thêm để giữ cơ, từ 1.850 lên 1.970 kcal.');
    expect(text(en, { key: 'loseFaster', rateKg: 0.9, planKg: 0.34 })).toBe('You are losing faster than planned. Eat more to keep muscle, from 1,850 up to 1,970 kcal.');
    // Keeping the weight: the plan is no change at all.
    expect(text(vi, { key: 'keepUp', rateKg: 0.15 })).toMatch(/^Cân đang nhích lên một chút\./);
    expect(text(vi, { key: 'keepUp', rateKg: 0.5 })).toMatch(/^Cân đang tăng\./);
  });

  it('blames the measured burn, not the scale, when the scale does not show it', () => {
    const text = (toKcal: number, losing: boolean) => offerText(vi.t, vi.f, { fromKcal: 1850, toKcal, losing, why: null }, false).text;
    expect(text(1970, true)).toMatch(/^Bạn tiêu hao nhiều hơn mức kế hoạch tính\. Ăn thêm để giữ cơ/);
    expect(text(1970, false)).toMatch(/^Bạn tiêu hao nhiều hơn mức kế hoạch tính\. Ăn thêm một chút để giữ nhịp/);
    expect(text(1700, true)).toMatch(/^Bạn tiêu hao ít hơn mức kế hoạch tính\./);
  });

  it('has a sentence for every reason, without numbers when they are hidden', () => {
    const pace = ['loseFaster', 'loseSlower', 'gainFaster', 'gainSlower'] as const;
    const reasons: (OfferWhy | null)[] = [
      ...[0.4, 0.9].flatMap((rateKg) => pace.map((key) => ({ key, rateKg, planKg: 0.34 }))),
      ...[0.1, 0.6].flatMap((rateKg) => (['keepUp', 'keepDown'] as const).map((key) => ({ key, rateKg }))),
      null,
    ];
    for (const lng of LANGS) {
      const { t, f } = lang(lng);
      for (const why of reasons) {
        for (const toKcal of [1700, 1970]) {
          expectClean(Object.values(offerText(t, f, { fromKcal: 1850, toKcal, losing: false, why }, false)));
          const hidden = Object.values(offerText(t, f, { fromKcal: 1850, toKcal, losing: false, why }, true));
          expectClean(hidden);
          expect(hidden.join(' ')).not.toMatch(/\d|kcal/);
        }
      }
    }
  });

  it('shows an answer as answered', () => {
    const text = (answer: CalorieAnswer, hide = false) => answeredText(vi.t, vi.f, answer, TODAY, hide);
    expect(text({ decision: 'accepted', kcal: 1970, from: TOMORROW })).toEqual({
      title: 'Từ ngày mai bạn ăn 1.970 kcal',
      text: 'Đổi ý thì hoàn tác được trong 24 giờ.',
    });
    expect(text({ decision: 'accepted', kcal: 1970, from: TODAY }).title).toBe('Bạn đang ăn 1.970 kcal từ hôm nay');
    expect(text({ decision: 'declined', kcal: 1850, from: null }).title).toBe('Giữ nguyên 1.850 kcal');
    expect(text({ decision: 'accepted', kcal: 1970, from: TOMORROW }, true).title).toBe('Từ ngày mai bạn ăn theo mức mới');
    expect(text({ decision: 'declined', kcal: 1850, from: null }, true).title).toBe('Giữ nguyên mức calo');
  });
});

describe('the summary', () => {
  const accepted: CalorieAnswer = { decision: 'accepted', kcal: 1970, from: TOMORROW };
  const done = (change: Partial<Parameters<typeof doneText>[2]>, today = TODAY, hide = false) =>
    doneText(vi.t, vi.f, { choice: 'add', added: 'bedtime', late: false, calories: accepted, ...change }, today, hide);

  it('says what was agreed', () => {
    expect(done({})).toBe('Từ mai ăn 1.970 kcal. Tuần tới thêm một việc về giấc ngủ.');
    expect(done({ choice: 'keep', added: null, calories: null })).toBe('Tuần tới giữ như cũ.');
    expect(done({ choice: 'lighter', added: null, calories: { decision: 'declined', kcal: 1850, from: null } })).toBe(
      'Vẫn ăn 1.850 kcal. Tuần tới nhẹ hơn một chút.',
    );
    expect(done({ added: 'sessions', calories: null })).toBe('Tuần tới thêm một việc.');
  });

  it('knows that the week has begun', () => {
    expect(done({ late: true }, TOMORROW)).toBe('Bạn đang ăn 1.970 kcal. Tuần này thêm một việc về giấc ngủ.');
    expect(done({ choice: 'keep', added: null, calories: null, late: true })).toBe('Tuần này giữ như cũ.');
  });

  it('names one task after a thin week and leaves the calories out', () => {
    expect(done({ choice: 'thin', added: null })).toBe('Tuần tới chỉ một việc này. Làm được là đã hơn tuần này.');
    expect(done({ choice: 'thin', added: null, late: true })).toBe('Tuần này chỉ một việc này. Làm được là đã hơn tuần trước.');
  });

  it('hides the calories on request', () => {
    expect(done({}, TODAY, true)).toBe('Từ mai ăn theo mức calo mới. Tuần tới thêm một việc về giấc ngủ.');
    expect(done({ calories: { decision: 'declined', kcal: 1850, from: null } }, TODAY, true)).toBe('Tuần tới thêm một việc về giấc ngủ.');
  });

  it('lists the tasks as they were picked', () => {
    const names = ['Full Body A', 'Full Body B'];
    const row = (task: coach.WeeklyTask, thin: boolean) => doneTask(vi.t, vi.task, task, { thin, sessions: names });
    expect(row({ code: 'bedtime', target: 4, atMin: 1395 }, false)).toEqual({ title: 'Ngủ trước 23:15', amount: '4 đêm' });
    expect(row({ code: 'lunch_days', target: 7 }, true)).toEqual({ title: 'Ghi bữa trưa mỗi ngày', amount: null });
    expect(row({ code: 'any_sessions', target: 2 }, true)).toEqual({ title: 'Tập 2 buổi, bản 20 phút', amount: null });
    // Changed on the Plan tab after a thin week: the usual words.
    expect(row({ code: 'water_days', target: 5 }, true).amount).toBe('5 ngày');
  });
});
