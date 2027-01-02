import {
  EXACT_TIME_KINDS,
  NOTIFICATION_KINDS,
  NOTIFICATION_TOPICS,
  REMINDER_KINDS,
  TIMER_PUSH_KINDS,
  isExactTimeKind,
  isNotificationKind,
  isReminderKind,
  isTimerPushKind,
  topicOf,
} from './kinds';
import { declarativePush, digestPushText, pushLocale, pushText, testPushText, timerPushText } from './pushText';

describe('kinds', () => {
  it('maps every kind to a known topic', () => {
    for (const kind of NOTIFICATION_KINDS) expect(NOTIFICATION_TOPICS).toContain(topicOf(kind));
  });
  it('recognises kinds, reminders and timers', () => {
    expect(isNotificationKind('level_up')).toBe(true);
    expect(isNotificationKind('rest_done')).toBe(false);
    expect(REMINDER_KINDS.every(isReminderKind)).toBe(true);
    expect(isReminderKind('level_up')).toBe(false);
    expect(TIMER_PUSH_KINDS.every(isTimerPushKind)).toBe(true);
    expect(isTimerPushKind('meal_reminder')).toBe(false);
  });
  it('gives notes their own switch and puts the weekly meeting with the weekly ones', () => {
    expect(NOTIFICATION_TOPICS).toEqual(['meal', 'water', 'weigh', 'workout', 'notes', 'achievements', 'boss', 'weekly', 'friends']);
    expect(topicOf('note_reminder')).toBe('notes');
    expect(topicOf('weekly_meeting')).toBe('weekly');
    expect(isNotificationKind('note_reminder')).toBe(true);
    expect(isNotificationKind('weekly_meeting')).toBe(true);
  });
  it('treats only the reminder of a note as a time the user set', () => {
    expect(EXACT_TIME_KINDS).toEqual(['note_reminder']);
    expect(NOTIFICATION_KINDS.filter(isExactTimeKind)).toEqual(['note_reminder']);
    expect(isExactTimeKind('rest_done')).toBe(false);
    // The app may not write it, and it does not count as one of the day's reminders.
    expect(isReminderKind('note_reminder')).toBe(false);
    expect(REMINDER_KINDS).toEqual(['meal_reminder', 'water_reminder', 'weigh_reminder', 'workout_reminder']);
  });
});

describe('pushText', () => {
  it('has a non-empty title and body for every kind in both languages, even without params', () => {
    for (const locale of ['vi', 'en'] as const) {
      for (const kind of NOTIFICATION_KINDS) {
        for (const params of [{}, null, { streak: 'x', level: -1, name: 42, hits: NaN }]) {
          const text = pushText(kind, params, { locale, hideScores: false });
          expect(text.title.trim()).not.toBe('');
          expect(text.body.trim()).not.toBe('');
          expect(`${text.title}${text.body}`).not.toMatch(/undefined|null|NaN|\{\{/);
        }
      }
    }
  });

  it('never puts health numbers on the lock screen', () => {
    const water = pushText('water_reminder', { ml: 1250, targetMl: 2600 }, { locale: 'vi', hideScores: false });
    expect(`${water.title} ${water.body}`).not.toMatch(/1250|2600|1,25|2,6/);
    for (const kind of ['target_adjusted', 'tdee_proposed', 'intake_check'] as const) {
      const target = pushText(kind, { kcal: 1850, tdeeTo: 1850, from: '2026-12-21' }, { locale: 'en', hideScores: false });
      expect(`${target.title} ${target.body}`).not.toMatch(/1850|1,850/);
    }
  });

  it('shows streak and level unless scores are hidden', () => {
    expect(pushText('streak_milestone', { streak: 30 }, { locale: 'vi', hideScores: false }).title).toBe('Streak 30 ngày!');
    expect(pushText('streak_milestone', { streak: 30 }, { locale: 'vi', hideScores: true }).title).toBe('Mốc streak mới!');
    expect(pushText('level_up', { level: 7 }, { locale: 'en', hideScores: false }).title).toBe('Level 7');
    expect(pushText('level_up', { level: 7 }, { locale: 'en', hideScores: true }).title).toBe('Level up');
  });

  it('uses the friend name when there is one, cleaned and shortened', () => {
    expect(pushText('friend_request', { name: 'Minh Anh' }, { locale: 'vi', hideScores: false }).title).toBe('Minh Anh muốn kết bạn');
    expect(pushText('friend_request', { name: '  ' }, { locale: 'vi', hideScores: false }).title).toBe('Có lời mời kết bạn mới');
    const odd = pushText('friend_accepted', { name: `Line\nbreak ${'x'.repeat(80)}` }, { locale: 'en', hideScores: false }).title;
    expect(odd).not.toMatch(/\n/);
    expect(odd.length).toBeLessThanOrEqual(40 + ' accepted your request'.length);
  });

  it('names the workout and its start time', () => {
    expect(pushText('workout_reminder', { name: 'Pull', time: '18:00' }, { locale: 'vi', hideScores: false })).toEqual({
      title: 'Sắp đến giờ tập Pull',
      body: 'Buổi tập bắt đầu lúc 18:00. Khởi động nhẹ rồi vào thôi.',
    });
    expect(pushText('workout_reminder', { name: 'Upper A', time: '06:30' }, { locale: 'en', hideScores: false }).title).toBe(
      'Upper A starts soon'
    );
    const bad = pushText('workout_reminder', { name: ' ', time: '25:00' }, { locale: 'en', hideScores: false });
    expect(bad).toEqual({ title: 'Your workout starts soon', body: 'Warm up and get going.' });
  });

  it('pluralises English counts', () => {
    expect(pushText('weigh_reminder', { days: 1 }, { locale: 'en', hideScores: false }).body).toMatch(/^1 day without/);
    expect(pushText('weigh_reminder', { days: 4 }, { locale: 'en', hideScores: false }).body).toMatch(/^4 days without/);
    expect(pushText('boss_spawned', { hits: 5 }, { locale: 'vi', hideScores: false }).body).toMatch(/^Cần 5 đòn/);
  });
});

describe('note_reminder', () => {
  const text = (params: Record<string, unknown>, locale: 'vi' | 'en' = 'vi') => pushText('note_reminder', params, { locale, hideScores: false });
  const date = '2026-12-30';

  it('shows the note and its time', () => {
    expect(text({ title: 'Đi chợ mua trứng', time: '08:00', date, today: true })).toEqual({ title: 'Đi chợ mua trứng', body: 'Lúc 08:00' });
    expect(text({ title: 'Đi chợ mua trứng', time: '08:00', date, today: false }).body).toBe('Ngày mai lúc 08:00');
    expect(text({ title: 'Đóng tiền nhà', time: null, date, today: true }).body).toBe('Việc của hôm nay');
    expect(text({ title: 'Đóng tiền nhà', time: null, date, today: false }).body).toBe('Việc của ngày mai');
  });

  it('says the same in English', () => {
    expect(text({ title: 'Buy eggs', time: '08:00', date, today: true }, 'en')).toEqual({ title: 'Buy eggs', body: 'At 08:00' });
    expect(text({ title: 'Buy eggs', time: '08:00', date, today: false }, 'en').body).toBe('Tomorrow at 08:00');
    expect(text({ title: 'Pay the rent', time: null, date, today: true }, 'en').body).toBe('Your note for today');
    expect(text({ title: 'Pay the rent', time: null, date, today: false }, 'en').body).toBe('Your note for tomorrow');
  });

  it('has a title when the note has none', () => {
    for (const title of [undefined, null, '', ' \n ', 42]) {
      expect(text({ title, time: '25:00', today: true })).toEqual({ title: 'Bạn có một việc cần nhớ', body: 'Việc của hôm nay' });
      expect(text({ title, today: true }, 'en').title).toBe('You have something to remember');
    }
  });

  it('keeps the note on one line without control characters', () => {
    expect(text({ title: 'Gọi\nmẹ\u0007\t lúc\u0085 về' }).title).toBe('Gọi mẹ lúc về');
    // Direction marks could turn the text of the lock screen around; the joiner of an emoji stays.
    expect(text({ title: '\u202eGọi mẹ\u2069' }).title).toBe('Gọi mẹ');
    expect(text({ title: '👨\u200d👩\u200d👧 đón con' }).title).toBe('👨\u200d👩\u200d👧 đón con');
  });

  it('cuts a long note at a word, 80 characters at most', () => {
    const exact = `${'mua '.repeat(19)}sữa.`;
    expect(exact).toHaveLength(80);
    expect(text({ title: exact }).title).toBe(exact);
    const long = text({ title: 'mua trứng '.repeat(12) }).title;
    expect(long).toBe(`${'mua trứng '.repeat(7)}mua trứng…`);
    expect(long.length).toBeLessThanOrEqual(80);
    expect(text({ title: `Mua sữa, ${'trứng, '.repeat(20)}` }).title).toMatch(/trứng…$/);
    // One word longer than the limit is cut inside, never through an emoji.
    expect(text({ title: 'a'.repeat(120) }).title).toBe(`${'a'.repeat(79)}…`);
    expect(text({ title: '🥚'.repeat(60) }).title).toBe(`${'🥚'.repeat(39)}…`);
  });

  it('reads a missing day as today', () => {
    expect(text({ title: 'Họp', time: '09:30' }).body).toBe('Lúc 09:30');
  });
});

describe('weekly_meeting', () => {
  it('invites without a number from the week', () => {
    const params = { week_start: '2026-12-21', kcal: 1850 };
    expect(pushText('weekly_meeting', params, { locale: 'vi', hideScores: false })).toEqual({
      title: 'Buổi hẹn tuần đã sẵn sàng',
      body: 'Khoảng 2 phút: xem tuần này khá hơn ở đâu và chọn việc cho tuần tới.',
    });
    expect(pushText('weekly_meeting', params, { locale: 'en', hideScores: false })).toEqual({
      title: 'Your weekly review is ready',
      body: 'About 2 minutes: see what got better this week and pick what to do next week.',
    });
  });
});

describe('digest, timers, test push', () => {
  it('keeps a single notification as is and counts the rest', () => {
    const first = { title: 'Lên cấp 7', body: 'XP tích luỹ đã đủ để lên cấp.' };
    expect(digestPushText(first, 0, 'vi')).toEqual(first);
    expect(digestPushText(first, 2, 'vi')).toEqual({ title: 'Lên cấp 7', body: 'Và 2 thông báo khác trong hộp thư.' });
    expect(digestPushText(first, 1, 'en').body).toBe('And 1 more notification in your inbox.');
    expect(digestPushText(first, 3, 'en').body).toBe('And 3 more notifications in your inbox.');
  });
  it('has timer and test texts in both languages', () => {
    for (const locale of ['vi', 'en'] as const) {
      for (const kind of TIMER_PUSH_KINDS) expect(timerPushText(kind, locale).title).not.toBe('');
      expect(testPushText(locale).body).not.toBe('');
    }
    expect(timerPushText('rest_done', 'vi').title).toBe('Hết giờ nghỉ');
    expect(timerPushText('workout_idle', 'vi', { title: 'Pull', minutes: 45 })).toMatchObject({
      title: 'Buổi Pull còn đang chạy',
      body: '45 phút chưa có set mới. Tập xong rồi thì chạm để kết thúc buổi.',
    });
    // Values the server cannot read never end up in the text.
    for (const params of [{}, { title: 7, minutes: 'x' }]) {
      const { title, body } = timerPushText('workout_idle', 'en', params);
      expect(title).toBe('Your workout is still running');
      expect(body).not.toMatch(/undefined|NaN|x min/);
    }
  });
  it('falls back to Vietnamese for unknown locales', () => {
    expect(pushLocale('en')).toBe('en');
    expect(pushLocale('fr')).toBe('vi');
    expect(pushLocale(null)).toBe('vi');
  });
});

describe('declarativePush', () => {
  const text = { title: 'Bữa trưa đâu rồi?', body: 'Chưa thấy bữa trưa hôm nay.' };

  it('builds the Declarative Web Push JSON', () => {
    expect(declarativePush({ text, origin: 'https://app.example.test/', link: '/food/add', locale: 'vi', tag: 'n-1', badge: 3 })).toEqual({
      web_push: 8030,
      notification: {
        title: text.title,
        body: text.body,
        navigate: 'https://app.example.test/food/add',
        lang: 'vi-VN',
        dir: 'ltr',
        silent: false,
        tag: 'n-1',
        app_badge: '3',
      },
    });
  });

  it('leaves out the badge when there is nothing unread and caps large counts', () => {
    expect(declarativePush({ text, origin: 'https://a.test', link: '/today', locale: 'en', badge: 0 }).notification).not.toHaveProperty('app_badge');
    expect(declarativePush({ text, origin: 'https://a.test', link: '/today', locale: 'en' }).notification).not.toHaveProperty('tag');
    expect(declarativePush({ text, origin: 'https://a.test', link: '/today', locale: 'en', badge: 12345 }).notification.app_badge).toBe('999');
    expect(declarativePush({ text, origin: 'https://a.test', link: '/today', locale: 'en' }).notification.lang).toBe('en-US');
  });

  it('only ever navigates inside the app', () => {
    expect(declarativePush({ text, origin: 'https://a.test', link: 'https://evil.test/x', locale: 'vi' }).notification.navigate).toBe('https://a.test/');
    expect(declarativePush({ text, origin: 'https://a.test', link: '//evil.test/x', locale: 'vi' }).notification.navigate).toBe('https://a.test/');
    expect(declarativePush({ text, origin: 'https://a.test', link: '', locale: 'vi' }).notification.navigate).toBe('https://a.test/');
  });
});

describe('a holiday (WRK-48)', () => {
  const text = (params: Record<string, unknown>, locale: 'vi' | 'en' = 'vi') => pushText('workout_reminder', params, { locale, hideScores: false });
  const tet = { holiday: 'tet', from: '2027-02-04', to: '2027-02-10', sessions: 5, name: 'Upper' };
  const hung = { holiday: 'hung_kings', from: '2027-04-16', to: '2027-04-16', sessions: 1, name: 'Upper' };

  it('names a one-day holiday and its session', () => {
    expect(text(hung)).toEqual({
      title: 'Mai nghỉ lễ: Giỗ Tổ Hùng Vương',
      body: 'Lịch của bạn có buổi Upper. Tập ở nhà, dời buổi hay nghỉ đều được.',
    });
    expect(text(hung, 'en').body).toBe('Upper is planned. Train at home, move it or rest: your call.');
  });

  it('says how long a longer one lasts and how many sessions it holds', () => {
    expect(text(tet)).toEqual({
      title: 'Mai nghỉ lễ: Tết Âm lịch',
      body: 'Nghỉ đến 10/2, lịch có 5 buổi tập. Tập ở nhà, dời buổi hay nghỉ đều được.',
    });
    expect(text(tet, 'en').body).toMatch(/^5 workouts are planned until Feb 10\./);
  });

  it('falls back to the ordinary text for an unknown holiday', () => {
    expect(text({ ...tet, holiday: 'toString' }).title).toBe('Sắp đến giờ tập Upper');
  });
});
