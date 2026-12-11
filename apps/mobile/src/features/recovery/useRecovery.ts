/**
 * Recovery & weekly volume state (WRK-10 … WRK-13), computed on the device with `@aurafit/core`
 * from the last 7–8 days of logged sets (server sets, or preview sets on this device).
 */
import { time, workout } from '@aurafit/core';
import { useEffect, useMemo, useState } from 'react';

import { todayLocal, useTrainingSets } from '@/features/workout/api';
import { useTheme, type ThemeColors } from '@/ui';

/** Current time, refreshed every minute (recovery decays continuously). */
export function useNowIso(): string {
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date().toISOString()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function useRecovery() {
  const { sets, isLoading, isError, refetch } = useTrainingSets(8);
  const nowIso = useNowIso();
  const state = useMemo(() => {
    const heads = workout.computeHeadRecovery(sets, nowIso);
    const muscles = workout.computeMuscleRecovery(heads);
    return {
      heads,
      muscles,
      mostFatigued: workout.mostFatigued(muscles),
      readyGroups: workout.readyGroups(muscles),
    };
  }, [sets, nowIso]);
  return { ...state, sets, nowIso, isLoading, isError, refetch };
}

/** Recovery band → fill colour of the 9c scale for the current theme (`colors.recovery`). */
export function recoveryColors(colors: ThemeColors): Readonly<Record<workout.RecoveryBand, string>> {
  const r = colors.recovery;
  return { heavy: r.heavy, moderate: r.moderate, light: r.light, ready: r.ready };
}

export function useRecoveryColors(): Readonly<Record<workout.RecoveryBand, string>> {
  return recoveryColors(useTheme().colors);
}

export const RECOVERY_BANDS: readonly workout.RecoveryBand[] = ['heavy', 'moderate', 'light', 'ready'];

/** Head-to-toe order of the 18 muscles (lists next to the figure). */
export const BODY_ORDER: readonly workout.MuscleCode[] = [
  'traps',
  'side_delts',
  'front_delts',
  'rear_delts',
  'chest',
  'lats',
  'upper_back',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'lower_back',
  'glutes',
  'quads',
  'adductors',
  'hamstrings',
  'calves',
];

/** The 8 body regions of the 9c "Theo vùng cơ" chips, covering all 37 heads once. */
export const RECOVERY_REGIONS = {
  shoulders: ['front_delts', 'side_delts', 'rear_delts', 'traps_upper'],
  chest: ['chest_upper', 'chest_middle', 'chest_lower', 'serratus'],
  arms: [
    'biceps_long',
    'biceps_short',
    'brachialis',
    'triceps_long',
    'triceps_lateral',
    'triceps_medial',
    'brachioradialis',
    'forearm_flexors',
    'forearm_extensors',
  ],
  core: ['abs_upper', 'abs_lower', 'obliques_external'],
  back: ['traps_middle', 'traps_lower', 'rhomboids', 'teres_infraspinatus', 'lats', 'erector_spinae'],
  glutes: ['glute_max', 'glute_med'],
  thighs: ['rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'adductors', 'biceps_femoris', 'semitendinosus'],
  calves: ['gastrocnemius', 'soleus', 'tibialis_anterior'],
} as const satisfies Record<string, readonly workout.MuscleHeadCode[]>;

export type RecoveryRegion = keyof typeof RECOVERY_REGIONS;
export const REGION_KEYS = Object.keys(RECOVERY_REGIONS) as RecoveryRegion[];

export function regionOfHead(head: workout.MuscleHeadCode): RecoveryRegion {
  return REGION_KEYS.find((r) => (RECOVERY_REGIONS[r] as readonly string[]).includes(head)) ?? 'chest';
}

/** Whole days between the latest logged set and today (null when no set in the window). */
export function daysSinceLastSet(sets: readonly workout.SetLog[], today: string = todayLocal()): number | null {
  let last = 0;
  for (const s of sets) last = Math.max(last, Date.parse(s.completedAt));
  if (!last) return null;
  return Math.max(0, time.diffDays(todayLocal(new Date(last)), today));
}

/** Local Monday 00:00 → next Monday 00:00 of the current week, as ISO instants. */
export function currentWeekRange(today: string = todayLocal()): { from: string; to: string; fromIso: string; toIso: string } {
  const from = time.startOfWeek(today);
  const to = time.addDays(from, 7);
  const at = (d: string) => {
    const [y, m, day] = d.split('-').map(Number) as [number, number, number];
    return new Date(y, m - 1, day).toISOString();
  };
  return { from, to: time.addDays(from, 6), fromIso: at(from), toIso: at(to) };
}

export function useWeeklyVolume() {
  const { sets, isLoading, isError, refetch } = useTrainingSets(8);
  const range = currentWeekRange();
  const volume = useMemo(
    () => workout.weeklyVolume(sets, { fromIso: range.fromIso, toIso: range.toIso }),
    [sets, range.fromIso, range.toIso]
  );
  return { volume, range, isLoading, isError, refetch };
}

/**
 * WRK-12 volume band colours (heat-map data colours from the MuscleMap mockup), the same in both
 * themes. Never put text on them with a fixed colour – MuscleMap picks black/white per tile
 * (`readableTextOn`); legends always carry a text label.
 */
export const VOLUME_COLORS: Readonly<Record<workout.VolumeMapBand, string>> = {
  low: '#2F6BFF',
  moderate: '#2ECC52',
  high: '#E3E04A',
  very_high: '#FF6A1A',
};

/**
 * WRK-13 zone colours (VolumeZones mockup) as theme tokens: carb blue · brand mint · warning.
 * Readable as text on the card in both themes (≥ 4.5:1), unlike the old fixed dark-theme hexes.
 */
export function zoneColors(colors: ThemeColors): Readonly<Record<workout.VolumeZone, string>> {
  return { below_stimulus: colors.data.carb, effective: colors.tint, overload_risk: colors.warning };
}

export function useZoneColors(): Readonly<Record<workout.VolumeZone, string>> {
  return zoneColors(useTheme().colors);
}

