import { health, nutrition } from '@aurafit/core';
import type { Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useFormat } from '@/features/coach/lib/format';

import type { SessionImpact } from './impact';

/** FR-6 "Calo vận động được tính thế nào". */
export const ACTIVITY_KCAL_ROUTE = '/health/activity-kcal' as Href;

type Method = health.SessionEnergyMethod;

/** Shared wording of the energy views: method labels, the "how" line, ranges, the day's impact. */
export function useEnergyText() {
  const { t } = useTranslation('health');
  const f = useFormat();

  const activityLabel = (activity: string) =>
    activity === 'gym' ? t('energy.gym.name') : health.isCardioActivity(activity) ? t(`activity.${activity}`) : activity;

  const methodLabel = (method: Method) => t(`energy.method.${method}`);
  const methodLower = (method: Method) => t(`energy.methodLower.${method}`);
  const range = (e: { lowKcal: number; highKcal: number; errorShare: number }) =>
    t('energy.range', { low: f.num(e.lowKcal), high: f.num(e.highKcal), pct: Math.round(e.errorShare * 100) });

  /** One line on where the number comes from (BurnLogV2 "how"). */
  const how = (
    e: health.SessionEnergy,
    input: { activity: health.SessionActivity; kcalKind: health.DeviceKcalKind; avgHr: number | null; restHr: number | null },
  ): string => {
    switch (e.method) {
      case 'device':
        return input.kcalKind === 'total' ? t('energy.how.deviceTotal') : t('energy.how.deviceActive');
      case 'speed':
        if (input.activity === 'run') return t('energy.how.speedRun');
        if (input.activity === 'walk') return t('energy.how.speedWalk');
        return t('energy.how.speedCycle', { speed: f.num(e.speedKmh, 1) });
      case 'hr':
        return t('energy.how.hr', {
          hr: f.num(input.avgHr),
          rest: f.num(input.restHr),
          max: f.num(e.hrMax),
          vo2: f.num(e.vo2max, 0),
        });
      case 'table':
        return t('energy.how.table', {
          activity: activityLabel(input.activity),
          met: f.num(e.met, 1),
        });
    }
  };

  /** BR-6 numbers for the texts (50 %, 500, 50, 28 days, 1.1). */
  const rules = {
    share: Math.round(nutrition.ACTIVITY_BONUS_SHARE * 100),
    max: f.num(nutrition.ACTIVITY_BONUS_MAX_KCAL),
    min: f.num(nutrition.ACTIVITY_BONUS_MIN_KCAL),
    window: nutrition.USUAL_ACTIVITY_WINDOW_DAYS,
    base: f.num(nutrition.ACTIVITY_FACTOR_BASE, 2),
  };

  /** Title + explanation of what a day gets (FR-4); `basis` explains the usual day. */
  const impact = (i: SessionImpact, enabled: boolean) => {
    const bonus = i.bonus.bonusKcal;
    const title = bonus > 0 ? t('energy.impact.bonus', { value: f.num(bonus) }) : t('energy.impact.none');
    const basis =
      i.usual.source === 'history'
        ? t('energy.impact.basisHistory', { days: i.usual.daysWithData })
        : i.usual.usualKcal > 0
          ? t('energy.impact.basisFallback')
          : t('energy.impact.basisNone');
    let why: string;
    if (!enabled) why = t('energy.impact.whyOff');
    else if (bonus > 0) {
      why = t(i.bonus.capped ? 'energy.impact.whyBonusCapped' : 'energy.impact.whyBonus', {
        usual: f.num(i.usual.usualKcal),
        basis,
        excess: f.num(i.bonus.excessKcal),
        share: rules.share,
        max: rules.max,
      });
    } else if (i.bonus.belowMin) {
      why =
        i.targetKcal !== null
          ? t('energy.impact.whySmall', { excess: f.num(i.bonus.excessKcal), target: f.num(i.targetKcal) })
          : t('energy.impact.whySmallNoTarget', { excess: f.num(i.bonus.excessKcal), min: rules.min });
    } else why = t('energy.impact.whyNone', { usual: f.num(i.usual.usualKcal) });
    return { title, why };
  };

  return { f, activityLabel, methodLabel, methodLower, range, how, impact, rules };
}
