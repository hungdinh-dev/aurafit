// Coach events of a run → in-app notifications (NTF-01). Only good news, the weekly boss and one
// question about two light days: no "you failed" messages (gamification.md R12 tone). The app
// renders the text. The keys are those of the first closing, so nothing is sent twice.
import type { BossBattle } from '../../../packages/core/src/coach/boss.ts';
import type { CoachEvent } from '../../../packages/core/src/coach/closeDay.ts';
import { compareTiers } from '../../../packages/core/src/coach/stats.ts';
import type { AuraTier } from '../../../packages/core/src/coach/types.ts';
import type { NewNotification } from '../_shared/notify.ts';
import { addDays, startOfIsoWeek } from '../_shared/time.ts';

const ME = '/me';
const QUESTS = '/coach/quests';

export interface RunNews {
  /** The day that was closed (or the last closed day, when only older days were scored again). */
  date: string;
  /** Events of closing `date`. */
  closed: readonly CoachEvent[];
  /** What scoring the older days again brought (coach-adapter.ts `recomputeWindow`). */
  recomputed: {
    events: readonly CoachEvent[];
    bossesWon: readonly BossBattle[];
    protectedDays: readonly { localDate: string; streak: number }[];
  };
  tierBefore: AuraTier;
  tierAfter: AuraTier;
}

export function notificationsForRun(run: RunNews): NewNotification[] {
  const { date, recomputed } = run;
  const out: NewNotification[] = [];
  const add = (kind: NewNotification['kind'], params: NewNotification['params'], link: string, key: string | number) => {
    out.push({ kind, params, link, dedupeKey: `${kind}:${key}` });
  };
  const shieldUsed = (day: string, streak: number) => add('streak_protected', { streak, date: day }, ME, day);

  for (const d of recomputed.protectedDays) shieldUsed(d.localDate, d.streak);
  for (const b of recomputed.bossesWon) add('boss_defeated', { boss: b.bossCode }, QUESTS, b.wonAt ?? date);
  // An older day can raise the tier and the closed one lower it again: only the outcome counts.
  if (compareTiers(run.tierAfter, run.tierBefore) > 0) add('aura_tier_up', { tier: run.tierAfter }, ME, date);

  for (const e of [...recomputed.events.filter((x) => x.type !== 'boss_defeated'), ...run.closed]) {
    switch (e.type) {
      case 'streak_milestone':
        add('streak_milestone', { streak: e.streak }, ME, date);
        break;
      case 'streak_protected':
        shieldUsed(date, e.streak);
        break;
      case 'level_up':
        add('level_up', { level: e.level }, ME, e.level);
        break;
      case 'badge_earned':
        add('badge_earned', { code: e.code }, ME, e.code);
        break;
      case 'perfect_week':
        add('perfect_week', { weekStart: e.weekStart }, ME, e.weekStart);
        break;
      case 'boss_spawned':
        add('boss_spawned', { boss: e.bossCode, hits: e.hp }, QUESTS, e.weekStart);
        break;
      case 'boss_defeated':
        add('boss_defeated', { boss: e.bossCode }, QUESTS, date);
        break;
      case 'below_floor_two_days':
        // One key per week: at most one question a week.
        add('intake_check', { from: addDays(date, -1), to: date }, '/today', startOfIsoWeek(date));
        break;
      default:
        break;
    }
  }
  return out;
}
