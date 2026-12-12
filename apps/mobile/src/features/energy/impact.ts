/**
 * What logging a session does to its day (HLT-08 FR-4) and the worked examples of the
 * "Calo vận động được tính thế nào" page (FR-6). Pure assembly around `@aurafit/core`
 * (`nutrition.dayActiveKcal`, `activityBonus`, `dayEnergy`, `health.sessionEnergy`).
 */
import { health, nutrition } from '@aurafit/core';

import type { DayEnergyRow, EnergyBody, EnergySession } from './energyRows';

export type SessionImpact = {
  /** A(d) with the new session. */
  activeKcal: number;
  usual: nutrition.UsualActivity;
  bonus: nutrition.ActivityBonus;
  planTargetKcal: number | null;
  /** Plan target + bonus; null without a plan / TDEE. */
  targetKcal: number | null;
};

/**
 * The day's bonus once `session` is added (FR-4). The day's current A(d) stands in as the base and
 * the new session adds its net kcal unless a device session of that day overlaps it (BR-4), so a
 * workout the watch already recorded is not counted twice. `session` null = the day as it is.
 */
export function sessionImpact(input: {
  row: DayEnergyRow;
  daySessions: readonly EnergySession[];
  session: { startMin: number; endMin: number; netKcal: number } | null;
  enabled: boolean;
}): SessionImpact {
  const { row, session } = input;
  const deviceSessions = input.daySessions
    .filter((s) => s.source === 'device' && s.startMin !== null && s.endMin !== null)
    .map((s) => ({ startMin: s.startMin!, endMin: s.endMin! }));
  const activeKcal = session
    ? nutrition.dayActiveKcal({ deviceActiveKcal: row.activeKcal, manualSessions: [session], deviceSessions })
    : row.activeKcal;
  const bonus = nutrition.activityBonus({ activeKcal, usualKcal: row.usual.usualKcal, enabled: input.enabled });
  const targetKcal =
    row.tdeeKcal !== null && row.planTargetKcal !== null
      ? nutrition.dayEnergy({
          tdeeKcal: row.tdeeKcal,
          planTargetKcal: row.planTargetKcal,
          bonusKcal: bonus.bonusKcal,
          intakeKcal: row.intakeKcal,
          logged: row.logged,
        }).targetKcal
      : null;
  return { activeKcal, usual: row.usual, bonus, planTargetKcal: row.planTargetKcal, targetKcal };
}

// ---------------------------------------------------------------------------------------------
// FR-6 worked examples

export const HOW_SCENES = ['rest', 'gym', 'run10', 'cycle20', 'cycle60'] as const;
export type HowScene = (typeof HOW_SCENES)[number];

/** The example days of research 06 §5 (weights light 60 min, run 10 km / 60 min, rides 20 km / 67 min and 60 km / 3 h). */
export const HOW_SCENE_INPUT: Readonly<
  Record<HowScene, { activity: health.SessionActivity; durationMin: number; distanceM?: number } | null>
> = {
  rest: null,
  gym: { activity: 'gym', durationMin: 60 },
  run10: { activity: 'run', durationMin: 60, distanceM: 10_000 },
  cycle20: { activity: 'cycle', durationMin: 67, distanceM: 20_000 },
  cycle60: { activity: 'cycle', durationMin: 180, distanceM: 60_000 },
};

export type HowSource = 'manual' | 'watch';

export type HowExample = {
  scene: HowScene;
  session: health.SessionEnergy | null;
  /** A(d) of the example day. */
  activeKcal: number;
  usualKcal: number;
  /** With the user's setting. */
  bonus: nutrition.ActivityBonus;
  /** As if the setting were on (the comparison shows what the method gives). */
  bonusOn: nutrition.ActivityBonus;
  /** Plan + bonus (setting applied); null without a plan / TDEE. */
  targetKcal: number | null;
  /** Eating exactly that target (setting applied): the deficit stays the plan's. */
  onPlan: nutrition.DayEnergy | null;
  /** Eating three ways – fixed target, everything added back (gross), AuraFit (plan + bonus) – against E = TDEE + bonus; null without plan / TDEE. */
  compare: { fixed: nutrition.DayEnergy; all: nutrition.DayEnergy; ours: nutrition.DayEnergy } | null;
};

/**
 * The five example days with the user's own body, plan and usual day. Without a watch A(d) is the
 * session's net kcal; with a watch it is an example all-day reading: the user's usual watch day
 * minus the planned training it already averages in, plus that day's session – so both sources
 * compare like with like. Empty without a BMR and weight.
 */
export function howExamples(input: {
  body: EnergyBody;
  source: HowSource;
  /** Usual day of manual logs (the planned week ÷ 7 until there is history). */
  manualUsualKcal: number;
  /** Usual day of a watch: (factor − 1.1) × BMR until there is history. */
  deviceUsualKcal: number;
  planTargetKcal: number | null;
  tdeeKcal: number | null;
  enabled: boolean;
}): HowExample[] {
  const { weightKg, bmrKcal } = input.body;
  if (weightKg == null || !(weightKg > 0) || bmrKcal == null || !(bmrKcal > 0)) return [];
  const watch = input.source === 'watch';
  const usualKcal = watch ? input.deviceUsualKcal : input.manualUsualKcal;
  const watchBase = Math.max(0, input.deviceUsualKcal - input.manualUsualKcal);
  return HOW_SCENES.map((scene): HowExample => {
    const spec = HOW_SCENE_INPUT[scene];
    const session = spec ? health.sessionEnergy({ ...spec, weightKg, bmrKcal, gymLevel: 'light' }) : null;
    const net = session?.netKcal ?? 0;
    const activeKcal = watch ? watchBase + net : net;
    const bonus = nutrition.activityBonus({ activeKcal, usualKcal, enabled: input.enabled });
    const bonusOn = nutrition.activityBonus({ activeKcal, usualKcal, enabled: true });
    const plan = input.planTargetKcal;
    const tdee = input.tdeeKcal;
    const known = plan !== null && tdee !== null;
    const day = (intakeKcal: number, bonusKcal = bonusOn.bonusKcal) =>
      nutrition.dayEnergy({ tdeeKcal: tdee!, planTargetKcal: plan!, bonusKcal, intakeKcal, logged: true });
    const onPlan = known ? day(plan + bonus.bonusKcal, bonus.bonusKcal) : null;
    return {
      scene,
      session,
      activeKcal,
      usualKcal,
      bonus,
      bonusOn,
      targetKcal: onPlan?.targetKcal ?? null,
      onPlan,
      compare: known
        ? { fixed: day(plan), all: day(plan + (session?.grossKcal ?? 0)), ours: day(plan + bonusOn.bonusKcal) }
        : null,
    };
  });
}
