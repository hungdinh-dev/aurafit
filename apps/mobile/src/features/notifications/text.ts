import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { useFormat, type Formatter } from '@/features/coach/lib/format';
import { useHideNumbers } from '@/features/rest/api';

import type { AppNotification } from './api';

export type NotificationText = { title: string; body: string; action: string };

type TextContext = {
  t: TFunction<['notifications', 'coach']>;
  fmt: Formatter;
  hideNumbers: boolean;
  hideScores: boolean;
};

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Renders a notification from its kind + params in the current language. Respects COA-10:
 * kcal / water amounts when `hideNumbers`, streak / level / Aura when `hideScores`.
 */
export function useNotificationText(): (n: Pick<AppNotification, 'kind' | 'params'>) => NotificationText {
  const { t } = useTranslation(['notifications', 'coach']);
  const fmt = useFormat();
  const { hideNumbers, hideScores } = useHideNumbers();
  return makeNotificationText({ t, fmt, hideNumbers, hideScores });
}

/** `useNotificationText` without hooks (tested for every kind). */
export function makeNotificationText({ t, fmt, hideNumbers, hideScores }: TextContext): (n: Pick<AppNotification, 'kind' | 'params'>) => NotificationText {
  const day = (v: unknown) => {
    const d = str(v);
    return d && DATE.test(d) ? fmt.dayMonth(d) : '';
  };
  const bossName = (v: unknown) => {
    const code = str(v);
    return code ? t(`coach:boss.codes.${code}.name` as 'coach:boss.codes.sugar_demon.name', { defaultValue: code }) : '';
  };
  const badgeName = (v: unknown): string | null => {
    const code = str(v);
    if (!code) return null;
    if (code.startsWith('boss_') && code !== 'boss_slayer' && code !== 'boss_slayer_10') {
      return t('notifications:badges.boss', { boss: bossName(code.slice('boss_'.length)) });
    }
    const name = t(`notifications:badges.${code}` as 'notifications:badges.streak_7', { defaultValue: '' });
    return name || null;
  };

  /** "Mai nghỉ lễ: …" (WRK-48): same words as the push (core pushText.ts). */
  const holidayText = (code: string, p: Record<string, unknown>): NotificationText => {
    const sessions = num(p.sessions) ?? 1;
    const name = str(p.name);
    const until = p.to !== p.from ? day(p.to) : '';
    const what =
      sessions === 1 && name
        ? t('notifications:kinds.workout_reminder.holiday.session', { name })
        : t('notifications:kinds.workout_reminder.holiday.sessions', { count: sessions });
    return {
      title: t('notifications:kinds.workout_reminder.holiday.title', {
        holiday: t(`notifications:holidays.${code}` as 'notifications:holidays.tet', { defaultValue: '' }),
      }),
      body: until
        ? t('notifications:kinds.workout_reminder.holiday.bodyUntil', { until, what })
        : t('notifications:kinds.workout_reminder.holiday.body', { what }),
      action: t('notifications:kinds.workout_reminder.holiday.action'),
    };
  };

  return (n) => {
    const p = n.params;
    switch (n.kind) {
      case 'meal_reminder':
        return {
          title: t('notifications:kinds.meal_reminder.title'),
          body: t('notifications:kinds.meal_reminder.body'),
          action: t('notifications:kinds.meal_reminder.action'),
        };
      case 'intake_check': {
        const from = day(p.from);
        const to = day(p.to);
        return {
          title: t('notifications:kinds.intake_check.title'),
          body:
            from && to
              ? t('notifications:kinds.intake_check.body', { from, to })
              : t('notifications:kinds.intake_check.bodyNoDates'),
          action: t('notifications:kinds.intake_check.action'),
        };
      }
      case 'water_reminder': {
        const ml = num(p.ml);
        const target = num(p.targetMl);
        return {
          title:
            hideNumbers || ml === null || target === null
              ? t('notifications:kinds.water_reminder.titleHidden')
              : t('notifications:kinds.water_reminder.title', { ml: fmt.liters(ml), target: `${fmt.liters(target)} L` }),
          body: t('notifications:kinds.water_reminder.body'),
          action: t('notifications:kinds.water_reminder.action'),
        };
      }
      case 'weigh_reminder':
        return {
          title: t('notifications:kinds.weigh_reminder.title'),
          body: t('notifications:kinds.weigh_reminder.body', { count: num(p.days) ?? 3 }),
          action: t('notifications:kinds.weigh_reminder.action'),
        };
      case 'workout_reminder': {
        const holiday = str(p.holiday);
        if (holiday) return holidayText(holiday, p);
        const name = str(p.name);
        const at = str(p.time);
        return {
          title: name
            ? t('notifications:kinds.workout_reminder.title', { name })
            : t('notifications:kinds.workout_reminder.titleNoName'),
          body: at
            ? t('notifications:kinds.workout_reminder.body', { time: at })
            : t('notifications:kinds.workout_reminder.bodyNoTime'),
          action: t('notifications:kinds.workout_reminder.action'),
        };
      }
      // Same words as the push (core pushText.ts): the two can be on screen together.
      case 'note_reminder': {
        const at = str(p.time);
        const day = p.today === false ? 'Tomorrow' : 'Today';
        return {
          title: str(p.title) ?? t('notifications:kinds.note_reminder.titleNoText'),
          body: at
            ? t(`notifications:kinds.note_reminder.at${day}`, { time: at })
            : t(`notifications:kinds.note_reminder.for${day}`),
          action: t('notifications:kinds.note_reminder.action'),
        };
      }
      case 'streak_milestone': {
        const streak = num(p.streak);
        return {
          title:
            hideScores || streak === null
              ? t('notifications:kinds.streak_milestone.titleHidden')
              : t('notifications:kinds.streak_milestone.title', { count: streak }),
          body: t('notifications:kinds.streak_milestone.body'),
          action: t('notifications:kinds.streak_milestone.action'),
        };
      }
      case 'streak_protected': {
        const streak = num(p.streak);
        return {
          title: t('notifications:kinds.streak_protected.title'),
          body:
            hideScores || streak === null
              ? t('notifications:kinds.streak_protected.bodyHidden', { date: day(p.date) })
              : t('notifications:kinds.streak_protected.body', { count: streak, date: day(p.date) }),
          action: t('notifications:kinds.streak_protected.action'),
        };
      }
      case 'level_up': {
        const level = num(p.level);
        return {
          title:
            hideScores || level === null
              ? t('notifications:kinds.level_up.titleHidden')
              : t('notifications:kinds.level_up.title', { level }),
          body: t('notifications:kinds.level_up.body'),
          action: t('notifications:kinds.level_up.action'),
        };
      }
      case 'badge_earned': {
        const badge = badgeName(p.code);
        return {
          title: badge
            ? t('notifications:kinds.badge_earned.title', { badge })
            : t('notifications:kinds.badge_earned.titleUnknown'),
          body: t('notifications:kinds.badge_earned.body'),
          action: t('notifications:kinds.badge_earned.action'),
        };
      }
      case 'aura_tier_up': {
        const tier = str(p.tier);
        return {
          title:
            hideScores || !tier
              ? t('notifications:kinds.aura_tier_up.titleHidden')
              : t('notifications:kinds.aura_tier_up.title', {
                  tier: t(`coach:aura.${tier}` as 'coach:aura.gold', { defaultValue: tier }),
                }),
          body: t('notifications:kinds.aura_tier_up.body'),
          action: t('notifications:kinds.aura_tier_up.action'),
        };
      }
      case 'perfect_week':
        return {
          title: t('notifications:kinds.perfect_week.title'),
          body: t('notifications:kinds.perfect_week.body'),
          action: t('notifications:kinds.perfect_week.action'),
        };
      case 'boss_spawned':
        return {
          title: t('notifications:kinds.boss_spawned.title', { boss: bossName(p.boss) }),
          body: t('notifications:kinds.boss_spawned.body', { count: num(p.hits) ?? 5 }),
          action: t('notifications:kinds.boss_spawned.action'),
        };
      case 'boss_defeated':
        return {
          title: t('notifications:kinds.boss_defeated.title', { boss: bossName(p.boss) }),
          body: t('notifications:kinds.boss_defeated.body'),
          action: t('notifications:kinds.boss_defeated.action'),
        };
      case 'target_adjusted': {
        const kcal = num(p.kcal);
        return {
          title:
            hideNumbers || kcal === null
              ? t('notifications:kinds.target_adjusted.titleHidden')
              : t('notifications:kinds.target_adjusted.title', { kcal: fmt.num(kcal) }),
          body: t('notifications:kinds.target_adjusted.body', { date: day(p.from) }),
          action: t('notifications:kinds.target_adjusted.action'),
        };
      }
      case 'tdee_proposed': {
        const from = num(p.tdeeFrom);
        const to = num(p.tdeeTo);
        return {
          title: t('notifications:kinds.tdee_proposed.title'),
          body:
            hideNumbers || from === null || to === null
              ? t('notifications:kinds.tdee_proposed.bodyHidden')
              : t('notifications:kinds.tdee_proposed.body', { from: fmt.num(from), to: fmt.num(to) }),
          action: t('notifications:kinds.tdee_proposed.action'),
        };
      }
      case 'weekly_meeting':
        return {
          title: t('notifications:kinds.weekly_meeting.title'),
          body: t('notifications:kinds.weekly_meeting.body'),
          action: t('notifications:kinds.weekly_meeting.action'),
        };
      case 'friend_request':
      case 'friend_accepted': {
        const name = str(p.name);
        return {
          title: name
            ? t(`notifications:kinds.${n.kind}.title`, { name })
            : t(`notifications:kinds.${n.kind}.titleNoName`),
          body: t(`notifications:kinds.${n.kind}.body`),
          action: t(`notifications:kinds.${n.kind}.action`),
        };
      }
    }
  };
}
