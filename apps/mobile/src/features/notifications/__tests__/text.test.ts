import { notifications } from '@aurafit/core';
import { createInstance } from 'i18next';

import { makeFormatter } from '@/features/coach/lib/format';
import { en, vi } from '@/i18n/resources';

import { KIND_ICON, NOTIFICATION_KINDS, NOTIFICATION_TOPICS, categoryOf, safeLink, type NotificationKind } from '../kinds';
import { makeNotificationText } from '../text';

const PARAMS: Partial<Record<NotificationKind, Record<string, unknown>>> = {
  intake_check: { from: '2027-01-05', to: '2027-01-06' },
  water_reminder: { ml: 800, targetMl: 2400 },
  weigh_reminder: { days: 3 },
  workout_reminder: { name: 'Push', time: '18:00' },
  note_reminder: { title: 'Đón con', time: '17:30', date: '2027-01-05', today: true },
  streak_milestone: { streak: 7 },
  streak_protected: { streak: 7, date: '2027-01-05' },
  level_up: { level: 5 },
  badge_earned: { code: 'streak_7' },
  aura_tier_up: { tier: 'gold' },
  boss_spawned: { boss: 'sugar_demon', hits: 5 },
  boss_defeated: { boss: 'sugar_demon' },
  target_adjusted: { kcal: 2050, from: '2027-01-04' },
  tdee_proposed: { tdeeFrom: 2400, tdeeTo: 2250 },
  friend_request: { name: 'Lan' },
  friend_accepted: { name: 'Lan' },
};

async function makeText(lng: 'vi' | 'en', hidden = false) {
  const i18n = createInstance();
  await i18n.init({
    lng,
    ns: ['notifications', 'coach'],
    defaultNS: 'notifications',
    resources: { vi: { notifications: vi.notifications, coach: vi.coach }, en: { notifications: en.notifications, coach: en.coach } },
    interpolation: { escapeValue: false },
  });
  const t = i18n.t as unknown as Parameters<typeof makeNotificationText>[0]['t'];
  return makeNotificationText({ t, fmt: makeFormatter(lng), hideNumbers: hidden, hideScores: hidden });
}

/** No missing key ("kinds.…") and no unfilled "{{…}}". */
const complete = (s: string) => s.trim() !== '' && !/\{\{|^kinds\.|^notifications:/.test(s);

describe.each(['vi', 'en'] as const)('inbox texts (%s)', (lng) => {
  it.each(NOTIFICATION_KINDS)('%s has a title, a body and an action, with and without data', async (kind) => {
    for (const hidden of [false, true]) {
      const text = await makeText(lng, hidden);
      for (const params of [PARAMS[kind] ?? {}, {}]) {
        const { title, body, action } = text({ kind, params });
        expect([title, body, action].every(complete)).toBe(true);
      }
    }
  });

  it('has a settings row for every topic', () => {
    const topics = (lng === 'vi' ? vi : en).notifications.settings.topics;
    for (const topic of NOTIFICATION_TOPICS) expect(complete(topics[topic].label) && complete(topics[topic].sub)).toBe(true);
  });
});

describe('a holiday (WRK-48)', () => {
  const HOLIDAYS = [
    { holiday: 'tet', from: '2027-02-04', to: '2027-02-10', sessions: 5, name: 'Upper' },
    { holiday: 'hung_kings', from: '2027-04-16', to: '2027-04-16', sessions: 1, name: 'Upper' },
  ];

  it('says the same in the inbox as in the push', async () => {
    const inbox = await makeText('vi');
    for (const params of HOLIDAYS) {
      const { title, body } = inbox({ kind: 'workout_reminder', params });
      expect({ title, body }).toEqual(notifications.pushText('workout_reminder', params, { locale: 'vi', hideScores: false }));
    }
  });

  it.each(['vi', 'en'] as const)('has the same holiday names as the push (%s)', (lng) => {
    expect((lng === 'vi' ? vi : en).notifications.holidays).toEqual(notifications.HOLIDAY_NAMES[lng]);
  });

  it('opens the day of its first session', () => {
    expect(safeLink('/train?date=2027-02-05')).toBe('/train?date=2027-02-05');
    expect(safeLink('/train?date=2027-02-05&x=//a')).toBeNull();
  });
});

describe('a note and the weekly meeting', () => {
  const NOTES = [
    { title: 'Đón con', time: '17:30', date: '2027-01-05', today: true },
    { title: 'Đi chợ', time: '08:00', date: '2027-01-06', today: false },
    { title: 'Trả sách', time: null, date: '2027-01-05', today: true },
    { title: 'Trả sách', time: null, date: '2027-01-06', today: false },
    {},
  ];

  it.each(['vi', 'en'] as const)('say the same as their push (%s)', async (locale) => {
    const text = await makeText(locale);
    const both = (kind: 'note_reminder' | 'weekly_meeting', params: Record<string, unknown>) => {
      const { title, body } = text({ kind, params });
      expect({ title, body }).toEqual(notifications.pushText(kind, params, { locale, hideScores: false }));
    };
    for (const params of NOTES) both('note_reminder', params);
    both('weekly_meeting', {});
  });

  it('open their own pages, and a note is a reminder', () => {
    expect(safeLink('/notes')).toBe('/notes');
    expect(safeLink('/plan/meeting')).toBe('/plan/meeting');
    expect(safeLink('/calendar')).toBe('/calendar');
    expect([categoryOf('note_reminder'), categoryOf('weekly_meeting')]).toEqual(['reminders', 'coach']);
  });
});

describe('the two new kinds', () => {
  it('asks about two light days with their dates', async () => {
    const text = await makeText('vi');
    expect(text({ kind: 'intake_check', params: PARAMS.intake_check! }).body).toBe(
      'Ngày 5/1 và 6/1 dưới mức tối thiểu. Bạn quên ghi món nào, hay ăn ít hơn mọi khi?',
    );
    expect(text({ kind: 'intake_check', params: { from: 'x' } }).body).toBe('Bạn quên ghi món nào, hay ăn ít hơn mọi khi?');
  });

  it('shows the calorie proposal only when numbers are not hidden', async () => {
    const params = PARAMS.tdee_proposed!;
    expect((await makeText('vi'))({ kind: 'tdee_proposed', params }).body).toContain('2.400 → 2.250 kcal');
    for (const lng of ['vi', 'en'] as const) {
      const { title, body } = (await makeText(lng, true))({ kind: 'tdee_proposed', params });
      expect(`${title} ${body}`).not.toMatch(/\d/);
    }
  });

  it('has an icon and a link the app may open', () => {
    expect(KIND_ICON.intake_check.symbol).toBe('fork.knife');
    expect(KIND_ICON.tdee_proposed.symbol).toBe('chart.line.uptrend.xyaxis');
    expect(safeLink('/today')).toBe('/today');
    expect(safeLink('/plan')).toBe('/plan');
  });
});
