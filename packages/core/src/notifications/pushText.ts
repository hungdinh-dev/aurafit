import type { HolidayCode } from '../time/holidays';
import type { NotificationKind, TimerPushKind } from './kinds';

/**
 * Text of a push notification (NTF-03). The inbox renders its own, richer text in the app
 * (apps/mobile/src/features/notifications/text.ts); a push is written by the server and shows on
 * the lock screen, so it is short and **never carries health numbers** (kcal, weight, water
 * amounts – NTF-04 "ẩn số liệu trên màn khoá"), whatever the hide-numbers setting says. Streak and
 * level are shown unless the user hides scores (COA-10). A note (NOT-01) shows the words of its owner.
 */
export type PushLocale = 'vi' | 'en';

export interface PushText {
  title: string;
  body: string;
}

export interface PushTextOptions {
  locale: PushLocale;
  /** coach_settings.hide_scores. */
  hideScores: boolean;
}

export function pushLocale(value: string | null | undefined): PushLocale {
  return value === 'en' ? 'en' : 'vi';
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : null);
/** A display name from `params` (friend requests): one line, no control characters, ≤ 40 chars. */
function cleanName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const name = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return name === '' ? null : name.slice(0, 40);
}

/** Longest note on a lock screen (our own rule). */
const NOTE_CHARS = 80;

/** A note as its owner typed it: one line, no control or text-direction characters, cut at a word. */
function noteTitle(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const title = v
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (title.length <= NOTE_CHARS) return title === '' ? null : title;
  const room = NOTE_CHARS - 1; // for "…"
  const space = title.lastIndexOf(' ', room);
  // A first word that fills the line is cut inside, but not through an emoji.
  const cut = space > 0 ? title.slice(0, space) : title.slice(0, room).replace(/[\ud800-\udbff]$/, '');
  return `${cut.replace(/[\s,;:.–—-]+$/, '')}…`;
}

/** "HH:MM" from `params` (workout and note reminders), else null. */
function clock(v: unknown): string | null {
  return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null;
}

/** Names of the public holidays (WRK-48); the app has the same ones in i18n, `notifications:holidays`. */
export const HOLIDAY_NAMES: Record<PushLocale, Record<HolidayCode, string>> = {
  vi: {
    new_year: 'Tết Dương lịch',
    tet: 'Tết Âm lịch',
    hung_kings: 'Giỗ Tổ Hùng Vương',
    victory_labour: '30/4 và 1/5',
    national: 'Quốc khánh 2/9',
    culture: 'Ngày Văn hóa Việt Nam',
  },
  en: {
    new_year: 'New Year’s Day',
    tet: 'Lunar New Year (Tết)',
    hung_kings: 'Hùng Kings’ Festival',
    victory_labour: 'April 30 and May 1',
    national: 'National Day',
    culture: 'Vietnam Culture Day',
  },
};

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The holiday of a `workout_reminder` (WRK-48), or null when it is the reminder of a start time. */
function holidayOf(p: Params, locale: PushLocale): { name: string; until: string | null; sessions: number; session: string | null } | null {
  const names = HOLIDAY_NAMES[locale];
  if (typeof p.holiday !== 'string' || !Object.hasOwn(names, p.holiday)) return null;
  const to = typeof p.to === 'string' && p.to !== p.from ? /^\d{4}-(\d{2})-(\d{2})$/.exec(p.to) : null;
  const month = Number(to?.[1]);
  const until = !to || !MONTHS_EN[month - 1] ? null : locale === 'vi' ? `${Number(to[2])}/${month}` : `${MONTHS_EN[month - 1]} ${Number(to[2])}`;
  return { name: names[p.holiday as HolidayCode], until, sessions: num(p.sessions) ?? 1, session: cleanName(p.name) };
}

type Params = Record<string, unknown>;
type Render = (p: Params, hideScores: boolean) => PushText;

const VI: Record<NotificationKind, Render> = {
  meal_reminder: () => ({ title: 'Bữa trưa đâu rồi?', body: 'Chưa thấy bữa trưa hôm nay. Ghi nhanh một món để giữ số liệu nha.' }),
  intake_check: () => ({ title: 'Hai ngày liền ghi khá ít', body: 'Bạn quên ghi món nào, hay ăn ít hơn mọi khi? Mở app để xem lại.' }),
  water_reminder: () => ({ title: 'Uống thêm nước nhé', body: 'Đang chậm hơn nhịp trong ngày một chút. Một ly nữa là bắt kịp.' }),
  weigh_reminder: (p) => {
    const days = num(p.days);
    return {
      title: 'Cân sáng nay?',
      body: days ? `Đã ${days} ngày chưa cân. Cân ngay sau khi thức dậy để xu hướng chính xác hơn.` : 'Cân ngay sau khi thức dậy để xu hướng chính xác hơn.',
    };
  },
  workout_reminder: (p) => {
    const h = holidayOf(p, 'vi');
    if (h) {
      const what = h.sessions === 1 && h.session ? `buổi ${h.session}` : `${h.sessions} buổi tập`;
      return {
        title: `Mai nghỉ lễ: ${h.name}`,
        body: `${h.until ? `Nghỉ đến ${h.until}, lịch có ${what}.` : `Lịch của bạn có ${what}.`} Tập ở nhà, dời buổi hay nghỉ đều được.`,
      };
    }
    const name = cleanName(p.name);
    const time = clock(p.time);
    return {
      title: name ? `Sắp đến giờ tập ${name}` : 'Sắp đến giờ tập',
      body: time ? `Buổi tập bắt đầu lúc ${time}. Khởi động nhẹ rồi vào thôi.` : 'Khởi động nhẹ rồi vào buổi tập thôi.',
    };
  },
  note_reminder: (p) => {
    const time = clock(p.time);
    const tomorrow = p.today === false;
    return {
      title: noteTitle(p.title) ?? 'Bạn có một việc cần nhớ',
      body: time ? (tomorrow ? `Ngày mai lúc ${time}` : `Lúc ${time}`) : tomorrow ? 'Việc của ngày mai' : 'Việc của hôm nay',
    };
  },
  streak_milestone: (p, hide) => {
    const streak = num(p.streak);
    return { title: hide || !streak ? 'Mốc streak mới!' : `Streak ${streak} ngày!`, body: 'Giữ nhịp này nhé. Mỗi ngày đạt là thêm một bước tới mục tiêu.' };
  },
  streak_protected: () => ({ title: 'Khiên đã giữ streak', body: 'Có một ngày chưa đạt, một khiên đã được dùng để streak không bị đứt.' }),
  level_up: (p, hide) => {
    const level = num(p.level);
    return { title: hide || !level ? 'Lên cấp mới' : `Lên cấp ${level}`, body: 'XP tích luỹ đã đủ để lên cấp.' };
  },
  badge_earned: () => ({ title: 'Huy hiệu mới', body: 'Huy hiệu đã nằm trong Hồ sơ.' }),
  aura_tier_up: () => ({ title: 'Aura lên bậc mới', body: 'Các chỉ số 30 ngày qua đều tiến bộ. Cứ đều đặn như vậy.' }),
  perfect_week: () => ({ title: 'Tuần hoàn hảo', body: '7/7 ngày đạt mục tiêu trong tuần.' }),
  boss_spawned: (p) => {
    const hits = num(p.hits);
    return {
      title: 'Boss tuần xuất hiện',
      body: hits ? `Cần ${hits} đòn để hạ boss. Mỗi ngày đạt điều kiện là một đòn.` : 'Mỗi ngày đạt điều kiện là một đòn.',
    };
  },
  boss_defeated: () => ({ title: 'Đã hạ boss tuần', body: 'Phần thưởng: mảnh khiên, huy hiệu và phụ kiện mới.' }),
  target_adjusted: () => ({ title: 'Mục tiêu tuần mới đã sẵn sàng', body: 'Dựa trên cân nặng và ăn uống 2 tuần qua.' }),
  tdee_proposed: () => ({ title: 'Có đề nghị mức calo mới', body: 'Dựa trên cân nặng và ăn uống gần đây. Bạn xem rồi quyết định.' }),
  weekly_meeting: () => ({ title: 'Buổi hẹn tuần đã sẵn sàng', body: 'Khoảng 2 phút: xem tuần này khá hơn ở đâu và chọn việc cho tuần tới.' }),
  friend_request: (p) => {
    const name = cleanName(p.name);
    return { title: name ? `${name} muốn kết bạn` : 'Có lời mời kết bạn mới', body: 'Mở Bạn bè để chấp nhận hoặc từ chối.' };
  },
  friend_accepted: (p) => {
    const name = cleanName(p.name);
    return { title: name ? `${name} đã chấp nhận lời mời` : 'Lời mời kết bạn đã được chấp nhận', body: 'Hai bạn đã là bạn bè.' };
  },
};

const EN: Record<NotificationKind, Render> = {
  meal_reminder: () => ({ title: 'Where is lunch?', body: 'No lunch logged yet today. Add it quickly to keep your log complete.' }),
  intake_check: () => ({ title: 'Two light days in a row', body: 'Was something not logged, or did you eat less than usual? Open the app to check.' }),
  water_reminder: () => ({ title: 'Time for some water', body: 'You are a little behind today’s pace. One more glass catches up.' }),
  weigh_reminder: (p) => {
    const days = num(p.days);
    return {
      title: 'Weigh in this morning?',
      body: days ? `${days} ${days === 1 ? 'day' : 'days'} without a weigh-in. Weigh right after waking for a steadier trend.` : 'Weigh right after waking for a steadier trend.',
    };
  },
  workout_reminder: (p) => {
    const h = holidayOf(p, 'en');
    if (h) {
      const what = h.sessions === 1 && h.session ? `${h.session} is` : `${h.sessions} ${h.sessions === 1 ? 'workout is' : 'workouts are'}`;
      return {
        title: `Holiday tomorrow: ${h.name}`,
        body: `${what} planned${h.until ? ` until ${h.until}` : ''}. Train at home, move it or rest: your call.`,
      };
    }
    const name = cleanName(p.name);
    const time = clock(p.time);
    return {
      title: name ? `${name} starts soon` : 'Your workout starts soon',
      body: time ? `Your session starts at ${time}. Warm up and get going.` : 'Warm up and get going.',
    };
  },
  note_reminder: (p) => {
    const time = clock(p.time);
    const tomorrow = p.today === false;
    return {
      title: noteTitle(p.title) ?? 'You have something to remember',
      body: time ? (tomorrow ? `Tomorrow at ${time}` : `At ${time}`) : tomorrow ? 'Your note for tomorrow' : 'Your note for today',
    };
  },
  streak_milestone: (p, hide) => {
    const streak = num(p.streak);
    return { title: hide || !streak ? 'New streak milestone!' : `${streak}-day streak!`, body: 'Keep this rhythm. Every good day is one more step to your goal.' };
  },
  streak_protected: () => ({ title: 'A shield kept your streak', body: 'One day missed the mark, so a shield was used to keep the streak alive.' }),
  level_up: (p, hide) => {
    const level = num(p.level);
    return { title: hide || !level ? 'Level up' : `Level ${level}`, body: 'You earned enough XP to level up.' };
  },
  badge_earned: () => ({ title: 'New badge', body: 'The badge is now in your Profile.' }),
  aura_tier_up: () => ({ title: 'Aura reached a new tier', body: 'Your last 30 days improved across the board. Keep it steady.' }),
  perfect_week: () => ({ title: 'Perfect week', body: '7 of 7 days on target this week.' }),
  boss_spawned: (p) => {
    const hits = num(p.hits);
    return {
      title: 'The weekly boss is here',
      body: hits ? `${hits} ${hits === 1 ? 'hit' : 'hits'} to beat it. Every qualifying day is one hit.` : 'Every qualifying day is one hit.',
    };
  },
  boss_defeated: () => ({ title: 'Weekly boss defeated', body: 'Rewards: a shield shard, a badge and a new accessory.' }),
  target_adjusted: () => ({ title: 'Your new weekly target is ready', body: 'Based on your weight and intake over the last 2 weeks.' }),
  tdee_proposed: () => ({ title: 'A new calorie target is suggested', body: 'Based on your recent weight and food log. Have a look, then decide.' }),
  weekly_meeting: () => ({ title: 'Your weekly review is ready', body: 'About 2 minutes: see what got better this week and pick what to do next week.' }),
  friend_request: (p) => {
    const name = cleanName(p.name);
    return { title: name ? `${name} wants to be friends` : 'New friend request', body: 'Open Friends to accept or decline.' };
  },
  friend_accepted: (p) => {
    const name = cleanName(p.name);
    return { title: name ? `${name} accepted your request` : 'Friend request accepted', body: 'You are now friends.' };
  },
};

/** Title and body of the push for one inbox notification. */
export function pushText(kind: NotificationKind, params: Params | null | undefined, options: PushTextOptions): PushText {
  const table = options.locale === 'en' ? EN : VI;
  return table[kind](params ?? {}, options.hideScores);
}

/**
 * Several notifications waiting for the same person (after quiet hours, NTF-02 "gộp tóm tắt"):
 * one push with the first one's title and a count, instead of a burst.
 */
export function digestPushText(first: PushText, more: number, locale: PushLocale): PushText {
  if (more <= 0) return first;
  const body =
    locale === 'en'
      ? `And ${more} more ${more === 1 ? 'notification' : 'notifications'} in your inbox.`
      : `Và ${more} thông báo khác trong hộp thư.`;
  return { title: first.title, body };
}

const TIMER: Record<PushLocale, Record<Exclude<TimerPushKind, 'workout_idle'>, PushText>> = {
  vi: {
    rest_done: { title: 'Hết giờ nghỉ', body: 'Vào set tiếp theo thôi!' },
    focus_done: { title: 'Hết phiên tập trung', body: 'Nghỉ 5 phút rồi quay lại nhé.' },
  },
  en: {
    rest_done: { title: 'Rest is over', body: 'Time for your next set!' },
    focus_done: { title: 'Focus session finished', body: 'Take a 5-minute break, then come back.' },
  },
};

/** Details of a `workout_idle` push, as the app stored them (`scheduled_pushes.params`). */
export interface TimerPushParams {
  /** Name of the planned session ("Pull"); absent for a quick one. */
  title?: unknown;
  /** Minutes without a set. */
  minutes?: unknown;
}

const TITLE_MAX = 40;

function idleText(locale: PushLocale, params: TimerPushParams): PushText {
  const name = typeof params.title === 'string' ? params.title.trim().slice(0, TITLE_MAX) : '';
  const minutes = typeof params.minutes === 'number' && params.minutes > 0 ? Math.round(params.minutes) : null;
  if (locale === 'en') {
    return {
      title: name ? `${name} is still running` : 'Your workout is still running',
      body: `${minutes ? `No new set for ${minutes} minutes` : 'No new set for a while'}. If you are done, tap to finish the workout.`,
    };
  }
  return {
    title: name ? `${/^buổi\b/i.test(name) ? '' : 'Buổi '}${name} còn đang chạy` : 'Buổi tập còn đang chạy',
    body: `${minutes ? `${minutes} phút` : 'Đã lâu'} chưa có set mới. Tập xong rồi thì chạm để kết thúc buổi.`,
  };
}

export function timerPushText(kind: TimerPushKind, locale: PushLocale, params: TimerPushParams = {}): PushText {
  return kind === 'workout_idle' ? idleText(locale, params) : TIMER[locale][kind];
}

/** "Gửi thử" in the notification settings. */
export function testPushText(locale: PushLocale): PushText {
  return locale === 'en'
    ? { title: 'Push notifications work', body: 'This device will get reminders even when the app is closed.' }
    : { title: 'Thông báo đẩy đã hoạt động', body: 'Máy này sẽ nhận nhắc nhở cả khi không mở app.' };
}

/** Inbox notifications that wait too long are not pushed any more (they stay in the inbox). */
export const PUSH_MAX_AGE_MS = 12 * 3_600_000;
/** A reminder is about "now": after 3 hours it is dropped instead of pushed. */
export const REMINDER_PUSH_MAX_AGE_MS = 3 * 3_600_000;

/**
 * Declarative Web Push message (https://webkit.org/blog/16535/meet-declarative-web-push/): iOS
 * 18.4+ shows it without running the service worker; older iOS, Android and desktop get the same
 * JSON in the worker's `push` event (public/sw.js), which shows it itself.
 */
export interface DeclarativePush {
  web_push: 8030;
  notification: {
    title: string;
    body: string;
    /** Absolute URL opened by a tap. Required by the format. */
    navigate: string;
    lang: string;
    dir: 'ltr';
    silent: false;
    tag?: string;
    /** Number on the Home Screen icon (unread inbox notifications). */
    app_badge?: string;
  };
}

export function declarativePush(input: {
  text: PushText;
  /** Origin of the installed app, e.g. https://example.pages.dev (no trailing slash). */
  origin: string;
  /** In-app route starting with "/". */
  link: string;
  locale: PushLocale;
  tag?: string;
  badge?: number | null;
}): DeclarativePush {
  const link = input.link.startsWith('/') && !input.link.startsWith('//') ? input.link : '/';
  const notification: DeclarativePush['notification'] = {
    title: input.text.title,
    body: input.text.body,
    navigate: `${input.origin.replace(/\/+$/, '')}${link}`,
    lang: input.locale === 'en' ? 'en-US' : 'vi-VN',
    dir: 'ltr',
    silent: false,
  };
  if (input.tag) notification.tag = input.tag;
  if (input.badge != null && Number.isFinite(input.badge) && input.badge > 0) {
    notification.app_badge = String(Math.min(999, Math.round(input.badge)));
  }
  return { web_push: 8030, notification };
}
