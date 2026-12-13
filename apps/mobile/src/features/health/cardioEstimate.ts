/**
 * What the live estimate of the cardio log says about its number (HLT-09): which input the kcal
 * came from – watch, speed (with the cycling band), heart rate or the MET table – and the rounded
 * "~N kcal ròng". Presentation only: the kcal come from `health.cardioSessionEnergy` unchanged.
 * Unit tested in `__tests__/cardioEstimate.test.ts`.
 */
import { health } from '@aurafit/core';

/** Activities with a speed equation (ACSM run / walk, 2024 cycling bands). */
const SPEED_ACTIVITIES: ReadonlySet<health.CardioActivity> = new Set<health.CardioActivity>(['run', 'walk', 'cycle']);

export interface CyclingBand {
  /** Index in `health.CYCLING_SPEED_MET`. */
  index: number;
  /** Lower bound shown to the user (km/h, whole number), null for the first band. */
  fromKmh: number | null;
  /** Upper bound shown to the user, null for the last band. */
  toKmh: number | null;
  met: number;
}

/** Rounds .5 down so the 2024 bands read 16–19, 19–22, 22–26, 26–31 km/h (19.3 / 22.5 / 25.7 / 30.6). */
const shownKmh = (x: number): number => Math.ceil(x - 0.5);

/** Cycling band of the 2024 Compendium a speed falls in (same lookup as `health.speedMet`). */
export function cyclingBand(speedKmh: number | null | undefined): CyclingBand | null {
  if (speedKmh == null || !Number.isFinite(speedKmh) || speedKmh <= 0 || speedKmh > health.CYCLING_MAX_KMH) return null;
  const bands = health.CYCLING_SPEED_MET;
  const index = bands.findIndex(([max]) => speedKmh < max);
  if (index < 0) return null;
  const upper = bands[index]![0];
  const lower = index > 0 ? bands[index - 1]![0] : null;
  return {
    index,
    fromKmh: lower === null ? null : shownKmh(lower),
    toKmh: Number.isFinite(upper) ? shownKmh(upper) : null,
    met: bands[index]![1],
  };
}

export type EstimateSource =
  | { kind: 'device'; kcalKind: health.DeviceKcalKind }
  | { kind: 'speedCycle'; speedKmh: number; band: CyclingBand | null }
  | { kind: 'speedPace'; paceMinPerKm: number }
  | { kind: 'hr'; avgHr: number; restHr: number; hrMax: number }
  | {
      kind: 'table';
      activity: health.CardioActivity;
      met: number;
      /** Run / walk / cycle without a distance: a distance would give a better estimate. */
      noDistance: boolean;
      /** A distance was entered but the speed is outside the equation's range. */
      speedOutOfRange: boolean;
    };

/** The "Nguồn ước tính" of a session energy, with the numbers the line shows. */
export function estimateSource(
  energy: health.SessionEnergy,
  input: {
    activity: health.CardioActivity;
    kcalKind: health.DeviceKcalKind;
    durationMin: number;
    distanceM: number | null;
    avgHr: number | null;
    restHr: number | null;
  },
): EstimateSource {
  switch (energy.method) {
    case 'device':
      return { kind: 'device', kcalKind: input.kcalKind };
    case 'speed': {
      const speed = energy.speedKmh ?? health.speedKmh(input.durationMin, input.distanceM) ?? 0;
      if (input.activity === 'cycle') return { kind: 'speedCycle', speedKmh: speed, band: cyclingBand(speed) };
      return { kind: 'speedPace', paceMinPerKm: health.paceMinPerKm(input.durationMin, input.distanceM) ?? 0 };
    }
    case 'hr':
      return { kind: 'hr', avgHr: input.avgHr ?? 0, restHr: input.restHr ?? 0, hrMax: energy.hrMax ?? 0 };
    case 'table': {
      const hasSpeed = SPEED_ACTIVITIES.has(input.activity);
      const hasDistance = input.distanceM != null && input.distanceM > 0;
      return {
        kind: 'table',
        activity: input.activity,
        met: energy.met ?? 0,
        noDistance: hasSpeed && !hasDistance,
        speedOutOfRange: hasSpeed && hasDistance,
      };
    }
  }
}

/** "~250": net kcal rounded to 10 (small values stay exact so a short walk never reads ~0). */
export function approxKcal(kcal: number): number {
  if (!Number.isFinite(kcal) || kcal <= 0) return 0;
  return kcal < 10 ? Math.round(kcal) : Math.round(kcal / 10) * 10;
}
