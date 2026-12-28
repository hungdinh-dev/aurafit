/**
 * MuscleMap – the 9c anatomical body figure (WRK-10 / WRK-11 / WRK-12), drawn with react-native-svg.
 *
 * The figure has 41 anatomical zones (`bodyModel.ts`); each zone shows one or more of the app's 37
 * muscle heads (`ZONE_HEADS`). Props stay head-based so screens don't care about the art:
 *
 * - `view`        'front' | 'back'.
 * - `values`      per-head `{ percent, color }` (recovery %, or share of a volume scale) – the fill.
 *                 Heads without a value are drawn in the neutral "ready" colour.
 * - `pick`        when a zone covers several heads, which one colours it and is selected on tap:
 *                 'min' percent (recovery – the most fatigued) or 'max' (volume – the most trained).
 * - `onPressHead` tapped head (omit for a read-only figure).
 * - `selected`    head to outline (its zone(s) get a label-coloured stroke, drawn on top).
 * - `muscles`     optional subset: other zones are dimmed and not tappable (detail / summary).
 * - `height`      figure height (width follows the figure's aspect ratio).
 *
 * The figure itself is a picture for VoiceOver (`accessibilityLabel`); every screen that uses it
 * must also list the heads as rows – the accessible way to reach each muscle.
 */
import { workout } from '@aurafit/core';
import { memo } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { haptics, useTheme } from '@/ui';

import { BACK_FIGURE, FRONT_FIGURE, type BodyFigure, type BodyZone } from './bodyModel';

export type MuscleMapView = 'front' | 'back';

export interface MuscleMapValue {
  /** 0–100. */
  percent: number;
  color: string;
  /** Outline of the zone, e.g. for "not trained" where a fill alone would not show. */
  outline?: string;
}

export interface MuscleMapProps {
  view: MuscleMapView;
  values: Partial<Record<workout.MuscleHeadCode, MuscleMapValue>>;
  onPressHead?: (code: workout.MuscleHeadCode) => void;
  selected?: workout.MuscleHeadCode | null;
  muscles?: readonly workout.MuscleCode[];
  pick?: 'min' | 'max';
  height?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** Heads shown by each zone of the figure (catalog: muscle-recovery.md §1b). */
export const ZONE_HEADS: Readonly<Record<BodyZone, readonly workout.MuscleHeadCode[]>> = {
  neck: [],
  traps_upper: ['traps_upper'],
  delt_front: ['front_delts'],
  delt_side: ['side_delts'],
  delt_rear: ['rear_delts'],
  chest_upper: ['chest_upper'],
  // The figure draws mid + lower chest as one zone.
  chest_lower: ['chest_middle', 'chest_lower'],
  serratus: ['serratus'],
  biceps_long: ['biceps_long'],
  biceps_short: ['biceps_short'],
  brachialis: ['brachialis'],
  tri_long: ['triceps_long'],
  tri_lat: ['triceps_lateral'],
  tri_med: ['triceps_medial'],
  brachiorad: ['brachioradialis'],
  forearm_flex: ['forearm_flexors'],
  forearm_ext: ['forearm_extensors'],
  abs_upper: ['abs_upper'],
  abs_lower: ['abs_lower'],
  obliques: ['obliques_external'],
  // Rhomboids lie under the middle trapezius.
  traps_mid: ['traps_middle', 'rhomboids'],
  traps_lower: ['traps_lower'],
  infraspinatus: ['teres_infraspinatus'],
  teres_major: ['teres_infraspinatus'],
  lats: ['lats'],
  erector: ['erector_spinae'],
  glute_max: ['glute_max'],
  glute_med: ['glute_med'],
  // No own catalog head: hip abductor (glute med) · hip flexor (rectus femoris) · adductor · calf.
  tfl: ['glute_med'],
  sartorius: ['rectus_femoris'],
  rf: ['rectus_femoris'],
  vl: ['vastus_lateralis'],
  vm: ['vastus_medialis'],
  adductors: ['adductors'],
  gracilis: ['adductors'],
  hams_out: ['biceps_femoris'],
  hams_in: ['semitendinosus'],
  gastro: ['gastrocnemius'],
  soleus: ['soleus'],
  peroneus: ['soleus'],
  tibialis: ['tibialis_anterior'],
};

export const FIGURES: Readonly<Record<MuscleMapView, BodyFigure>> = { front: FRONT_FIGURE, back: BACK_FIGURE };

function headsOnFigure(fig: BodyFigure): Set<workout.MuscleHeadCode> {
  const out = new Set<workout.MuscleHeadCode>();
  for (const [zone] of fig.paths) if (zone) for (const h of ZONE_HEADS[zone]) out.add(h);
  return out;
}
const FRONT_HEADS = headsOnFigure(FRONT_FIGURE);
const BACK_HEADS = headsOnFigure(BACK_FIGURE);

/** Side(s) of the figure where a head can be seen and tapped. */
export function headView(head: workout.MuscleHeadCode): 'front' | 'back' | 'both' {
  const f = FRONT_HEADS.has(head);
  const b = BACK_HEADS.has(head);
  return f && b ? 'both' : f ? 'front' : 'back';
}

/** The side to show for a head, staying on `current` when the head is visible there. */
export function viewForHead(head: workout.MuscleHeadCode, current: MuscleMapView): MuscleMapView {
  const v = headView(head);
  return v === 'both' ? current : v;
}

/**
 * Tap handler props for a zone. On web react-native-svg turns `onPress` into responder props that
 * React DOM rejects (console errors), so the DOM `onClick` (+ pointer cursor) is used there.
 * `onPress: null` is needed: when it is undefined the library overwrites `onClick` with undefined.
 */
export function pressProps(fn: (() => void) | undefined): object {
  if (!fn) return {};
  return Platform.OS === 'web' ? { onPress: null, onClick: fn, style: { cursor: 'pointer' } } : { onPress: fn };
}

/** Aspect ratio (width / height) of the figure's viewBox. */
export const FIGURE_ASPECT = 262 / 457.1;

export const MuscleMap = memo(function MuscleMap({
  view,
  values,
  onPressHead,
  selected,
  muscles,
  pick = 'min',
  height = 396,
  accessibilityLabel,
  style,
}: MuscleMapProps) {
  const { colors } = useTheme();
  const fig = FIGURES[view];
  const subset = muscles ? new Set(muscles.flatMap((m) => workout.MUSCLE_HEADS_BY_MUSCLE[m])) : null;

  /** Head that colours a zone (and is selected when it is tapped). */
  const zoneHead = (zone: BodyZone): workout.MuscleHeadCode | null => {
    const heads = ZONE_HEADS[zone].filter((h) => !subset || subset.has(h));
    let best: workout.MuscleHeadCode | null = heads[0] ?? null;
    let bestPct: number | null = null;
    for (const h of heads) {
      const p = values[h]?.percent;
      if (p === undefined) continue;
      if (bestPct === null || (pick === 'min' ? p < bestPct : p > bestPct)) {
        best = h;
        bestPct = p;
      }
    }
    return best;
  };

  const press = onPressHead
    ? (head: workout.MuscleHeadCode) => () => {
        haptics.selection();
        onPressHead(head);
      }
    : null;

  const isSelectedZone = (zone: BodyZone | null) => !!zone && !!selected && ZONE_HEADS[zone].includes(selected);
  const width = Math.round(height * FIGURE_ASPECT);

  const shapes = fig.paths.map(([zone, d], i) => {
    if (!zone) return <Path key={i} d={d} fill={colors.recovery.body} />;
    const head = zoneHead(zone);
    const active = !!head && (!subset || subset.has(head));
    const fill = active && head ? (values[head]?.color ?? colors.recovery.ready) : colors.recovery.ready;
    return (
      <Path
        key={i}
        d={d}
        fill={fill}
        opacity={active ? 1 : 0.35}
        {...pressProps(active && head && press ? press(head) : undefined)}
      />
    );
  });

  // Outlined zones again on top (neighbours would cover half the stroke), then the selected ones.
  const outlined = fig.paths.flatMap(([zone, d], i) => {
    const head = zone ? zoneHead(zone) : null;
    const value = head ? values[head] : undefined;
    if (!head || !value?.outline) return [];
    return [
      <Path
        key={`out-${i}`}
        d={d}
        fill={value.color}
        stroke={value.outline}
        strokeWidth={1.6}
        strokeLinejoin="round"
        {...pressProps(press ? press(head) : undefined)}
      />,
    ];
  });

  // Selected zones again on top, with the outline (neighbours would cover half the stroke).
  const outlines = fig.paths.flatMap(([zone, d], i) => {
    if (!isSelectedZone(zone) || !zone) return [];
    const head = zoneHead(zone);
    const fill = head ? (values[head]?.color ?? colors.recovery.ready) : colors.recovery.ready;
    return [
      <Path
        key={`sel-${i}`}
        d={d}
        fill={fill}
        stroke={colors.label}
        strokeWidth={1.8}
        strokeLinejoin="round"
        {...pressProps(head && press ? press(head) : undefined)}
      />,
    ];
  });

  return (
    <View
      style={[{ width, height }, style]}
      accessible={!!accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}>
      <Svg width={width} height={height} viewBox={fig.viewBox}>
        {shapes}
        {outlined}
        {outlines}
      </Svg>
    </View>
  );
});
