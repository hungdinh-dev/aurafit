import type { coach } from '@aurafit/core';

import { againstText, answerNote, compareRowText, findingText, noteText } from '../resultText';
import { expectClean, lang, LANGS } from './lang';

const vi = lang('vi');
const en = lang('en');
const lift = { value: (v: number, metric: string) => `${v} ${metric === 'load' ? 'kg' : metric === 'reps' ? 'rep' : 's'}`, name: () => 'Lat Pulldown' };

const ROWS: Record<coach.CompareCode, coach.CompareRow> = {
  lift: { code: 'lift', now: 50, before: 45, first: 40, tone: 'better', lift: { slug: 'lat-pulldown', metric: 'load' } },
  weight: { code: 'weight', now: 68.3, before: 68.8, first: 70, tone: 'better' },
  protein_days: { code: 'protein_days', now: 4, before: 3, first: 1, tone: 'better' },
  sleep: { code: 'sleep', now: 425, before: 405, first: 380, tone: 'better' },
  workouts: { code: 'workouts', now: 3, before: 4, first: 2, tone: 'worse' },
};
const all = Object.values(ROWS);

describe('step 2, the rows', () => {
  const row = (code: coach.CompareCode, late = false, change: Partial<coach.CompareRow> = {}) =>
    compareRowText(vi.t, vi.f, lift, { ...ROWS[code], ...change }, late);

  it('compares a lift with the last time it was done', () => {
    expect(row('lift')).toEqual({
      name: 'Lat Pulldown',
      now: '50 kg',
      line: 'Lần trước 45 kg. Lần đầu 40 kg.',
      label: 'Lat Pulldown: 50 kg, khá hơn. Lần trước 45 kg. Lần đầu 40 kg.',
    });
    // Also on Monday: "last time" does not depend on the day of the meeting.
    expect(row('lift', true)).toEqual(row('lift'));
  });

  it('compares the rest with the week before', () => {
    expect(row('weight')).toMatchObject({ name: 'Cân nặng', now: '68,3 kg', line: 'Tuần trước 68,8 kg. Tuần đầu 70 kg.' });
    expect(row('protein_days')).toMatchObject({ name: 'Đủ đạm', now: '4 ngày', line: 'Tuần trước 3 ngày. Tuần đầu 1 ngày.' });
    expect(row('sleep')).toMatchObject({ name: 'Ngủ mỗi đêm', now: '7 giờ 05', line: 'Tuần trước 6 giờ 45. Tuần đầu 6 giờ 20.' });
    expect(row('workouts')).toMatchObject({ name: 'Ngày tập', now: '3 ngày' });
    expect(row('weight', true).line).toBe('Tuần trước đó 68,8 kg. Tuần đầu 70 kg.');
    expect(compareRowText(en.t, en.f, lift, ROWS.protein_days, true).line).toBe('The week before 3 days. First week 1 day.');
  });

  it('leaves out what is not known and never calls a row worse', () => {
    expect(row('sleep', false, { now: 420, before: null, first: null })).toEqual({
      name: 'Ngủ mỗi đêm',
      now: '7 giờ',
      line: '',
      label: 'Ngủ mỗi đêm: 7 giờ, khá hơn.',
    });
    expect(row('workouts', false, { first: null }).label).toBe('Ngày tập: 3 ngày. Tuần trước 4 ngày.');
  });

  it('says what the numbers stand against', () => {
    const only = (key: 'before' | 'first') => all.map((r) => ({ ...r, before: null, first: null, [key]: r[key] }));
    expect(againstText(vi.t, all, false)).toBe('So với tuần trước và với ngày đầu.');
    expect(againstText(vi.t, all, true)).toBe('So với tuần trước đó và với ngày đầu.');
    expect(againstText(vi.t, only('before'), false)).toBe('So với tuần trước.');
    expect(againstText(vi.t, only('before'), true)).toBe('So với tuần trước đó.');
    expect(againstText(vi.t, only('first'), true)).toBe('So với ngày đầu.');
    expect(againstText(vi.t, all.map((r) => ({ ...r, before: null, first: null })), false)).toBe('Đây là mốc đầu tiên để so về sau.');
  });
});

describe('step 2, the sentence', () => {
  const note = (code: coach.CompareNote, rows: readonly coach.CompareRow[] = all, goal: string | null = 'lose_fat', late = false) =>
    noteText(vi.t, rows, code, { goal, late });

  it('names what was measured', () => {
    expect(note('strength_up_weight_down').text).toBe('Tạ tăng trong khi cân giảm: dấu hiệu tốt là bạn đang giữ được cơ.');
    expect(note('strength_up', [{ ...ROWS.lift, lift: { slug: 'push-up', metric: 'reps' } }]).text).toBe('Số rep tăng so với lần trước: bạn đang khỏe lên.');
  });

  it('fits the goal', () => {
    expect(note('weight_on_course').text).toBe('Cân nặng đang đi đúng hướng bạn chọn.');
    expect(note('weight_on_course', all, 'maintain').text).toBe('Cân nặng giữ ổn định, đúng như bạn muốn.');
  });

  it('is glad about more training days, which core has no sentence for', () => {
    const rows: coach.CompareRow[] = [{ ...ROWS.workouts, now: 5, tone: 'better' }];
    expect(note('nothing_yet', rows)).toEqual({ text: 'Bạn tập nhiều ngày hơn tuần trước. Giữ được là tốt lắm.', good: true });
    expect(note('nothing_yet', rows, null, true).text).toBe('Bạn tập nhiều ngày hơn tuần trước đó. Giữ được là tốt lắm.');
  });

  it('stays calm when nothing is better, new or known', () => {
    expect(note('nothing_yet', [ROWS.workouts])).toEqual({
      text: 'Tuần này chưa có gì khá hơn rõ. Bình thường thôi, nhiều thứ cần vài tuần mới thấy.',
      good: false,
    });
    expect(note('nothing_yet', [ROWS.workouts], null, true).text).toMatch(/^Tuần trước chưa có gì khá hơn rõ\./);
    expect(note('nothing_yet', [{ ...ROWS.workouts, before: null, tone: 'neutral' }]).text).toBe('Từ lần sau mình so với những con số này.');
    expect(note('nothing_yet', []).text).toBe('Chưa có con số nào để so. Ghi thêm vài ngày là lần sau có.');
  });
});

describe('step 3', () => {
  const finding = (code: coach.WeekFindingCode, a: number, b: number, certainty: 'good' | 'medium' = 'medium'): coach.WeekFinding => ({
    code,
    certainty,
    a: { mean: a, days: 6 },
    b: { mean: b, days: 14 },
  });

  it('puts two averages side by side', () => {
    expect(findingText(vi.t, vi.f, finding('sleep_kcal', 2164, 1838), false)).toEqual({
      title: 'Hôm nào ngủ dưới 6 giờ rưỡi, hôm sau bạn ăn nhiều hơn.',
      amount: 'Khoảng 320 kcal mỗi ngày.',
      bars: [
        { label: 'Sau đêm ngủ ít', value: '2.160 kcal', share: 1 },
        { label: 'Sau đêm ngủ đủ', value: '1.840 kcal', share: 1840 / 2160 },
      ],
      barsLabel: 'Sau đêm ngủ ít: 2.160 kcal. Sau đêm ngủ đủ: 1.840 kcal.',
      sure: 'Mức chắc chắn: vừa. Có thể chỉ là trùng hợp, nên mình hỏi bạn. Dựa trên 6 đêm ngủ ít và 14 đêm ngủ đủ của bạn.',
    });
  });

  it('has a sentence for both directions', () => {
    const title = (code: coach.WeekFindingCode, a: number, b: number) => findingText(vi.t, vi.f, finding(code, a, b), false).title;
    expect(title('training_protein', 130, 100)).toBe('Hôm nào tập, bạn ăn nhiều đạm hơn.');
    expect(title('training_protein', 100, 130)).toBe('Hôm nào tập, bạn ăn ít đạm hơn.');
    expect(title('training_sleep', 450, 400)).toBe('Đêm sau ngày tập, bạn ngủ lâu hơn.');
    expect(title('training_sleep', 400, 450)).toBe('Đêm sau ngày tập, bạn ngủ ít hơn.');
  });

  it('hides calories and protein on request, hours of sleep stay', () => {
    const { amount, bars, barsLabel } = findingText(vi.t, vi.f, finding('weekend_kcal', 2400, 1900), true);
    expect([amount, bars[0].value, bars[1].value, barsLabel]).toEqual([null, null, null, null]);
    expect(findingText(vi.t, vi.f, finding('training_sleep', 450, 400), true)).toMatchObject({
      amount: 'Khoảng 50 phút mỗi đêm.',
      bars: [{ value: '7 giờ 30' }, { value: '6 giờ 40' }],
    });
  });

  it('never claims a cause', () => {
    for (const lng of LANGS) {
      const { t, f } = lang(lng);
      for (const code of ['sleep_kcal', 'weekend_kcal', 'training_protein', 'training_sleep'] as const) {
        for (const answer of [null, 'yes', 'no'] as const) expectClean([answerNote(t, code, answer)]);
        for (const certainty of ['good', 'medium'] as const) {
          for (const [a, b] of [[200, 100], [100, 200]] as const) {
            const { title, amount, bars, barsLabel, sure } = findingText(t, f, finding(code, a, b, certainty), false);
            const texts = [title, amount, ...bars.flatMap((bar) => [bar.label, bar.value]), barsLabel, sure];
            expectClean(texts);
            expect(texts.join(' ')).not.toMatch(/(^|\s)(vì|do|bởi|khiến|because|due to|makes?|causes?)(\s|,|$)/i);
          }
        }
      }
    }
  });

  it('promises only what the app does', () => {
    expect(answerNote(vi.t, 'sleep_kcal', 'yes')).toBe('Mình sẽ nhắc bạn ngủ sớm hơn khi đêm trước ngủ ít.');
    expect(answerNote(vi.t, 'weekend_kcal', 'yes')).toBe('Cảm ơn bạn, mình ghi nhận rồi.');
    expect(answerNote(vi.t, 'weekend_kcal', 'no')).toBe('Đã hiểu. Mình không nhắc lại điều này nữa.');
  });
});
