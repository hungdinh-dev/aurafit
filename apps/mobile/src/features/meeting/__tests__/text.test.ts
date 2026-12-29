import type { coach } from '@aurafit/core';

import { bodyLine, closedText, dayDot, dayQuestion, daysLine, thinTaskText, thinText } from '../text';
import { expectClean, lang, LANGS } from './lang';

const vi = lang('vi');
const en = lang('en');

const day = (state: coach.WeekDayState, kcal: number | null = null): coach.WeekDay => ({ date: '2026-12-31', state, kcal });
const usual = { hasUsual: true, hideNumbers: false };

describe('outside the time of the meeting', () => {
  const what = 'Khoảng 2 phút: xem lại tuần, chọn việc cho tuần tới.';

  it('says when it opens', () => {
    expect(closedText(vi.t, vi.f, '2027-01-03', '2026-12-31')).toEqual({
      title: 'Buổi hẹn tuần này mở lúc 17:00 Chủ nhật',
      text: `Chủ nhật 3/1. ${what}`,
    });
    // Sunday before 17:00.
    expect(closedText(vi.t, vi.f, '2027-01-03', '2027-01-03').title).toBe('Buổi hẹn tuần này mở lúc 17:00 hôm nay');
    expect(closedText(vi.t, vi.f, '2027-01-10', '2027-01-01')).toEqual({ title: 'Buổi hẹn đầu tiên mở lúc 17:00 Chủ nhật 10/1', text: what });
  });

  it('reads well in English', () => {
    for (const today of ['2026-12-31', '2027-01-03']) {
      for (const date of ['2027-01-03', '2027-01-10']) expectClean(Object.values(closedText(en.t, en.f, date, today)));
    }
  });
});

describe('step 1', () => {
  it('counts the days in words', () => {
    expect(daysLine(vi.t, { full: 5, left: 2 })).toBe('Năm ngày đủ, còn hai ngày cần bạn nói giúp.');
    expect(daysLine(en.t, { full: 5, left: 2 })).toBe('Five days are complete, two more need a word from you.');
    expect(daysLine(en.t, { full: 1, left: 1 })).toBe('One day is complete, one more needs a word from you.');
    expect(daysLine(vi.t, { full: 0, left: 3 })).toBe('Ba ngày cần bạn nói giúp.');
  });

  it('says when nothing is left to answer', () => {
    expect(daysLine(vi.t, { full: 7, left: 0 })).toBe('Đủ cả tuần. Xem tiếp được rồi.');
    expect(daysLine(vi.t, { full: 5, left: 0 })).toBe('Năm ngày đủ. Xem tiếp được rồi.');
    expect(daysLine(vi.t, { full: 0, left: 0 })).toBe('Xem tiếp được rồi.');
  });

  it('asks about one day with what is there', () => {
    const thursday = { date: '2026-12-31', kcal: 620, ...usual };
    expect(dayQuestion(vi.t, vi.f, { ...thursday, meals: 1 })).toEqual({
      title: 'Thứ Năm 31/12 mới ghi một bữa',
      text: '620 kcal cho cả ngày, thấp hơn mọi khi.',
    });
    expect(dayQuestion(vi.t, vi.f, { ...thursday, meals: 2 }).title).toBe('Thứ Năm 31/12 mới ghi hai bữa');
    expect(dayQuestion(vi.t, vi.f, { ...thursday, meals: 3 }).title).toBe('Thứ Năm 31/12 ghi khá ít');
    // Without a normal day nobody can say "less than usual".
    expect(dayQuestion(vi.t, vi.f, { ...thursday, meals: 1, hasUsual: false }).text).toBe('620 kcal cho cả ngày, có vẻ còn thiếu.');
  });

  it('is easy about a day without food', () => {
    const empty = { kcal: null, meals: 0, ...usual };
    expect(dayQuestion(vi.t, vi.f, { ...empty, date: '2027-01-01' })).toEqual({
      title: 'Thứ Sáu 1/1 chưa ghi gì',
      text: 'Ngày Tết dương lịch, bỏ qua cũng không sao.',
    });
    expect(dayQuestion(vi.t, vi.f, { ...empty, date: '2027-01-02' }).text).toBe('Bỏ qua cũng không sao.');
  });

  it('keeps the calories to itself when numbers are hidden', () => {
    for (const { t, f } of [vi, en]) {
      for (const hasUsual of [true, false]) {
        const { title, text } = dayQuestion(t, f, { date: '2026-12-31', kcal: 620, meals: 1, hasUsual, hideNumbers: true });
        expectClean([title, text]);
        expect(text).not.toMatch(/\d|kcal/);
      }
    }
  });

  it('never makes few weigh-ins a problem', () => {
    const line = (weighIns: number, nights: number, late = false) => bodyLine(vi.t, { weighIns, nights, late });
    expect(line(4, 5)).toBe('Cân 4 lần, ngủ 5 đêm: đủ dùng.');
    expect(line(3, 0)).toBe('Cân 3 lần: đủ dùng.');
    expect(line(1, 2)).toBe('Cân 1 lần, ngủ 2 đêm. Cân đủ 3 sáng thì app mới nói được nhiều về cân nặng.');
    expect(line(0, 6)).toBe('Tuần này chưa cân lần nào. Cân đủ 3 sáng thì app mới nói được nhiều về cân nặng.');
    expect(line(0, 6, true)).toBe('Tuần trước chưa cân lần nào. Cân đủ 3 sáng thì app mới nói được nhiều về cân nặng.');
    expect(bodyLine(en.t, { weighIns: 1, nights: 1, late: false })).toBe(
      '1 weigh-in, 1 night of sleep. With 3 mornings on the scale the app can say more about your weight.',
    );
  });

  it('tells a screen reader how each day stands', () => {
    const label = (d: coach.WeekDay | null, asks = true) => dayDot(vi.t, '2026-12-31', d, asks);
    expect(label(day('logged', 1800))).toEqual({ look: 'full', label: 'Thứ Năm: đã ghi' });
    expect(label(day('low', 620))).toEqual({ look: 'ask', label: 'Thứ Năm: cần xem lại' });
    expect(label(day('skipped', 620))).toEqual({ look: 'ring', label: 'Thứ Năm: không tính' });
    expect(label(null)).toEqual({ look: 'ring', label: 'Thứ Năm: trước khi bạn bắt đầu' });
    // A thin week asks nothing: no question mark there.
    expect(label(day('low', 620), false)).toEqual({ look: 'ring', label: 'Thứ Năm: ghi ít' });
    expect(label(day('empty'), false)).toEqual({ look: 'ring', label: 'Thứ Năm: chưa ghi' });
  });
});

describe('thin week', () => {
  const days = [day('logged', 1800), day('logged', 1900), day('empty')];

  it('says what is missing with the real number', () => {
    const thin = (loggedDays: number, late = false) => thinText(vi.t, { days, loggedDays, isFirstWeek: false, late });
    expect(thin(2)).toBe('Mới có 2 ngày ghi ăn. Cần ít nhất 4 ngày thì so sánh mới đáng tin. Không sao, tuần tới mình làm nhỏ lại.');
    expect(thin(2, true)).toBe('Mới có 2 ngày ghi ăn. Cần ít nhất 4 ngày thì so sánh mới đáng tin. Không sao, tuần này mình làm nhỏ lại.');
    expect(thin(0)).toBe('Tuần này chưa ghi ngày ăn nào. Cần ít nhất 4 ngày thì so sánh mới đáng tin. Không sao, tuần tới mình làm nhỏ lại.');
    expect(thin(0, true)).toMatch(/^Tuần trước chưa ghi ngày ăn nào\./);
  });

  it('does not tell somebody who logged a little that nothing was logged', () => {
    const some = { days: [day('low', 300), day('empty')], loggedDays: 0, isFirstWeek: false, late: false };
    expect(thinText(vi.t, some)).toMatch(/^Tuần này chưa có ngày nào ghi ăn đủ\./);
    expect(thinText(vi.t, { ...some, loggedDays: 2 })).toMatch(/^Mới có 2 ngày ghi ăn đủ\./);
  });

  it('tells when today can still make it, and only then', () => {
    const sunday = { days: [...days, day('today', 700)], isFirstWeek: false, late: false };
    expect(thinText(vi.t, { ...sunday, loggedDays: 3 })).toBe(
      'Mới có 3 ngày ghi ăn. Cần ít nhất 4 ngày thì so sánh mới đáng tin. Hôm nay ghi đủ nữa là được, bạn mở lại sau cũng kịp.',
    );
    expect(thinText(vi.t, { ...sunday, loggedDays: 2 })).toMatch(/tuần tới mình làm nhỏ lại\.$/);
    // From Monday on that Sunday is over.
    expect(thinText(vi.t, { days, loggedDays: 3, isFirstWeek: false, late: true })).toMatch(/tuần này mình làm nhỏ lại\.$/);
  });

  it('starts small with somebody new', () => {
    expect(thinText(vi.t, { days, loggedDays: 2, isFirstWeek: true, late: false })).toMatch(/tuần tới mình bắt đầu từ một việc nhỏ\.$/);
  });

  it('offers one small task each', () => {
    const sessions = ['Full Body A', 'Full Body B'];
    expect(thinTaskText(vi.t, { code: 'lunch_days', target: 7 }, sessions)).toEqual({ title: 'Ghi bữa trưa mỗi ngày', why: 'Một bữa cũng tính' });
    expect(thinTaskText(vi.t, { code: 'any_sessions', target: 2 }, sessions)).toEqual({ title: 'Tập 2 buổi, bản 20 phút', why: 'Full Body A và Full Body B' });
    // No program, so no short version of a session either.
    expect(thinTaskText(vi.t, { code: 'any_sessions', target: 1 }, [])).toEqual({ title: 'Tập 1 buổi', why: 'Buổi ngắn cũng tính' });
    for (const lng of LANGS) {
      const { t } = lang(lng);
      for (const code of ['lunch_days', 'any_sessions', 'checkin_days'] as const) {
        for (const names of [[], ['Upper'], sessions]) expectClean(Object.values(thinTaskText(t, { code, target: 2 }, names)));
      }
    }
  });
});
