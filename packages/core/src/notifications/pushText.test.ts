import { NOTIFICATION_KINDS, REMINDER_KINDS, TIMER_PUSH_KINDS, isNotificationKind, isReminderKind, isTimerPushKind, topicOf, NOTIFICATION_TOPICS } from './kinds';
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
    const target = pushText('target_adjusted', { kcal: 1850, from: '2026-12-21' }, { locale: 'en', hideScores: false });
    expect(`${target.title} ${target.body}`).not.toMatch(/1850|1,850/);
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
