/** The five regions a body-composition device measures, on the muscle figure of the Train tab. */
import { FIGURES, type MuscleMapView } from '@/features/recovery/components/MuscleMap';
import type { BodyZone } from '@/features/recovery/components/bodyModel';

import type { Region } from './model';

const ARM = new Set<BodyZone>([
  'brachialis', 'biceps_long', 'biceps_short', 'delt_front', 'delt_side', 'delt_rear', 'forearm_flex', 'forearm_ext', 'brachiorad', 'tri_med', 'tri_long', 'tri_lat',
]);
const LEG = new Set<BodyZone>([
  'peroneus', 'gastro', 'tibialis', 'vm', 'sartorius', 'rf', 'gracilis', 'adductors', 'tfl', 'vl', 'hams_out', 'hams_in', 'glute_med', 'glute_max', 'soleus',
]);
/** Three shades inside a region, so single muscles stay visible. */
const SHADE_0 = new Set<BodyZone>([
  'chest_upper', 'abs_upper', 'delt_side', 'biceps_long', 'rf', 'gastro', 'lats', 'glute_max', 'tri_lat', 'traps_mid', 'hams_out', 'tibialis',
]);
const SHADE_1 = new Set<BodyZone>([
  'chest_lower', 'abs_lower', 'delt_front', 'biceps_short', 'vl', 'forearm_flex', 'traps_upper', 'infraspinatus', 'tri_long', 'soleus', 'glute_med', 'forearm_ext', 'serratus',
]);
/** Middle of the figure on the x axis of its viewBox. */
const MIDDLE: Record<MuscleMapView, number> = { front: 114.7, back: 411.2 };

export interface RegionPath {
  d: string;
  /** Null = head, hands, knees, feet. */
  region: Region | null;
  shade: 0 | 1 | 2;
}

function pathsOf(view: MuscleMapView): RegionPath[] {
  return FIGURES[view].paths.map(([zone, d]) => {
    if (!zone) return { d, region: null, shade: 0 };
    const viewerLeft = Number(/^m\s*(-?[\d.]+)/i.exec(d)?.[1] ?? 0) < MIDDLE[view];
    // Facing us, the person's right side is on our left.
    const right = view === 'front' ? viewerLeft : !viewerLeft;
    const region: Region = ARM.has(zone) ? (right ? 'right_arm' : 'left_arm') : LEG.has(zone) ? (right ? 'right_leg' : 'left_leg') : 'trunk';
    return { d, region, shade: SHADE_0.has(zone) ? 0 : SHADE_1.has(zone) ? 1 : 2 };
  });
}

export const REGION_PATHS: Record<MuscleMapView, RegionPath[]> = { front: pathsOf('front'), back: pathsOf('back') };
