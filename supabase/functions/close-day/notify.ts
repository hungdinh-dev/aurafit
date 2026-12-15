// Coach events of a closed day → in-app notifications (NTF-01). Only good news and the weekly
// boss: no "you failed" messages (gamification.md R12 tone). The app renders the text.
import type { coach } from '@aurafit/core';
import type { NewNotification } from '../_shared/notify.ts';

const ME = '/me';
const QUESTS = '/coach/quests';

export function notificationsForDay(localDate: string, events: readonly coach.CoachEvent[]): NewNotification[] {
  const out: NewNotification[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'streak_milestone':
        out.push({ kind: 'streak_milestone', params: { streak: e.streak }, link: ME, dedupeKey: `streak_milestone:${localDate}` });
        break;
      case 'streak_protected':
        out.push({ kind: 'streak_protected', params: { streak: e.streak, date: localDate }, link: ME, dedupeKey: `streak_protected:${localDate}` });
        break;
      case 'level_up':
        out.push({ kind: 'level_up', params: { level: e.level }, link: ME, dedupeKey: `level_up:${e.level}` });
        break;
      case 'badge_earned':
        out.push({ kind: 'badge_earned', params: { code: e.code }, link: ME, dedupeKey: `badge_earned:${e.code}` });
        break;
      case 'aura_tier_up':
        out.push({ kind: 'aura_tier_up', params: { tier: e.tier }, link: ME, dedupeKey: `aura_tier_up:${localDate}` });
        break;
      case 'perfect_week':
        out.push({ kind: 'perfect_week', params: { weekStart: e.weekStart }, link: ME, dedupeKey: `perfect_week:${e.weekStart}` });
        break;
      case 'boss_spawned':
        out.push({
          kind: 'boss_spawned',
          params: { boss: e.bossCode, hits: e.hp },
          link: QUESTS,
          dedupeKey: `boss_spawned:${e.weekStart}`,
        });
        break;
      case 'boss_defeated':
        out.push({ kind: 'boss_defeated', params: { boss: e.bossCode }, link: QUESTS, dedupeKey: `boss_defeated:${localDate}` });
        break;
      default:
        break;
    }
  }
  return out;
}
