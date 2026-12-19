import { generateProgram } from './generator';
import { normalizeWeekdays, sameWeekdays, suggestWeek } from './suggest';
import type { EquipmentCode } from './types';

const GYM: EquipmentCode[] = ['barbell', 'dumbbell', 'cable', 'machine', 'smith_machine', 'bodyweight', 'pullup_bar', 'band'];
const HOME: EquipmentCode[] = ['dumbbell', 'band'];

const plan = (days: number[], eq = GYM) =>
  suggestWeek({ weekdays: days, availableEquipment: eq }).days.map((d) => d.focus ?? '-');

describe('suggestWeek (WRK-33)', () => {
  it('lays the PO example 2-3-4-6-7 as Push, Pull, Legs, rest, Upper, Lower', () => {
    const s = suggestWeek({ weekdays: [6, 1, 2, 3, 5], availableEquipment: GYM });
    expect(s.templateSlug).toBe('ppl_upper_lower');
    expect(s.weekdays).toEqual([1, 2, 3, 5, 6]);
    expect(plan([1, 2, 3, 5, 6])).toEqual(['push', 'pull', 'legs', '-', 'upper', 'lower', '-']);
  });

  it('picks the template from the number of days', () => {
    expect(plan([1, 4])).toEqual(['full_body', '-', '-', 'full_body', '-', '-', '-']);
    expect(suggestWeek({ weekdays: [1, 3, 5], availableEquipment: GYM }).templateSlug).toBe('full_body_ab');
    expect(plan([1, 2, 4, 5])).toEqual(['upper', 'lower', '-', 'upper', 'lower', '-', '-']);
    expect(plan([1, 2, 3, 4, 5, 6])).toEqual(['push', 'pull', 'legs', 'push', 'pull', 'legs', '-']);
    expect(suggestWeek({ weekdays: [1, 3, 5], availableEquipment: HOME }).templateSlug).toBe('home_dumbbell_band');
  });

  it('keeps one rest day, adds a second day and falls back to 3 default days', () => {
    const seven = suggestWeek({ weekdays: [1, 2, 3, 4, 5, 6, 7], availableEquipment: GYM });
    expect(seven.weekdays).toEqual([1, 2, 3, 4, 5, 6]);
    expect(seven.dropped).toEqual([7]);
    const one = suggestWeek({ weekdays: [6], availableEquipment: GYM });
    expect(one.weekdays).toEqual([2, 6]);
    expect(one.added).toEqual([2]);
    const none = suggestWeek({ weekdays: [], availableEquipment: GYM });
    expect(none.usedDefault).toBe(true);
    expect(none.weekdays).toEqual([1, 3, 5]);
  });

  it('generates the program on the chosen weekdays', () => {
    const s = suggestWeek({ weekdays: [1, 2, 3, 5, 6], availableEquipment: GYM });
    const p = generateProgram({
      goal: 'gain_muscle',
      level: 'intermediate',
      daysPerWeek: s.weekdays.length,
      availableEquipment: GYM,
      templateSlug: s.templateSlug,
      weekdays: s.weekdays,
    });
    const week1 = p.weeks[0]!.sessions;
    expect(week1.map((x) => x.dayOfWeek)).toEqual([1, 2, 3, 5, 6]);
    expect(week1.map((x) => x.code)).toEqual(['push', 'pull', 'legs', 'upper', 'lower']);
    // Wrong count → default spread.
    const q = generateProgram({ goal: 'maintain', level: 'beginner', daysPerWeek: 3, availableEquipment: GYM, weekdays: [1, 2] });
    expect(q.weeks[0]!.sessions.map((x) => x.dayOfWeek)).toEqual([1, 3, 5]);
  });

  it('normalizes and compares weekdays', () => {
    expect(normalizeWeekdays([3, 1, 3, 9, 0, 2.5])).toEqual([1, 3]);
    expect(sameWeekdays([5, 1], [1, 5])).toBe(true);
    expect(sameWeekdays([1], [1, 5])).toBe(false);
  });
});
